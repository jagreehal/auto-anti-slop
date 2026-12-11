// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noFixedSleepRule } from './no-fixed-sleep.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const errors = [{ messageId: 'fixedSleep' }];

tester.run('anti-slop/no-fixed-sleep', noFixedSleepRule, {
  valid: [
    "test('x', async () => { await vi.waitFor(() => expect(done).toBe(true)); });",
    "test('x', async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });",
    "test('x', () => { setTimeout(callback, 100); });",
    "test('x', async () => { await sleep(ms); });",
    'export const pause = () => new Promise((resolve) => setTimeout(resolve, 100));',
    'export async function retry() { await sleep(100); }',
    "vi.useFakeTimers(); test('x', async () => { const done = sleep(100); await vi.advanceTimersByTimeAsync(100); await done; });",
    "test('x', async () => { await sleep(100); }); beforeEach(() => { jest.useFakeTimers(); });",
    "test('x', async ({ page }) => { await page.clock.install(); await page.waitForTimeout(500); });",
    "const clock = FakeTimers.install(); test('x', async () => { await sleep(100); });",
  ],
  invalid: [
    "// TODO: useFakeTimers\ntest('x', async () => { await sleep(50); });",
    "test('x', async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });",
    "it('x', async () => { await new Promise((r) => { setTimeout(r, 2 * 1000); }); });",
    "test('x', async () => { await sleep(50); });",
    "test('x', async ({ page }) => { await page.waitForTimeout(500); });",
    "import { setTimeout } from 'node:timers/promises'; test('x', async () => { await setTimeout(100); });",
    'const DELAY = 200; beforeEach(async () => { await delay(DELAY); });',
    "test.each([1])('x', async () => { await helpers.wait(10); });",
    "describe('x', () => { it('y', async () => { await sleep(1); }); });",
  ].map((code) => ({ code, errors })),
});
