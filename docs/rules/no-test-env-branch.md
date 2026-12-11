# `anti-slop/no-test-env-branch`

Code that returns a made-up result when it detects a test runner makes the tests pass without running the real code. Pass in what the code depends on, and pass a fake in the test.

## ❌ Bad

```ts
export async function charge(amount: number): Promise<boolean> {
  if (process.env.NODE_ENV === 'test') {
    return true;
  }

  const response = await fetch('/charge', { body: String(amount), method: 'POST' });

  return response.ok;
}
```

## ✅ Good

```ts
type Send = (amount: number) => Promise<Response>;

export async function charge(amount: number, send: Send): Promise<boolean> {
  const response = await send(amount);

  return response.ok;
}
```

The rule covers `NODE_ENV` and similar variables compared with `'test'`, and runner variables such as `VITEST` and `JEST_WORKER_ID`, on `process.env` and `import.meta.env`.

It allows a branch that:

- skips a side effect, as in `if (NODE_ENV !== 'test') listen()`;
- returns nothing;
- picks between constants, such as log levels.

It reports a function that always returns a constant if the test branch skips work, such as a call or an assignment. In a function named as a check, such as `isAdmin` or `verifyToken`, a later `if` or `switch` counts as work too. It skips tests, mocks, examples and config files.

[Back to the rule list](../../README.md#added-rules)
