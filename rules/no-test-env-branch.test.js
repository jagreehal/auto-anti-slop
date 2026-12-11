// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noTestEnvBranchRule } from './no-test-env-branch.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'testResult' }];

const inTests = (condition) =>
  `function allowed(role) { if (${condition}) { return true; } return check(role); }`;

tester.run('anti-slop/no-test-env-branch', noTestEnvBranchRule, {
  valid: [
    'const enabled = false && enabled; function f() { if (enabled) { return true; } return g(); }',
    'const MISSING = null; function find(id) { if (process.env.VITEST) { return MISSING; } return load(id); }',
    'const a = x && b; const b = x && a; function f() { if (!a) { return true; } return g(); }',
    inTests("process.env.NODE_ENV === 'production'"),
    inTests('process.env.DEBUG'),
    inTests("process.env.NODE_ENV !== 'test'"),
    // Skipping a side effect isn't a result.
    "function start() { if (process.env.NODE_ENV !== 'test') { app.listen(); } }",
    "function track(event) { if (process.env.NODE_ENV === 'test') { return; } send(event); }",
    "function find(id) { if (process.env.NODE_ENV === 'test') { return null; } return load(id); }",
    "function load() { if (process.env.NODE_ENV === 'test') { return readFixture(); } return read(); }",
    "function find(id) { if (process.env.NODE_ENV === 'test') { return void 0; } return load(id); }",
    // Settings.
    "const INFO = 'info'; function level() { if (process.env.NODE_ENV === 'test') { return 'silent'; } return INFO; }",
    "const INFO = 'info'; const level = () => (process.env.NODE_ENV === 'test' ? 'silent' : INFO);",
    "function level() { if (process.env.NODE_ENV === 'test') { return 'silent'; } return 'info'; }",
    "function level(verbose) { if (process.env.NODE_ENV === 'test') { return 'silent'; } if (!verbose) { return 'info'; } return 'debug'; }",
    // A setting named like a check, with nothing to decide.
    'function isAuthorizedByDefault() { if (process.env.VITEST) { return true; } return false; }',
    "function isInvalidated(user) { if (process.env.VITEST) { return true; } if (user.role !== 'admin') { return false; } return true; }",
    // Work before the branch runs in tests too.
    "function level() { start(); if (process.env.NODE_ENV === 'test') { return 'silent'; } return 'info'; }",
    "const level = () => (process.env.NODE_ENV === 'test' ? 'silent' : 'info');",
    "const isTest = process.env.NODE_ENV === 'test';",
    'const a = b; const b = a; function f() { if (a) { return true; } return g(); }',
    { code: inTests('process.env.VITEST'), filename: 'src/__tests__/helper.ts' },
    { code: inTests('process.env.VITEST'), filename: 'src/app.test.ts' },
  ],
  invalid: [
    ...['isAdmin', 'verifyUser', 'has_permission'].map((name) => ({
      code: `function ${name}(user) { if (process.env.VITEST) { return true; } if (user.role !== 'admin') { return false; } return true; }`,
      errors,
    })),
    {
      code: "class Guard { isAllowed(user) { if (process.env.VITEST) { return true; } switch (user.role) { case 'admin': return true; default: return false; } } }",
      errors,
    },
    ...[
      'sql`delete from users`;',
      'yield job;',
      "import('./job.js');",
      'if (job.failed) { throw job.error; }',
      'for (const item of job) { if (item.failed) { return false; } }',
    ].map((skipped) => ({
      code: `function* run(job) { if (process.env.VITEST) { return true; } ${skipped} return true; }`,
      errors,
    })),
    {
      code: 'function bump(state) { if (process.env.VITEST) { return true; } state.count++; return true; }',
      errors,
    },
    {
      code: 'function remove(cache, key) { if (process.env.VITEST) { return true; } delete cache[key]; return true; }',
      errors,
    },
    {
      code: 'function verify(token) { if (process.env.VITEST) { return true; } if (!jwt.verify(token)) { return false; } return true; }',
      errors,
    },
    {
      code: 'async function save(data) { if (process.env.VITEST) { return true; } await database.save(data); return true; }',
      errors,
    },
    { code: inTests("process.env.NODE_ENV === 'test'"), errors },
    { code: inTests("'test' === process.env['NODE_ENV']"), errors },
    { code: inTests("import.meta.env.MODE === 'test'"), errors },
    { code: inTests('process.env.VITEST'), errors },
    { code: inTests("process.env.NODE_ENV === 'test' && role"), errors },
    { code: `const isTest = process.env.NODE_ENV === 'test'; ${inTests('isTest')}`, errors },
    {
      code: "function pay() { if (process.env.NODE_ENV !== 'test') { return charge(); } else { return { ok: true }; } }",
      errors,
    },
    {
      code: "const USER = { id: 1 }; async function user(id) { if (process.env.NODE_ENV === 'test') { return Promise.resolve(USER); } return load(id); }",
      errors,
    },
    {
      code: "const pay = () => (process.env.NODE_ENV === 'test' ? { ok: true } : charge());",
      errors,
    },
  ],
});
