// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { readFileSync } from 'node:fs';

/** Defaults Oxlint's schema can't list: the preset's own rule from a JS plugin. */
const pluginDefaults = { 'sonarjs/cognitive-complexity': 15 };

let definitions;

/** The default `max` in a rule's part of the schema, if it has one. */
function findDefault({ $ref, anyOf = [], items = [], properties }) {
  if ($ref !== undefined) {
    return findDefault(definitions[$ref.split('/').at(-1)]);
  }

  return (
    properties?.max?.default ??
    [...anyOf, ...[items].flat()]
      .map((part) => findDefault(part))
      .find((value) => value !== undefined)
  );
}

// The schema comes with Oxlint, so its defaults are the installed version's.
function defaultLimitOf(rule) {
  definitions ??= JSON.parse(
    readFileSync(
      new URL('configuration_schema.json', import.meta.resolve('oxlint/package.json')),
      'utf8',
    ),
  ).definitions;

  return pluginDefaults[rule] ?? findDefault(definitions.DummyRuleMap.properties[rule] ?? {});
}

/**
 * The most a rule such as `complexity` or `max-lines` allows: the limit it's given, or else its
 * default. Undefined if it has no limit, or its default isn't known.
 */
export function limitOf(rule, setting) {
  const [, options] = [setting].flat();
  const limit = options?.max ?? options;

  return Number.isFinite(limit) ? limit : defaultLimitOf(rule);
}
