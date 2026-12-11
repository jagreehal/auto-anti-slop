---
'auto-anti-slop': minor
---

- Add `no-fixed-sleep`, `no-flake-masking` and `no-elapsed-time-bound`, on by default, for tests that sleep, retry or time themselves to pass.
- `no-runtime-typeof` allows `typeof` inside type guards.
- Setup adds the lint hook for GitHub Copilot and Gemini CLI.
- Add `npx auto-anti-slop --doctor` to check versions, config, hooks and CI.
