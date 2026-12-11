# `anti-slop/no-elapsed-time-bound`

Asserting that code ran in under so many milliseconds fails when the machine is busy, and says nothing about whether the result is right. Agents add these to "test" performance.

## ❌ Bad

```ts
import { expect, test } from 'vitest';

test('sorts quickly', () => {
  const start = Date.now();
  const sorted = [3, 1, 2].toSorted((a, b) => a - b);
  expect(Date.now() - start).toBeLessThan(50);
  expect(sorted).toEqual([1, 2, 3]);
});
```

## ✅ Good

```ts
import { expect, test } from 'vitest';

test('sorts', () => {
  const sorted = [3, 1, 2].toSorted((a, b) => a - b);
  expect(sorted).toEqual([1, 2, 3]);
});
```

The rule reports `toBeLessThan`, `toBeGreaterThan` and their `OrEqual` forms, and `assert(a < b)`, when one side is `Date.now() - …` or `performance.now() - …`, directly or through a `const`. Files that use fake timers are skipped, because there the clock only moves when the test moves it. Measure performance with a benchmark (`vitest bench`), not in a unit test.

[Back to the rule list](../../README.md#added-rules)
