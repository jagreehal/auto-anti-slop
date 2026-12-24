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

/** TypeScript's helpers that work a type out from a value's type. */
const DERIVING = new Set([
  'Awaited',
  'ConstructorParameters',
  'InstanceType',
  'NonNullable',
  'Omit',
  'Parameters',
  'Pick',
  'ReturnType',
]);

/** Relative paths, and the alias prefixes an npm package name can't start with. */
const PROJECT_SOURCE = /^(?:\.|#|@\/|~\/)/u;

/** Data, stylesheets and components, whose types importers derive. */
const UNTYPED_SOURCE = /\.(?:astro|css|json|less|scss|svelte|vue)$/u;

/**
 * What declares the name an identifier refers to: empty for a global. A type and a value can share
 * a name, so this reads the resolved reference.
 */
function definitionsOf(sourceCode, identifier) {
  for (let scope = sourceCode.getScope(identifier); scope !== null; scope = scope.upper) {
    const reference = scope.references.find((entry) => entry.identifier === identifier);

    if (reference !== undefined) {
      return reference.resolved?.defs ?? [];
    }
  }

  return [];
}

/** `importOf` for a single identifier. `aliases` holds the `import a = b.c` definitions followed so far. */
function importOfIdentifier(sourceCode, identifier, aliases) {
  const definition = definitionsOf(sourceCode, identifier).find(
    ({ type }) => type === 'ImportBinding',
  );

  if (definition === undefined || aliases.includes(definition)) {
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

  // `extends z.infer<…>` holds a member expression, where other types hold a qualified name.
  const owner = name.left ?? name.object;

  if (owner !== undefined) {
    const from = importOf(sourceCode, owner, aliases);

    return from === null
      ? null
      : { source: from.source, member: (name.right ?? name.property).name };
  }

  return importOfIdentifier(sourceCode, name, aliases);
}

/** Whether a type reference, such as `ReturnType<…>` or `z.infer<…>`, works a type out. */
function isDerivingReference(sourceCode, reference) {
  const name = reference.typeName ?? reference.expression ?? reference;

  if (name.type === 'Identifier' && DERIVING.has(name.name)) {
    return definitionsOf(sourceCode, name).length === 0;
  }

  const helper = importOf(sourceCode, name);

  return ZOD_SOURCES.has(helper?.source) && INFER.has(helper.member);
}

/** The project module a `typeof value` reads from, or null for any other value. */
function projectSourceOf(sourceCode, query) {
  const source = importOf(sourceCode, query.exprName)?.source;

  return PROJECT_SOURCE.test(source) && !UNTYPED_SOURCE.test(source) ? source : null;
}

/** `(typeof value)[keyof typeof value]` is one type, reported at its object if that is imported. */
function isIndexOfReported(sourceCode, { parent }) {
  return (
    parent.type === 'TSIndexedAccessType' &&
    parent.objectType.type === 'TSTypeQuery' &&
    projectSourceOf(sourceCode, parent.objectType) !== null
  );
}

/** The type worked out from `type` in one step, or null where the code only names it. */
function nextTypeOf(sourceCode, type) {
  const { parent } = type;

  switch (parent.type) {
    case 'TSIndexedAccessType':
      return parent.objectType === type ? parent : null;
    case 'TSTypeOperator':
      return parent.operator === 'keyof' && !isIndexOfReported(sourceCode, parent) ? parent : null;
    case 'TSTypeParameterInstantiation':
      return parent.params[0] === type && isDerivingReference(sourceCode, parent.parent)
        ? parent.parent
        : null;
    default:
      return null;
  }
}

/** The whole type worked out from `type`, such as `Awaited<ReturnType<typeof load>>`, or null. */
function derivedTypeOf(sourceCode, type) {
  const next = nextTypeOf(sourceCode, type);

  return next === null ? null : (derivedTypeOf(sourceCode, next) ?? next);
}

/** Keeps every type worked out from a value next to that value, so its importers only name it. */
export const noImportedTypeInferenceRule = {
  createOnce(context) {
    return {
      TSTypeQuery(node) {
        const source = projectSourceOf(context.sourceCode, node);

        if (source === null) {
          return;
        }

        const derived = derivedTypeOf(context.sourceCode, node);

        if (derived === null) {
          return;
        }

        context.report({
          data: { source, type: context.sourceCode.getText(derived) },
          messageId: 'importedType',
          node: derived,
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "Disallow working out a type from a value imported from the project's own modules, as in `ReturnType<typeof load>`.",
    },
    messages: {
      // A barrel can rename a value, so this names the module and leaves the type's name to the reader.
      importedType:
        'This works out `{{type}}` from another module, so each importer names that type its own way. Export a named type for it from `{{source}}`, and import it.',
    },
    type: 'suggestion',
  },
};
