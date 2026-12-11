// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noTautologicalAssertionRule } from './no-tautological-assertion.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'alwaysPasses' }];

tester.run('anti-slop/no-tautological-assertion', noTautologicalAssertionRule, {
  valid: [
    'assert.strictEqual();',
    'assert.strictEqual(value);',
    'expect(value).toBe();',
    'expect(1n + 1).toBe(2);',
    'let reads = 0; const counter = { get value() { return ++reads; } }; expect(counter.value).toBe(counter.value);',
    'expect(add(1, 1)).toBe(2);',
    'expect(value).toBe(other);',
    'expect(next()).toBe(next());',
    'expect(items[index()]).toBe(items[index()]);',
    'expect(value).not.toBe(value);',
    'assert.strictEqual(this.counter.value, this.counter.value);',
    // These always fail, to mark code that shouldn't be reached.
    'expect(true).toBe(false);',
    "assert.ok(false, 'unreachable');",
    'expect({}).toBe({});',
    'expect(true);',
    'expect.assertions(1);',
    "expect('text').toMatchSnapshot();",
    'assert(value);',
    'assert.equal(value, 1);',
    'assert();',
    { code: 'expect(value).toEqual(value);', filename: 'src/user.test-d.ts' },
  ],
  invalid: [
    'expect(true).toBe(true);',
    'expect(1 + 1).toBe(2);',
    'expect(true).toBeTruthy();',
    'expect(1).not.toBe(2);',
    "expect('a').toBeDefined();",
    'expect(undefined as string).toBe(undefined);',
    'expect(value).toEqual(value);',
    'expect({ a: [1] }).toEqual({ a: [1] });',
    'assert(true);',
    'assert.ok(1);',
    'assert.strictEqual(value, value);',
  ].map((code) => ({ code, errors })),
});
