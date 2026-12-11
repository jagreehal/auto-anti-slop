# `anti-slop/no-silent-fallback`

Returning an empty list when a call fails tells the caller there was nothing to find. The failure shows up later as missing data, with no error to trace.

## ❌ Bad

```ts
export async function loadNames(): Promise<Array<string>> {
  try {
    const response = await fetch('/names');

    return (await response.text()).split(',');
  } catch {
    return [];
  }
}
```

## ✅ Good

```ts
export async function loadNames(): Promise<Array<string>> {
  const response = await fetch('/names');

  return (await response.text()).split(',');
}
```

The rule reports a `catch` that only returns `[]` or `{}` after an awaited call. If empty is the right answer, say why in a comment inside the `catch`. Returning `null` is allowed, because callers can tell it from an empty result. Tests, mocks, examples and config files are skipped.

[Back to the rule list](../../README.md#added-rules)
