// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noSilentFallbackRule } from './no-silent-fallback.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'swallowed' }];

const load = (handler) =>
  `async function load() { try { return await read(); } catch (error) { ${handler} } }`;

tester.run('anti-slop/no-silent-fallback', noSilentFallbackRule, {
  valid: [
    load('throw error;'),
    load('logger.error(error); return [];'),
    load('return null;'),
    load('return [fallback];'),
    load('/* No cache yet. */ return [];'),
    'function parse(text) { try { return JSON.parse(text); } catch { return {}; } }',
    'function f() { try { run(async () => { await g(); }); } catch { return []; } }',
    { code: load('return [];'), filename: 'scripts/load.test.ts' },
  ],
  invalid: [
    { code: load('return [];'), errors },
    { code: load('return {};'), errors },
    { code: load('return [] as string[];'), errors },
    {
      code: 'async function f() { try { const r = await fetch(url); return r; } catch { return []; } }',
      errors,
    },
  ],
});
