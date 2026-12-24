# `anti-slop/no-imported-type-inference`

Export a type from the file that declares its function, constant or schema, and import it where you need it. Your team shares one name for the type, and you can read it beside the code it describes.

## ❌ Bad

```ts
import { loadUser } from './user';

export type Team = { lead: Awaited<ReturnType<typeof loadUser>> };
```

## ✅ Good

```ts
import type { User } from './user';

export type Team = { lead: User };
```

In `user.ts`, next to the function:

```ts
export type User = { name: string };

export async function loadUser(id: string): Promise<User> {
  // …
}
```

You can also derive the type in the file that owns the value:

```ts
export const ROLES = ['admin', 'member'] as const;
export type Role = (typeof ROLES)[number];

export const User = z.object({ name: z.string() });
export type User = z.infer<typeof User>;
export type UserInput = z.input<typeof User>;
```

## What it checks

The rule reports types that importers work out with:

- `ReturnType`, `Parameters`, `Awaited`, `InstanceType`, `ConstructorParameters`, `NonNullable`, `Pick` and `Omit`
- `(typeof ROLES)[number]` and `keyof typeof STATUS`
- `z.infer`, `z.input`, `z.output` and `z.TypeOf` from Zod's entry points, including `zod/mini` and `zod/v4/core`

It checks annotations, `extends` and `implements` clauses, and nested types such as `Awaited<ReturnType<typeof loadUser>>`. It follows named and namespace imports, `import users = require('./user')`, aliases such as `import User = users.User`, and inline imports such as `typeof import('./user').User`.

It covers relative paths, and paths that start with `@/`, `~/` or `#`. It treats other aliases, such as `@app/user`, as packages.

You can still:

- derive types from a declaration in the same file, or from a package
- write `typeof load` on its own
- derive types from JSON, stylesheets, and Vue, Svelte or Astro components

[Back to the rule list](../../README.md#added-rules)
