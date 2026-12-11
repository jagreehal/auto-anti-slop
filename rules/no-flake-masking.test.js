// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noFlakeMaskingRule } from './no-flake-masking.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'retry' }];

tester.run('anti-slop/no-flake-masking', noFlakeMaskingRule, {
  valid: [
    "it('x', function () { expect(this.retries()).toBe(0); });",
    "const options = { timeout: 1000 }; test('x', { ...options }, () => {});",
    "test('x', { timeout: 10_000 }, () => {});",
    "test('x', { retry: 0 }, () => {});",
    "test.describe.configure({ mode: 'serial' });",
    'const options = { retry: 3 };',
    'fetchWithRetry({ retries: 3 });',
    'jest.retryTimes(0);',
  ],
  invalid: [
    "test('x', { retry: 3 }, () => {});",
    "describe('x', { retry: 2 }, () => {});",
    "it.concurrent('x', { retry: 1 }, async () => {});",
    'test.describe.configure({ retries: 2 });',
    'jest.retryTimes(3);',
    "it('x', function () { this.retries(2); });",
    "test('x', { retry: process.env.CI ? 2 : 0 }, () => {});",
  ].map((code) => ({ code, errors })),
});
