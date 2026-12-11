# `anti-slop/no-fixed-sleep`

A test that sleeps for a fixed time is guessing how long the code takes. On a fast machine it wastes the time; on a busy CI machine it fails. Agents add sleeps to make a race pass once.

## ❌ Bad

```ts
import { expect, test } from 'vitest';

test('saves', async () => {
  const saved: Array<string> = [];
  setTimeout(() => saved.push('a'), 10);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(saved).toEqual(['a']);
});
```

## ✅ Good

```ts
import { expect, test, vi } from 'vitest';

test('saves', async () => {
  const saved: Array<string> = [];
  setTimeout(() => saved.push('a'), 10);
  await vi.waitFor(() => {
    expect(saved).toEqual(['a']);
  });
});
```

The rule looks inside callbacks passed to `test`, `it`, `describe` and their hooks. It reports `sleep(n)`, `delay(n)`, `wait(n)`, Playwright's `page.waitForTimeout(n)`, `setTimeout(n)` from `node:timers/promises`, and `new Promise((resolve) => setTimeout(resolve, n))`, when `n` is a number written in the code. A zero delay, which yields to the event loop, is allowed, and so is any file that uses fake timers.

[Back to the rule list](../../README.md#added-rules)
