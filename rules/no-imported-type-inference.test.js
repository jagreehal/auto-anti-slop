// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noImportedTypeInferenceRule } from './no-imported-type-inference.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const error = { messageId: 'importedType' };
const zod = "import { z } from 'zod';\n";

tester.run('anti-slop/no-imported-type-inference', noImportedTypeInferenceRule, {
  valid: [
    // The module that owns the schema exports its type.
    `${zod}export const User = z.object({ name: z.string() });\nexport type User = z.infer<typeof User>;`,
    "import type { User } from './user';\nexport const name = (user: User) => user.name;",
    // A package's schema.
    `${zod}import { Config } from 'some-library';\ntype Config = z.infer<typeof Config>;`,
    `${zod}import library = require('some-library');\ntype Config = z.infer<typeof library.Config>;`,
    // Other inline imports.
    "import { User } from './user';\ntype A = import('other').infer<typeof User>;\ntype B = import('zod').ZodType<typeof User>;\ntype C = import('zod')<typeof User>;",
    // An alias of a schema declared in the file.
    `${zod}namespace Schemas {\n  export const User = z.object({});\n}\nimport User = Schemas.User;\ntype U = z.infer<typeof User>;`,
    // Aliases that refer to each other.
    `${zod}import A = B.User;\nimport B = A.User;\ntype U = z.infer<typeof A>;`,
    `${zod}import { Config } from '@scope/library';\ntype C = z.infer<typeof Config>;`,
    `${zod}export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {\n  return schema.parse(input);\n}`,
    // Another library's `infer`.
    "import * as other from 'other';\nimport { User } from './user';\ntype U = other.infer<typeof User>;",
    // A schema declared in the file.
    `${zod}import { Other } from './other';\nconst User = z.object({});\ntype U = z.infer<typeof User>;`,
    `${zod}import { User } from './user';\nexport function parse() {\n  const User = z.object({});\n  const value: z.infer<typeof User> = {};\n  return value;\n}`,
    // The module that owns the function exports its type.
    "export async function loadUser() {\n  return { name: 'Ada' };\n}\nexport type User = Awaited<ReturnType<typeof loadUser>>;",
    // A package's function, a global, and any function.
    "import { createClient } from 'some-library';\ntype Client = ReturnType<typeof createClient>;",
    'type Timer = ReturnType<typeof setTimeout>;',
    'type Result<F extends () => string> = ReturnType<F>;',
    `${zod}import { Base } from './base';\nexport interface Settings extends Base<typeof Base> {}\nexport class Fake extends Base<typeof Base> {}`,
    // Naming the type of a value or a module.
    "import { load } from './load';\nexport const copy: typeof load = load;\nexport type Loader = Mock<typeof load>;",
    "vi.mock('./load', async (original) => ({ ...(await original<typeof import('./load')>()) }));",
    "import { key } from './key';\ntype Value = Local[typeof key];\ntype Picked = Pick<Local, typeof key>;\ntype All = readonly (typeof key)[];",
    "const ROLES = ['admin', 'member'] as const;\nexport type Role = (typeof ROLES)[number];",
    // Data files and components.
    "import en from './en.json';\ntype Key = keyof typeof en;",
    "import Dialog from './Dialog.vue';\ntype DialogRef = InstanceType<typeof Dialog>;",
    // A parameter that shadows the import.
    "import { load } from './load';\nexport const run = (load: () => string): ReturnType<typeof load> => load();",
    // Another `ReturnType`.
    "import type { ReturnType } from 'other';\nimport { load } from './load';\ntype A = ReturnType<typeof load>;",
    "import { load } from './load';\ntype ReturnType<T> = T;\ntype A = ReturnType<typeof load>;",
    // Inline package imports and class members.
    `${zod}type C = z.infer<typeof import('some-library').Config>;\nclass Box {\n  schema = z.object({});\n  read(): z.infer<typeof this.schema> {\n    return {};\n  }\n}`,
  ],
  invalid: [
    {
      code: "import { loadUser } from './user';\ntype User = Awaited<ReturnType<typeof loadUser>>;",
      errors: [
        {
          message:
            'This works out `Awaited<ReturnType<typeof loadUser>>` from another module, so each importer names that type its own way. Export a named type for it from `./user`, and import it.',
        },
      ],
    },
    // The message names the whole type.
    {
      code: "import { load } from './load';\ntype Id = NonNullable<Awaited<ReturnType<typeof load>>['id']>;",
      errors: [{ message: /works out `NonNullable<Awaited<ReturnType<typeof load>>\['id'\]>`/u }],
    },
    // Heritage clauses.
    ...[
      `${zod}import { Env } from './env';\nexport interface Settings extends z.infer<typeof Env> {}`,
      "import { defaults } from './defaults';\nexport interface Settings extends Omit<typeof defaults, 'id'> {}",
      "import { Clock } from './clock';\nexport class Fake implements InstanceType<typeof Clock> {}",
    ].map((code) => ({ code, errors: [error] })),
    ...[
      "import type { loadUser } from '@/user';\nexport const name = (user: ReturnType<typeof loadUser>) => user.name;",
      "import * as users from '../user';\ntype User = ReturnType<typeof users.load>;",
      "type User = Awaited<ReturnType<typeof import('./user').loadUser>>;",
      "import { save } from './user';\ntype Input = Parameters<typeof save>[0];",
      "import { config } from './config';\ntype Config = Awaited<typeof config>;",
      "import { ROLES } from './roles';\ntype Role = (typeof ROLES)[number];",
      "import { STATUS } from './status';\ntype Name = keyof typeof STATUS;",
      "import { STATUS } from './status';\ntype Label = Labels[keyof typeof STATUS];",
      // The key is reported when the object is local, or from a package or data file.
      "import { STATUS } from './status';\nconst labels = { open: 'Open' };\ntype Label = (typeof labels)[keyof typeof STATUS];",
      "import { labels } from 'some-library';\nimport { STATUS } from './status';\ntype Label = (typeof labels)[keyof typeof STATUS];",
      "import labels from './labels.json';\nimport { STATUS } from './status';\ntype Label = (typeof labels)[keyof typeof STATUS];",
      // One type, one report.
      "import { LABELS } from './labels';\nimport { STATUS } from './status';\ntype Label = (typeof LABELS)[keyof typeof STATUS];",
      "import { STATUS } from './status';\ntype Status = (typeof STATUS)[keyof typeof STATUS];",
    ].map((code) => ({ code, errors: [error] })),
    // A type and a schema can share a name.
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
            'This works out `z.input<typeof User>` from another module, so each importer names that type its own way. Export a named type for it from `./user`, and import it.',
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
      errors: [{ message: /type for it from `\.\/user`/u }],
    },
    {
      code: `${zod}type U = z.infer<typeof import('./checks').progress.allPeriods>;`,
      errors: [error],
    },
    // A barrel can rename the schema, so the message suggests no declaration.
    {
      code: `${zod}import { User as UserSchema } from './user';\ntype U = z.infer<typeof UserSchema>;`,
      errors: [{ message: /^(?!.*export type).*Export a named type for it from `\.\/user`/u }],
    },
    // A default import.
    {
      code: `${zod}import UserSchema from './user';\ntype U = z.infer<typeof UserSchema>;`,
      errors: [{ message: /Export a named type for it from `\.\/user`/u }],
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
      errors: [{ message: /works out `import\('zod'\)\.z\.input<typeof User>`/u }],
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
    // Aliases of imports.
    {
      code: "import * as zod from 'zod';\nimport * as users from './user';\nimport Infer = zod.z.infer;\nimport User = users.User;\nimport Schema = User;\ntype U = Infer<typeof Schema>;",
      errors: [{ message: /type for it from `\.\/user`/u }],
    },
    // A CommonJS module can export the schema itself, with `export =`.
    {
      code: `${zod}type U = z.infer<typeof import('./schema.cjs')>;`,
      errors: [{ message: /type for it from `\.\/schema\.cjs`/u }],
    },
    {
      code: "import type { output } from 'zod/v4/core';\nimport { User } from './user';\ntype U = output<typeof User>;",
      errors: [error],
    },
  ],
});
