# auto-anti-slop

An Oxlint preset for the code coding agents get wrong: unparsed `unknown`
values, casts that switch off the type checker, unhandled promises, tests
faked to pass and functions too tangled to review. One setup command adds a
hook that hands lint errors back to Claude Code, Codex, Cursor, GitHub Copilot
or Gemini CLI before the agent finishes its turn.

## Install

Requires Node.js 24 or later. In the project root:

```sh
npm install -D auto-anti-slop oxlint@^1.94.0 tsrs@^7.1.0
npx auto-anti-slop
npx oxlint
```

`tsrs` runs the type-aware rules. With pnpm, run `pnpm add -D` and
`pnpm exec auto-anti-slop`; with Yarn, `yarn add -D` and `yarn auto-anti-slop`.

`npx auto-anti-slop` sets the project up:

- creates `oxlint.config.ts` with the preset, unless an Oxlint config exists;
- when it creates that config, records the findings in existing code in
  `oxlint-suppressions.json`, so only new ones fail. If that file already
  exists, setup keeps it and records nothing;
- adds the [lint hook](#the-agent-hook) to `.claude/settings.json`,
  `.codex/hooks.json`, `.cursor/hooks.json`,
  `.github/hooks/auto-anti-slop.json` (GitHub Copilot, which VS Code also
  reads) and `.gemini/settings.json`;
- adds a short lint section to `AGENTS.md`, which Codex, Cursor and Copilot read;
- copies the [migration skill](skills/migrate-oxlint-config/SKILL.md) to
  `.claude/skills` and `.agents/skills`.

It keeps existing settings, and running it twice changes nothing. Run
`npx auto-anti-slop --doctor` at any time to check the setup. Codex and
Cursor run project hooks only once you trust them: use `/hooks` in Codex, and
trust the workspace in Cursor. Copilot also runs repository hooks only in a
trusted workspace.

Add `oxlint` to your lint script and CI. The preset doesn't run the compiler:
keep your type-check command, or set `options.typeCheck` to `true`.

### A project that already has an Oxlint config

Setup leaves your config alone and warns if the preset isn't in it. Add the
preset, then run setup again. A JSON config (`.oxlintrc.json`) can't load the
preset's plugins, so move its settings into `oxlint.config.ts`:

```ts
// oxlint.config.ts
import autoAntiSlop from 'auto-anti-slop';
import { defineConfig } from 'oxlint';

export default defineConfig({
  ...autoAntiSlop,
  ignorePatterns: [...autoAntiSlop.ignorePatterns, 'dist/**'],
  rules: { ...autoAntiSlop.rules, 'no-console': 'off' },
  overrides: [...autoAntiSlop.overrides, { files: ['scripts/**'], rules: { 'no-console': 'off' } }],
});
```

Spread the preset's `rules`, `overrides` and `ignorePatterns` as shown;
without the spread, your values replace the preset's. Then delete the old
config file.

### React and other JSX

The right React, hooks and accessibility rules depend on your framework and
its version, so you choose them. Here they come from Oxlint's own plugins:

```ts
// oxlint.config.ts
import autoAntiSlop from 'auto-anti-slop';
import { defineConfig } from 'oxlint';

export default defineConfig({
  ...autoAntiSlop,
  plugins: [...autoAntiSlop.plugins, 'react', 'jsx-a11y'],
  rules: {
    ...autoAntiSlop.rules,
    'react/rules-of-hooks': 'error',
    'react/exhaustive-deps': 'error',
    'jsx-a11y/alt-text': 'error',
  },
});
```

List the plugin in `plugins` to turn on its rules.

### A project with existing code

Setup records findings in code written before the preset, so `npx oxlint`
passes from the start. Commit the `oxlint-suppressions.json` it writes.

- If that file exists, setup keeps it, and `npx oxlint` reports findings it
  doesn't list. Run `npx auto-anti-slop --baseline` to replace it.
- If you have a config, add the preset and run the same command.
- To see every finding, delete the file.
- Fix syntax errors first. Setup stops on them before it writes anything.
- If a config, or a file it loads, changes while setup lints, setup stops and
  asks you to run it again.

See [Existing projects](#existing-projects) for how the baseline works.

## The agent hook

When the agent finishes a turn, the hook lints the JavaScript and TypeScript
files changed since the branch left `origin`'s default branch, or a local `main`
or `master`. Without one of those, it lints uncommitted changes. If Oxlint
reports errors, the hook sends them to the agent, which fixes the code. The agent gets one retry: if
errors remain, the hook logs them and lets the agent stop. Claude Code and
Codex show that log in the hook output; Cursor writes it to its hooks log.

The hook runs once per turn, not after every edit, so it lints the whole
change at once and doesn't slow the agent down mid-task. It also lints what the
branch has already committed, so an agent can't get past it by committing.

## Check the setup

```sh
npx auto-anti-slop --doctor
```

It changes nothing. It checks the Node.js, oxlint and tsrs versions, that the
config uses the preset, that there's a `tsconfig.json` for the type-aware
rules, which agent hooks are installed, how many findings the baseline still
records, and whether your lint script and CI run oxlint and the integrity
check. It exits with 1 if a check fails; warnings don't change the exit code.

## Keep checks strict in CI

Run the integrity check on pull requests to catch a branch that loosens its own
lint rules:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 0 # the check needs the branch's history
# ...install dependencies, then:
- run: npx auto-anti-slop --integrity
```

It compares the working tree with the commit where the branch left the default
branch, or the branch you name with `--base`. It fails if the branch:

- turns a rule off, lowers it to a warning or raises its limit, for the project
  or for any file;
- adds an `ignorePatterns` entry or stops linting a file;
- turns off type-aware rules or removes a config;
- records more findings in `oxlint-suppressions.json` for a rule that was on;
- adds an `oxlint-disable` or `eslint-disable` comment without a reason after
  `--`, as in `// oxlint-disable-next-line no-eval -- runs trusted input`.

It exits with 1 if it finds any of these, and 2 if it can't compare. Give it a
CI job of its own, so a reviewer can approve a deliberate change. It reads Oxlint
config files; review changes to files they import or extend, and to `lint` in a
Vite+ config, by hand.

<a id="added-rules"></a>

## What the rules catch

Each rule links to a page with a failing example and a fix.
`test/docs.test.js` lints every example against the full preset.

**Unparsed input.** Parse data once where it enters the program, then pass
real types.

| Rule                                                                             | Flags                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------ |
| [`anti-slop/no-unknown-parameters`](docs/rules/no-unknown-parameters.md)         | Parameters typed `unknown`                       |
| [`anti-slop/no-unknown-returns`](docs/rules/no-unknown-returns.md)               | Functions that return `unknown`                  |
| [`anti-slop/no-unknown-type-aliases`](docs/rules/no-unknown-type-aliases.md)     | `type Payload = unknown`                         |
| [`anti-slop/no-unsafe-dictionary-type`](docs/rules/no-unsafe-dictionary-type.md) | `Record<string, unknown>` and `any`-valued maps  |
| [`anti-slop/no-object-parameters`](docs/rules/no-object-parameters.md)           | Parameters typed `object`                        |
| [`anti-slop/no-runtime-typeof`](docs/rules/no-runtime-typeof.md)                 | `typeof` checks scattered through business logic |

**Casts that hide bugs.** Each of these tells TypeScript to stop checking.

| Rule                                                                                                             | Flags                                         |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [`anti-slop/require-safety-comment-for-type-assertion`](docs/rules/require-safety-comment-for-type-assertion.md) | `as` casts without a `SAFETY:` comment        |
| [`anti-slop/no-chained-type-assertions`](docs/rules/no-chained-type-assertions.md)                               | `as unknown as T`                             |
| [`anti-slop/no-widen-then-assert`](docs/rules/no-widen-then-assert.md)                                           | Widening to `unknown`, then casting back      |
| [`anti-slop/no-known-value-widening`](docs/rules/no-known-value-widening.md)                                     | Annotations that discard a value's exact type |
| [`anti-slop/no-reflect-get`](docs/rules/no-reflect-get.md)                                                       | `Reflect.get`, which returns `any`            |
| [`anti-slop/no-reflect-apply`](docs/rules/no-reflect-apply.md)                                                   | `Reflect.apply`, which drops parameter types  |

**Code that's hard to review.**

| Rule                                                                                               | Flags                                         |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| [`complexity`](docs/rules/complexity.md)                                                           | Functions with more than 10 paths             |
| [`sonarjs/cognitive-complexity`](docs/rules/cognitive-complexity.md)                               | Deeply nested logic, scoring above 15         |
| [`anti-slop/require-readable-spacing`](docs/rules/require-readable-spacing.md)                     | Missing blank lines between steps (autofixes) |
| [`anti-slop/no-shape-in-symbol-names`](docs/rules/no-shape-in-symbol-names.md)                     | Names like `UserShape`                        |
| [`anti-slop/no-conditional-empty-object-spread`](docs/rules/no-conditional-empty-object-spread.md) | `...(cond ? { a } : {})`                      |

**Leaky modules.** A deep module hides a lot behind a narrow interface.

| Rule                                                                                   | Flags                                                      |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [`anti-slop/no-exposed-mutable-field`](docs/rules/no-exposed-mutable-field.md)         | Publicly writable state on a class that keeps some private |
| [`anti-slop/no-export-all`](docs/rules/no-export-all.md)                               | `export *` from a relative path (opt-in)                   |
| [`anti-slop/no-imported-schema-inference`](docs/rules/no-imported-schema-inference.md) | `z.infer<typeof Schema>` on a schema from another module   |

**Faked work.** Code and tests that look finished but aren't.

| Rule                                                                                     | Flags                                         |
| ---------------------------------------------------------------------------------------- | --------------------------------------------- |
| [`anti-slop/no-placeholder-implementation`](docs/rules/no-placeholder-implementation.md) | Stubs, and comments standing in for code      |
| [`anti-slop/no-test-env-branch`](docs/rules/no-test-env-branch.md)                       | Made-up results returned only in tests        |
| [`anti-slop/no-silent-fallback`](docs/rules/no-silent-fallback.md)                       | `catch { return [] }` after an awaited call   |
| [`anti-slop/no-tautological-assertion`](docs/rules/no-tautological-assertion.md)         | `expect(true).toBe(true)`                     |
| [`anti-slop/no-fixed-sleep`](docs/rules/no-fixed-sleep.md)                               | Tests that sleep a fixed time                 |
| [`anti-slop/no-flake-masking`](docs/rules/no-flake-masking.md)                           | Tests retried until they pass                 |
| [`anti-slop/no-elapsed-time-bound`](docs/rules/no-elapsed-time-bound.md)                 | `expect(Date.now() - start).toBeLessThan(50)` |

**Wasted work.**

| Rule                                                                               | Flags                                |
| ---------------------------------------------------------------------------------- | ------------------------------------ |
| [`anti-slop/no-array-filter-map`](docs/rules/no-array-filter-map.md)               | `.filter().map()` passes             |
| [`anti-slop/no-reduce-accumulator-copy`](docs/rules/no-reduce-accumulator-copy.md) | Reducers that copy their accumulator |

**Tests.**

| Rule                                                             | Flags                     |
| ---------------------------------------------------------------- | ------------------------- |
| [`anti-slop/no-module-mocking`](docs/rules/no-module-mocking.md) | `vi.mock` and `jest.mock` |

Licenses and credits are in [NOTICE.md](NOTICE.md).

### Base rules

The preset also turns on over 300 Oxlint rules: almost all of Oxlint's
framework-neutral correctness rules, plus suspicious, pedantic and performance
rules that catch bugs. Style rules stay off. I ran each candidate on real codebases and
left out the ones that flagged idiomatic code. What you'll notice day to day:

- Each enabled rule is an error, and an unused `eslint-disable` or
  `oxlint-disable` comment is a warning. The preset lists rules one by one, so
  you decide when to take new ones.
- `==` and `!=` are errors, including against `null`. Write
  `value === null || value === undefined`.
- Passing a promise-returning function where `void` is expected is an error,
  except in JSX attributes such as `onClick`.
- Floating promises, `eval`, `console` and `@ts-ignore` are errors.
- Import cycles, files over 2,000 lines, mutating `.sort()` (use
  `.toSorted()`), `||` where `??` is meant, deprecated APIs, and tests without
  an `expect` are errors.
- Conditions must test what they mean: `if (count)` on a `number | undefined`
  and checks the types already settle are errors
  (`typescript/strict-boolean-expressions`, `typescript/no-unnecessary-condition`).
- Functions take at most 3 parameters; pass an object beyond that. Exported
  functions declare their return types.
- Test files, including `*.test.int.ts`, relax the unsafe-`any` and throw
  checks. JavaScript files skip the unsafe-`any`, condition and return-type
  rules.

## Existing projects

`--baseline` lints the project and records in `oxlint-suppressions.json` how
many findings each file has for each rule, replacing any existing baseline. It
lints the files `npx oxlint` would, with the same configs, and swaps the new
file in when it finishes, so a run that stops early keeps your old baseline. The
file keeps its permissions, and a symlink stays a symlink. A baseline with other
hard links, another owner, or an ACL that can't be copied is rewritten in place
instead, as is any baseline on a system without `cp`. If you have a config,
it must load the preset's plugin and enable at least half as many error-level
rules as the preset. From then on:

- New findings fail, in CI and in the agent hook. Recorded ones don't. Oxlint
  compares counts, so a new finding passes if you fix a recorded one for the same
  rule in the same file.
- Fixing recorded findings also fails until you run
  `npx oxlint --prune-suppressions`, so the baseline can only shrink. The
  agent hook prunes for you, and drops entries for deleted files.

To pay the baseline down, give your agent the
[migration skill](skills/migrate-oxlint-config/SKILL.md). It works one rule at
a time: it fixes every finding of a rule and removes the rule from the
baseline.

### Upgrading

A new version can add rules. `--suppress-all` records every finding, so run
it on a tree that already passes:

1. Before upgrading, run `npx oxlint` and fix anything it reports.
2. Upgrade, run `npx oxlint`, and fix what you can.
3. Run `npx oxlint --suppress-all` and review `git diff oxlint-suppressions.json`:
   it should add only findings from new or changed rules.

## Development

Use Node.js 24 and [Vite+](https://viteplus.dev/guide/): `vp install`,
`vp check`, `vp test`. [`examples/`](examples/README.md) holds small projects
linted with the whole preset, with their findings saved. `vp pm pack` builds a
tarball to try in another project. Include an example of the lint change in
any pull request that changes a rule, and run `pnpm changeset` to describe the
change. Report vulnerabilities through the [security policy](SECURITY.md).

## Releases

Releases use Changesets. When
pull requests with changesets merge to `main`, the Release workflow opens a
release pull request that bumps the version and updates `CHANGELOG.md`.
Merging it runs the checks and tests, then publishes to npm with provenance.
