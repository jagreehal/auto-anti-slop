// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noElapsedTimeBoundRule } from './no-elapsed-time-bound.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'elapsed' }];

tester.run('anti-slop/no-elapsed-time-bound', noElapsedTimeBoundRule, {
  valid: [
    'expect(result.length).toBeLessThan(100);',
    'const start = Date.now(); run(); expect(Date.now()).toBeGreaterThan(start);',
    'expect(end - start).toBeLessThan(100);',
    'assert(count < 10);',
    'vi.useFakeTimers(); const start = Date.now(); run(); expect(Date.now() - start).toBeLessThan(100);',
    'const clock = sinon.useFakeTimers(); const start = Date.now(); run(); expect(Date.now() - start).toBeLessThan(100);',
  ],
  invalid: [
    '// TODO: useFakeTimers\nconst start = Date.now(); run(); expect(Date.now() - start).toBeLessThan(100);',
    'const start = Date.now(); run(); expect(Date.now() - start).toBeLessThan(100);',
    'const start = performance.now(); run(); const elapsed = performance.now() - start; expect(elapsed).toBeLessThanOrEqual(50);',
    'const t0 = Date.now(); const t1 = Date.now(); expect(t1 - t0).toBeGreaterThan(10);',
    'const start = Date.now(); run(); expect(Date.now() - start).not.toBeGreaterThan(100);',
    'const start = Date.now(); run(); assert(Date.now() - start < 100);',
    'const start = Date.now(); run(); assert.ok(100 > Date.now() - start);',
  ].map((code) => ({ code, errors })),
});
