# `anti-slop/no-imported-schema-inference`

Export a Zod schema's type next to the schema, under the same name, and import that type where you need it. Your team then shares one name for it, and a reader finds the schema and its type in one place.

## ❌ Bad

```ts
import { z } from 'zod';
import { User } from './user';

export type Team = { lead: z.infer<typeof User>; members: Array<z.infer<typeof User>> };
```

## ✅ Good

```ts
import type { User } from './user';

export type Team = { lead: User; members: Array<User> };
```

In `user.ts`, next to the schema:

```ts
export const User = z.object({ name: z.string() });
export type User = z.infer<typeof User>;
```

A transform gives a schema different input and output types. Export both:

```ts
export type User = z.infer<typeof User>;
export type UserInput = z.input<typeof User>;
```

The rule checks `z.infer`, `z.input`, `z.output` and `z.TypeOf` from Zod's entry points, including `zod/mini` and `zod/v4/core`. It follows named and namespace imports, `import users = require('./user')`, aliases such as `import User = users.User`, and inline imports such as `typeof import('./user').User`.

It reports schemas imported from a relative path, or through a path that starts with `@/`, `~/` or `#`. You can derive a type from a schema in the same file, or from a package's schema. The rule reads other aliases, such as `@app/user`, as packages.

[Back to the rule list](../../README.md#added-rules)
