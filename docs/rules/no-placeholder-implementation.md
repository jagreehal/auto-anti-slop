# `anti-slop/no-placeholder-implementation`

Agents leave stubs and "... rest of the code" comments behind, then report the task as finished. A stub answers its callers without doing the work, and a comment like that often marks code the agent deleted.

## ❌ Bad

```ts
export function isAllowed(): boolean {
  // TODO: implement the permission check
  return true;
}
```

## ✅ Good

```ts
export function isAllowed(role: string): boolean {
  return role === 'admin';
}
```

The rule reports:

- a function that is empty, or only returns an empty value or a boolean, beside a comment that says it's unfinished;
- a function that only throws "not implemented", unless it's a method for subclasses to replace;
- a comment that stands in for code, such as `// ... existing code` or `// your logic here`.

Tests, mocks, examples and config files are skipped.

[Back to the rule list](../../README.md#added-rules)
