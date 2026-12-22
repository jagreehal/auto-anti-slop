// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

/** Zod's entry points, and its helpers that turn a schema into a type. */
const ZOD_SOURCES = new Set([
  'zod',
  'zod/v4',
  'zod/v4/core',
  'zod/v4/mini',
  'zod/v4-mini',
  'zod/mini',
  'zod/v3',
]);

const INFER = new Set(['infer', 'input', 'output', 'TypeOf']);

/** Relative paths, and the alias prefixes an npm package name can't start with. */
const PROJECT_SOURCE = /^(?:\.|#|@\/|~\/)/u;

/**
 * The import an identifier refers to, or null for a name declared in the file. A type and a value
 * can share a name, so this reads the resolved reference.
 */
function importDefinitionOf(sourceCode, identifier) {
  for (let scope = sourceCode.getScope(identifier); scope !== null; scope = scope.upper) {
    const reference = scope.references.find((entry) => entry.identifier === identifier);

    if (reference !== undefined) {
      return reference.resolved?.defs.find(({ type }) => type === 'ImportBinding') ?? null;
    }
  }

  return null;
}

/** `importOf` for a single identifier. `aliases` holds the `import a = b.c` definitions followed so far. */
function importOfIdentifier(sourceCode, identifier, aliases) {
  const definition = importDefinitionOf(sourceCode, identifier);

  if (definition === null || aliases.includes(definition)) {
    return null;
  }

  const { node, parent } = definition;

  if (parent.type === 'ImportDeclaration') {
    return { source: parent.source.value, member: node.imported?.name };
  }

  return node.moduleReference.type === 'TSExternalModuleReference'
    ? { source: node.moduleReference.expression.value, member: undefined }
    : importOf(sourceCode, node.moduleReference, [...aliases, definition]);
}

/** The module a name comes from and the last name read from it: `z.infer` is `infer` from `zod`. */
function importOf(sourceCode, name, aliases = []) {
  if (name.type === 'TSImportType') {
    return { source: name.source.value, member: (name.qualifier?.right ?? name.qualifier)?.name };
  }

  if (name.type === 'TSQualifiedName') {
    const left = importOf(sourceCode, name.left, aliases);

    return left === null ? null : { source: left.source, member: name.right.name };
  }

  return importOfIdentifier(sourceCode, name, aliases);
}

/** Keeps a schema's type next to the schema. */
export const noImportedSchemaInferenceRule = {
  createOnce(context) {
    const check = (node, helperName) => {
      const argument = node.typeArguments?.params[0];

      if (argument?.type !== 'TSTypeQuery') {
        return;
      }

      const helper = importOf(context.sourceCode, helperName);

      if (!ZOD_SOURCES.has(helper?.source) || !INFER.has(helper.member)) {
        return;
      }

      const schema = importOf(context.sourceCode, argument.exprName);

      if (schema === null || !PROJECT_SOURCE.test(schema.source)) {
        return;
      }

      context.report({
        data: {
          helper: helper.member,
          schema: context.sourceCode.getText(argument.exprName),
          source: schema.source,
        },
        messageId: 'importedSchema',
        node,
      });
    };

    return {
      TSImportType(node) {
        check(node, node);
      },
      TSTypeReference(node) {
        check(node, node.typeName);
      },
    };
  },
  meta: {
    docs: {
      description:
        "Disallow deriving a type with `z.infer` from a schema imported from the project's own modules.",
    },
    messages: {
      // A barrel can rename a schema, so this names the module and leaves the type's name to the reader.
      importedSchema:
        'This derives a type from `{{schema}}`, which another module owns, so each importer names that type its own way. Export a named `z.{{helper}}` type for it from `{{source}}`, and import it.',
    },
    type: 'suggestion',
  },
};
