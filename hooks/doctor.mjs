// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

// `npx auto-anti-slop --doctor`: check the setup without changing anything. Each check passes,
// warns or fails; any failure exits with 1.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { baseline, readBaseline } from './baseline.mjs';

const own = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/** The version of a package installed in the project, or undefined. */
function installed(name) {
  try {
    const require = createRequire(join(process.cwd(), 'package.json'));

    return JSON.parse(readFileSync(require.resolve(`${name}/package.json`), 'utf8')).version;
  } catch {
    return undefined;
  }
}

const parts = (version) => version.split(/[.-]/).slice(0, 3).map(Number);

/** Whether a version is in a `^x.y.z` range: the same major version, and no older. */
export function inCaretRange(version, range) {
  const [want, have] = [parts(range.replace(/^\^/, '')), parts(version)];

  if (have[0] !== want[0]) {
    return false;
  }

  const newer = have.findIndex((part, index) => part !== want[index]);

  return newer === -1 || have[newer] > want[newer];
}

function checkOxlint() {
  const version = installed('oxlint');
  const range = own.peerDependencies.oxlint;

  if (version === undefined) {
    return ['fail', `oxlint isn't installed: npm install -D oxlint@${range}`];
  }

  return inCaretRange(version, range)
    ? ['pass', `oxlint ${version}`]
    : ['fail', `oxlint ${version}: the preset needs ${range}`];
}

function checkTsrs() {
  const version = installed('tsrs');
  const tested = own.devDependencies.tsrs;

  if (version === undefined) {
    return [
      'fail',
      `tsrs isn't installed, so type-aware rules can't run: npm install -D tsrs@${tested}`,
    ];
  }

  return version === tested
    ? ['pass', `tsrs ${version}`]
    : ['warn', `tsrs ${version}: the preset is tested with ${tested}, and tsrs has only betas`];
}

function checkVersions() {
  const node = Number(process.versions.node.split('.')[0]);

  return [
    node >= 24
      ? ['pass', `Node.js ${process.versions.node}`]
      : ['fail', `Node.js ${process.versions.node}: the preset needs 24 or later`],
    checkOxlint(),
    checkTsrs(),
  ];
}

function checkConfig({ config, usesPreset }) {
  if (config === undefined) {
    return [['fail', 'No Oxlint config: run npx auto-anti-slop to create one']];
  }

  return [
    usesPreset
      ? ['pass', `${config.file} uses the preset`]
      : ['fail', `${config.file} doesn't use the preset: spread it into the config`],
    existsSync('tsconfig.json')
      ? ['pass', 'tsconfig.json found for type-aware rules']
      : ['warn', 'No tsconfig.json: type-aware rules need one in the project root'],
  ];
}

function checkHooks({ hooks, hook }) {
  const results = hooks.map(({ agent, file }) =>
    read(file).includes(hook)
      ? ['pass', `${agent} hook in ${file}`]
      : ['warn', `No ${agent} hook in ${file}: run npx auto-anti-slop to add it`],
  );

  const agents = read('AGENTS.md').includes(`## Linting (${own.name})`);

  return [
    ...results,
    agents
      ? ['pass', 'AGENTS.md explains the lint hook']
      : ['warn', "AGENTS.md doesn't explain the lint hook: run npx auto-anti-slop to add it"],
  ];
}

function workflows() {
  const dir = '.github/workflows';

  try {
    return readdirSync(dir)
      .map((file) => read(join(dir, file)))
      .join('\n');
  } catch {
    return '';
  }
}

function checkProject() {
  const recorded = readBaseline(process.cwd());
  const counts = Object.values(recorded ?? {}).flatMap((rules) => Object.values(rules));
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  let scripts = {};

  try {
    ({ scripts = {} } = JSON.parse(read('package.json')));
  } catch {
    // An unreadable package.json is reported as having no lint script.
  }

  return [
    ...(recorded === undefined
      ? []
      : [
          [
            'pass',
            `${baseline} records ${total} existing findings in ${Object.keys(recorded).length} files`,
          ],
        ]),
    Object.values(scripts).some((script) => /\boxlint\b/.test(script))
      ? ['pass', 'A package.json script runs oxlint']
      : ['warn', 'No package.json script runs oxlint: add it to your lint script and CI'],
    workflows().includes('--integrity')
      ? ['pass', 'CI runs the integrity check']
      : [
          'warn',
          `CI doesn't run npx ${own.name} --integrity, which catches a branch loosening its rules`,
        ],
  ];
}

const marks = { fail: '✗', pass: '✓', warn: '!' };

/** Print every check, and return whether none failed. */
export function doctor(setup) {
  const results = [
    ...checkVersions(),
    ...checkConfig(setup),
    ...checkHooks(setup),
    ...checkProject(),
  ];

  for (const [status, message] of results) {
    (status === 'pass' ? console.log : console.error)(`${marks[status]} ${message}`);
  }

  return results.every(([status]) => status !== 'fail');
}
