// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

// Finds where a branch weakens its own lint checks: in its Oxlint configs, its baseline, and its
// disable comments. Compares the working tree with where the branch left the default branch.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, matchesGlob, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { baseline } from './baseline.mjs';
import { checkDisableComments } from './disable-comments.mjs';
import { findMergeBase, git } from './git.mjs';
import { limitOf } from './rule-limits.mjs';

/** The config files Oxlint looks for in each directory. */
export const configs = [
  '.oxlintrc.json',
  '.oxlintrc.jsonc',
  'oxlint.config.ts',
  'oxlint.config.mts',
];

const splitPaths = ({ stdout }) => stdout.split('\0').filter(Boolean);

const listUntracked = (root) =>
  splitPaths(git(root, 'ls-files', '--others', '--exclude-standard', '-z'));

const severities = ['allow', 'warn', 'deny'];

// A rule the config doesn't list is off.
const levelOf = (setting) => Math.max(0, severities.indexOf([setting].flat()[0]));

/** Whether a rule that's on allows more than it did. Losing a limit counts if the default is unknown. */
function hasLooserLimit(rule, setting, than) {
  const [limit, old] = [limitOf(rule, setting), limitOf(rule, than)];

  return old !== undefined && (limit === undefined || limit > old);
}

const isLooser = (rule, setting, than) =>
  levelOf(setting) < levelOf(than) || (levelOf(than) > 0 && hasLooserLimit(rule, setting, than));

function describeChange(rule, setting, than) {
  if (levelOf(setting) === 0) {
    return 'is turned off';
  }

  if (levelOf(setting) < levelOf(than)) {
    return 'is lowered to a warning';
  }

  const [limit, old] = [limitOf(rule, setting), limitOf(rule, than)];

  return limit === undefined
    ? `loses its limit of ${old}`
    : `has its limit raised from ${old} to ${limit}`;
}

/** Whether Oxlint's glob matches a path. Unlike Node's, its wildcards match dotfiles. */
function isMatch(glob, path) {
  if (glob.startsWith('!')) {
    return !isMatch(glob.slice(1), path);
  }

  const [pattern, name] = [glob.replace(/^\.\//, ''), path].map((text) =>
    text.replaceAll(/(?<=^|[/{,])\.(?=[^./])/g, '\u0001'),
  );

  return matchesGlob(name, pattern.includes('/') ? pattern : `**/${pattern}`);
}

const overridesOf = ({ config }) => config.overrides ?? [];

/** The overrides that apply to a file, in order. */
function findOverrides(side, path) {
  const name = relative(side.dir, path);

  return overridesOf(side).filter(
    ({ excludeFiles, files }) =>
      files.some((glob) => isMatch(glob, name)) &&
      !excludeFiles?.some((glob) => isMatch(glob, name)),
  );
}

/**
 * Every combination of overrides to compare, and where it applies: to no override, to files the
 * old config lints, and to overrides for files that don't exist yet.
 */
function listCases(before, after) {
  const cases = new Map([['', { current: [], old: [], paths: [] }]]);
  const used = new Set();

  for (const path of before.files) {
    const old = findOverrides(before, path);
    const current = findOverrides(after, path);
    const key = JSON.stringify([old, current]);

    for (const { files } of [...old, ...current]) {
      used.add(String(files));
    }

    if (!cases.has(key)) {
      cases.set(key, { current, old, paths: [] });
    }

    cases.get(key).paths.push(path);
  }

  for (const { files } of [...overridesOf(before), ...overridesOf(after)]) {
    const covering = (side) =>
      overridesOf(side).filter((other) => files.every((glob) => other.files.includes(glob)));

    if (!used.has(String(files))) {
      cases.set(String(files), {
        current: covering(after),
        old: covering(before),
        paths: [files.join(', ')],
      });
    }
  }

  return [...cases.values()];
}

// Later overrides win.
const mergeRules = ({ config }, overrides) =>
  Object.assign({}, config.rules, ...overrides.map(({ rules }) => rules));

const summarize = ([first, ...rest]) =>
  rest.length === 0 ? first : `${first} and ${rest.length} more`;

/** The rules that end up looser, for the whole project or for some files. */
function compareRules(before, after) {
  const changes = new Map();

  if (
    isDeepStrictEqual(
      [before.dir, before.config.rules, overridesOf(before)],
      [after.dir, after.config.rules, overridesOf(after)],
    )
  ) {
    return [];
  }

  for (const { current, old, paths } of listCases(before, after)) {
    const rules = mergeRules(after, current);

    for (const [rule, setting] of Object.entries(mergeRules(before, old))) {
      if (isLooser(rule, rules[rule], setting)) {
        const change = `${rule} ${describeChange(rule, rules[rule], setting)}`;
        changes.set(change, [...(changes.get(change) ?? []), paths]);
      }
    }
  }

  // The first case, without overrides, has no paths: it stands for the whole project.
  return [...changes].map(([change, found]) =>
    found[0].length === 0 ? change : `${change} for ${summarize(found.flat())}`,
  );
}

/** What a config checks less strictly than the one before it. */
function compareConfigs(before, after) {
  const ignored = (after.config.ignorePatterns ?? [])
    .filter(
      (pattern) => !pattern.startsWith('!') && !before.config.ignorePatterns?.includes(pattern),
    )
    .map((pattern) => `ignorePatterns adds ${pattern}`);

  const linted = new Set(after.files);
  const dropped = before.files.filter((file) => !linted.has(file));

  const isUntyped =
    before.config.options?.typeAware === true && after.config.options?.typeAware !== true;

  return [
    ...compareRules(before, after),
    ...ignored,
    ...(dropped.length > 0 ? [`no longer lints ${summarize(dropped)}`] : []),
    ...(isUntyped ? ['options.typeAware is turned off, so type-aware rules no longer run'] : []),
  ];
}

/** The config Oxlint uses for files in a directory: its own, or the nearest above it. */
function findNearestConfig(dir, exists) {
  const file = configs.map((name) => join(dir, name)).find((path) => exists(path));

  return file !== undefined || dir === '.' ? file : findNearestConfig(dirname(dir), exists);
}

function runOxlint(oxlint, cwd, ...args) {
  const { status, stderr, stdout } = spawnSync(process.execPath, [oxlint, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: Infinity,
  });

  if (status !== 0) {
    throw new Error(`Oxlint couldn't read the config in ${cwd}.\n${stdout}${stderr}`);
  }

  return stdout;
}

/** The files Oxlint lints in a directory, given the arguments that choose its config. */
const listLinted = ({ oxlint, root }, dir, ...args) =>
  runOxlint(oxlint, join(root, dir), '--debug=files', '--no-error-on-unmatched-pattern', ...args)
    .split('\n')
    .flatMap((name) => (name === '' ? [] : [relative(root, resolve(root, dir, name))]));

/** A config as Oxlint resolves it, its directory, and the files it lints in `dir`. */
function readConfig(project, path, dir) {
  const { oxlint, root } = project;
  const file = join(root, path);
  const from = dirname(path);

  return {
    config: JSON.parse(runOxlint(oxlint, dirname(file), '--print-config', '-c', file)),
    dir: from,
    files: listLinted(project, from, '-c', file, join(root, dir)),
  };
}

// Read from a copy beside the current config, so its imports resolve to the current files.
function readOldConfig(project, path, dir) {
  const { base, root } = project;
  const copy = join(dirname(path), `.oxlint-integrity-${process.pid}-${basename(path)}`);

  try {
    writeFileSync(join(root, copy), git(root, 'show', `${base}:${path}`).stdout, { flag: 'wx' });

    return readConfig(project, copy, dir);
  } finally {
    rmSync(join(root, copy), { force: true });
  }
}

function countByRule(text) {
  const counts = {};

  for (const rules of Object.values(JSON.parse(text || '{}'))) {
    for (const [rule, { count }] of Object.entries(rules)) {
      counts[rule] = (counts[rule] ?? 0) + count;
    }
  }

  return counts;
}

/** Findings the baseline gained for rules that were already on. Totals, so files can move. */
function compareBaselines({ base, root }, path, config) {
  const file = join(root, path);
  const before = countByRule(git(root, 'show', `${base}:${path}`).stdout);
  const after = countByRule(existsSync(file) ? readFileSync(file, 'utf8') : '');

  const isOn = (rule) =>
    [config, ...(config.overrides ?? [])].some(({ rules }) => levelOf(rules?.[rule]) > 0);

  return Object.entries(after)
    .filter(([rule, count]) => count > (before[rule] ?? 0) && isOn(rule))
    .map(([rule, count]) => `${path}: records ${count - (before[rule] ?? 0)} more ${rule}`);
}

function checkConfigs(project, changed) {
  const { base, root } = project;

  const old = new Set(
    git(root, 'ls-tree', '-r', '-z', '--name-only', base)
      .stdout.split('\0')
      .filter((path) => configs.includes(basename(path))),
  );

  const dirs = new Set(
    changed
      .filter((path) => [...configs, baseline].includes(basename(path)))
      .map((path) => dirname(path)),
  );

  return [...dirs].flatMap((dir) => {
    const oldPath = findNearestConfig(dir, (path) => old.has(path));

    // No config to weaken, or nothing left to lint.
    if (oldPath === undefined || !existsSync(join(root, dir))) {
      return [];
    }

    const findCurrent = (from) => findNearestConfig(from, (file) => existsSync(join(root, file)));

    const path = findCurrent(dir);

    if (path === undefined) {
      return [`${oldPath}: removed, and no other config replaces it`];
    }

    // Only existing files that this config governs, not a nested one or the copy above.
    const withOwnFiles = (side) => ({
      ...side,
      files: side.files.filter(
        (file) => existsSync(join(root, file)) && findCurrent(dirname(file)) === path,
      ),
    });

    const before = withOwnFiles(readOldConfig(project, oldPath, dir));
    const after = withOwnFiles(readConfig(project, path, dir));

    return [
      ...compareConfigs(before, after).map((change) => `${path}: ${change}`),
      ...compareBaselines(project, join(dir, baseline), before.config),
    ];
  });
}

/** What this branch weakens, one message each. Throws if there is nothing to compare with. */
export function checkIntegrity(oxlint, branch) {
  const root = git('.', 'rev-parse', '--show-toplevel').stdout?.trim();

  if (!root) {
    throw new Error("This isn't a git repository.");
  }

  const base = findMergeBase(root, branch === undefined ? undefined : [branch]);

  if (base === undefined) {
    throw new Error(
      `Couldn't find where this branch left ${branch || 'the default branch'}. Fetch its full history (\`fetch-depth: 0\` in actions/checkout), or name a branch with --base.`,
    );
  }

  const project = { base, oxlint, root };

  const diff = (...args) =>
    splitPaths(git(root, 'diff', '--name-only', '--no-renames', '-z', ...args));

  const changed = [...diff(base), ...listUntracked(root)];
  const old = diff('--diff-filter=a', base);

  return [
    ...checkConfigs(project, changed),
    ...checkDisableComments(project, { changed, linted: listLinted(project, '.'), old }),
  ];
}
