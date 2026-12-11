---
'auto-anti-slop': minor
---

- Add four rules, on by default, for code and tests that only look finished: `no-placeholder-implementation`, `no-silent-fallback`, `no-tautological-assertion` and `no-test-env-branch`.
- Add `npx auto-anti-slop --integrity`, a CI check that a branch keeps its lint rules, limits, ignore patterns and baseline as strict as they were.
- The agent hook lints files the branch has committed, as well as uncommitted changes.
