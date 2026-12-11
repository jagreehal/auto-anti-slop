// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

// Finds the disable comments a branch adds without a reason. Oxlint parses the files, so text in
// strings doesn't count and comments inside template literals do.

import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const reader = fileURLToPath(new URL('comment-reader.mjs', import.meta.url));
const source = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;
const directive = /^(?:oxlint|eslint)-disable(?:-next-line|-line)?(?![\w-])/;
const reason = /\s-{2,}\s+\S/;

/** Write files as they were at a commit, through an index of our own. */
function checkOut({ base, root }, files, dir) {
  const git = (...args) =>
    spawnSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GIT_INDEX_FILE: `${dir}.index` },
      input: files.join('\0'),
    });

  for (const { status, stderr } of [
    git('read-tree', base),
    git('checkout-index', '-z', '--stdin', `--prefix=${dir}/`),
  ]) {
    if (status !== 0) {
      throw new Error(`Git couldn't read the files at ${base}.\n${stderr}`);
    }
  }
}

/** Every comment in the files under a directory. Throws if one under `current` can't be parsed. */
function readComments(oxlint, dir, current) {
  const config = join(dir, 'config.json');
  const output = join(dir, 'comments');

  writeFileSync(
    config,
    JSON.stringify({
      categories: { correctness: 'off' },
      jsPlugins: [reader],
      rules: { 'comments/read': 'error' },
    }),
  );
  writeFileSync(output, '');

  const { status, stderr, stdout } = spawnSync(
    process.execPath,
    [oxlint, '-c', config, '--format=json', '--no-ignore', '--no-error-on-unmatched-pattern', dir],
    {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, OXLINT_COMMENTS: output },
      maxBuffer: Infinity,
    },
  );

  if (status !== 0) {
    if (!stdout.startsWith('{')) {
      throw new Error(`Oxlint couldn't read the disable comments.\n${stdout}${stderr}`);
    }

    const broken = JSON.parse(stdout).diagnostics.find(({ filename }) =>
      join(dir, filename).startsWith(current + sep),
    );

    if (broken !== undefined) {
      const file = relative(current, join(dir, broken.filename));

      throw new Error(`Couldn't read the disable comments in ${file}: ${broken.message}`);
    }
  }

  return readFileSync(output, 'utf8')
    .split('\n')
    .flatMap((line) => (line === '' ? [] : JSON.parse(line)));
}

/** The disable comments under a directory that don't say why, after ` -- `. */
const findUnexplained = (comments, dir) =>
  comments.flatMap(({ code, filename, line, value }) => {
    const text = value.trim().replaceAll(/\s+/g, ' ');
    const isUnexplained = directive.test(text) && !reason.test(text);

    return filename.startsWith(dir + sep) && isUnexplained
      ? [{ code, file: relative(dir, filename), line, text }]
      : [];
  });

/** Drop the comments that were already there: the same place first, then the same code, then any. */
function findAdded(comments, old) {
  const remaining = [...old];

  // Oxlint reads files in any order.
  let added = comments
    .toSorted((a, b) => a.line - b.line)
    .toSorted((a, b) => a.file.localeCompare(b.file));

  for (const keyOf of [
    ({ code, file, text }) => JSON.stringify([file, text, code]),
    ({ code, text }) => JSON.stringify([text, code]),
    ({ text }) => text,
  ]) {
    added = added.filter((comment) => {
      const index = remaining.findIndex((other) => keyOf(other) === keyOf(comment));

      if (index !== -1) {
        remaining.splice(index, 1);
      }

      return index === -1;
    });
  }

  return added;
}

/**
 * The disable comments without a reason in `changed` files that Oxlint lints, unless the files
 * had them at the base commit.
 */
export function checkDisableComments({ base, oxlint, root }, { changed, linted, old }) {
  const isLinted = new Set(linted);

  const files = changed.filter(
    (file) => source.test(file) && isLinted.has(file) && existsSync(join(root, file)),
  );

  if (files.length === 0) {
    return [];
  }

  const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'auto-anti-slop-integrity-')));
  const [before, current] = [join(scratch, 'before'), join(scratch, 'current')];

  try {
    checkOut(
      { base, root },
      old.filter((file) => source.test(file)),
      before,
    );

    for (const file of files) {
      mkdirSync(dirname(join(current, file)), { recursive: true });
      copyFileSync(join(root, file), join(current, file));
    }

    const comments = readComments(oxlint, scratch, current);

    return findAdded(findUnexplained(comments, current), findUnexplained(comments, before)).map(
      ({ file, line, text }) => `${file}:${line}: ${text} has no reason; add one after " -- "`,
    );
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}
