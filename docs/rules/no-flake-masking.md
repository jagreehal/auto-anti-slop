# `anti-slop/no-flake-masking`

Retrying a test until it passes hides the race that makes it fail. The bug stays, and so does the time spent on the retries. Agents add retries when a test fails some of the time.

## ❌ Bad

```ts
import { expect, test } from 'vitest';

test('loads', { retry: 3 }, () => {
  expect([1, 2].length).toBe(2);
});
```

## ✅ Good

```ts
import { expect, test } from 'vitest';

test('loads', () => {
  expect([1, 2].length).toBe(2);
});
```

The rule reports a non-zero `retry` or `retries` option passed to `test`, `it` or `describe` (including Playwright's `test.describe.configure`), `jest.retryTimes(n)`, and Mocha's `this.retries(n)`. Retries set for the whole project, in the runner's config file, are a team decision and aren't reported. Neither are timeouts: a slow integration test can need a longer one.

[Back to the rule list](../../README.md#added-rules)
