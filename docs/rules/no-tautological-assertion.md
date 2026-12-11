# `anti-slop/no-tautological-assertion`

An assertion that passes whatever the code does tests nothing. Agents write them to make a failing test pass, or to make an empty one look finished.

## ❌ Bad

```ts
import { expect, test } from 'vitest';

test('adds', () => {
  expect(true).toBe(true);
});
```

## ✅ Good

```ts
export const add = (a: number, b: number): number => a + b;

// In the test: expect(add(1, 2)).toBe(3)
```

The rule covers constants, and a variable compared with itself, in `expect` and `assert`. Comparing a property with itself is allowed, because a getter can return something else on each read. Assertions that always fail are allowed, because they mark code that shouldn't be reached. Type tests (`*.test-d.ts`) are skipped.

[Back to the rule list](../../README.md#added-rules)
