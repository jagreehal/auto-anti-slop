// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noImportedSchemaInferenceRule } from './no-imported-schema-inference.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const error = { messageId: 'importedSchema' };
const zod = "import { z } from 'zod';\n";

tester.run('anti-slop/no-imported-schema-inference', noImportedSchemaInferenceRule, {
  valid: [
    // The module that owns the schema exports its type.
    `${zod}export const User = z.object({ name: z.string() });\nexport type User = z.infer<typeof User>;`,
    // Importers use that type.
    "import type { User } from './user';\nexport const name = (user: User) => user.name;",
    // A package's schema whose type it doesn't export can only be derived here.
    `${zod}import { Config } from 'some-library';\ntype Config = z.infer<typeof Config>;`,
    `${zod}import library = require('some-library');\ntype Config = z.infer<typeof library.Config>;`,
    // Inline imports that aren't Zod's infer, or read no imported schema.
    "import { User } from './user';\ntype A = import('other').infer<typeof User>;\ntype B = import('zod').ZodType<typeof User>;\ntype C = import('zod')<typeof User>;",
    // An alias of a schema declared in the file.
    `${zod}namespace Schemas {\n  export const User = z.object({});\n}\nimport User = Schemas.User;\ntype U = z.infer<typeof User>;`,
    // Aliases that refer to each other.
    `${zod}import A = B.User;\nimport B = A.User;\ntype U = z.infer<typeof A>;`,
    // A scoped package.
    `${zod}import { Config } from '@scope/library';\ntype C = z.infer<typeof Config>;`,
    // Generic over any schema.
    `${zod}export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {\n  return schema.parse(input);\n}`,
    // Not Zod's infer.
    "import * as other from 'other';\nimport { User } from './user';\ntype U = other.infer<typeof User>;",
    // A local name that happens to match nothing imported.
    `${zod}import { Other } from './other';\nconst User = z.object({});\ntype U = z.infer<typeof User>;`,
    `${zod}import { User } from './user';\nexport function parse() {\n  const User = z.object({});\n  const value: z.infer<typeof User> = {};\n  return value;\n}`,
    // No imported name to resolve.
    `${zod}type C = z.infer<typeof import('some-library').Config>;\nclass Box {\n  schema = z.object({});\n  read(): z.infer<typeof this.schema> {\n    return {};\n  }\n}`,
  ],
  invalid: [
    // A type with the same name doesn't shadow the schema.
    {
      code: `${zod}import { User } from './user';\nexport function parse() {\n  type User = z.infer<typeof User>;\n  return null as User | null;\n}`,
      errors: [error],
    },
    // The message keeps the helper, since a transform's input and output differ.
    {
      code: `${zod}import { User } from './user';\ntype U = z.input<typeof User>;`,
      errors: [
        {
          message:
            'This derives a type from `User`, which another module owns, so each importer names that type its own way. Export a named `z.input` type for it from `./user`, and import it.',
        },
      ],
    },
    {
      code: "import type { input } from 'zod';\nimport { User } from './user';\ntype U = input<typeof User>;",
      errors: [error],
    },
    {
      code: `${zod}import { User } from './user';\ntype U = z.infer<typeof User>;`,
      errors: [error],
    },
    {
      code: `${zod}type U = z.infer<typeof import('./user').User>;`,
      errors: [{ message: /from `import\('\.\/user'\)\.User`.*for it from `\.\/user`/u }],
    },
    {
      code: `${zod}type U = z.infer<typeof import('./checks').progress.allPeriods>;`,
      errors: [error],
    },
    // A barrel can rename the schema, so the message suggests no declaration.
    {
      code: `${zod}import { User as UserSchema } from './user';\ntype U = z.infer<typeof UserSchema>;`,
      errors: [
        { message: /^(?!.*export type).*Export a named `z\.infer` type for it from `\.\/user`/u },
      ],
    },
    // A default import doesn't tell what the schema is called in its module.
    {
      code: `${zod}import UserSchema from './user';\ntype U = z.infer<typeof UserSchema>;`,
      errors: [{ message: /Export a named `z\.infer` type for it from `\.\/user`/u }],
    },
    {
      code: "import type { infer as Infer } from 'zod';\nimport { User } from './user';\ntype U = Infer<typeof User>;",
      errors: [error],
    },
    {
      code: "import { User } from './user';\ntype U = import('zod').infer<typeof User>;",
      errors: [error],
    },
    {
      code: "import { User } from './user';\ntype U = import('zod').z.input<typeof User>;",
      errors: [{ message: /Export a named `z\.input` type/u }],
    },
    {
      code: "import type { User } from './user';\ntype U = import('zod').infer<typeof import('./user').User>;",
      errors: [error],
    },
    {
      code: "import zod = require('zod');\nimport { User } from './user';\ntype U = zod.infer<typeof User>;\ntype V = zod.z.infer<typeof User>;",
      errors: [error, error],
    },
    {
      code: `${zod}import users = require('./user');\ntype U = z.infer<typeof users.User>;`,
      errors: [error],
    },
    {
      code: `${zod}import type { User } from '../user';\nexport function name(user: z.output<typeof User>) {\n  return user;\n}`,
      errors: [error],
    },
    {
      code: `${zod}import { progress } from './checks';\ntype Progress = z.infer<typeof progress.allPeriods>;`,
      errors: [error],
    },
    {
      code: "import * as z from 'zod';\nimport * as replies from './replies';\ntype File = z.input<typeof replies.File>;",
      errors: [error],
    },
    {
      code: "import { z } from 'zod/v4';\nimport { User } from './user';\ntype U = Array<z.TypeOf<typeof User>>;",
      errors: [error],
    },
    {
      code: "import type { infer as Infer } from 'zod/v4/mini';\nimport { User } from './user';\ntype U = Infer<typeof User>;",
      errors: [error],
    },
    // Path aliases and subpath imports.
    ...['@/user', '~/user', '#user', '#/user'].map((source) => ({
      code: `${zod}import { User } from '${source}';\ntype U = z.infer<typeof User>;`,
      errors: [error],
    })),
    // An alias leads back to its import.
    {
      code: "import * as zod from 'zod';\nimport * as users from './user';\nimport Infer = zod.z.infer;\nimport User = users.User;\nimport Schema = User;\ntype U = Infer<typeof Schema>;",
      errors: [{ message: /from `Schema`.*`z\.infer` type for it from `\.\/user`/u }],
    },
    // A CommonJS module can export the schema itself, with `export =`.
    {
      code: `${zod}type U = z.infer<typeof import('./schema.cjs')>;`,
      errors: [{ message: /from `import\('\.\/schema\.cjs'\)`.*for it from `\.\/schema\.cjs`/u }],
    },
    {
      code: "import type { output } from 'zod/v4/core';\nimport { User } from './user';\ntype U = output<typeof User>;",
      errors: [error],
    },
  ],
});
