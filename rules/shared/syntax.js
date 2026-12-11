// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { relative, sep } from 'node:path';
import { resolveVariable } from '../../anti-slop/shared/scope.js';

const nonProduction =
  /(?:^|\/)(?:__\w+__|tests?|specs?|e2e|cypress|playwright|mocks?|fixtures?|testing|test-?(?:utils?|helpers?)|\.?storybook|stories|seeds?|examples?|demos?|playground|sandbox|msw)\/|\.(?:test|spec|e2e|cy|stories|story|mock|fixture|seed|config|setup)\.[cm]?[jt]sx?$|(?:^|\/)(?:setup-?tests?|test-?(?:setup|utils?|helpers?)|seeds?)\.[cm]?[jt]sx?$/i;

/** Whether a file ships, rather than supporting tests, demos or tools. */
export const isProductionFile = ({ cwd, filename }) =>
  !nonProduction.test(relative(cwd, filename).split(sep).join('/'));

const wrappers = new Set([
  'ChainExpression',
  'ParenthesizedExpression',
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
]);

/** An expression without its parentheses and type assertions. */
export const unwrap = (node) => (wrappers.has(node?.type) ? unwrap(node.expression) : node);

const functions = new Set(['ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression']);

const isFunction = ({ type }) => functions.has(type);

export function findFunction(node) {
  const { parent } = node;

  return !parent || isFunction(parent) ? parent : findFunction(parent);
}

/** What a function is called: its own name, or that of the variable or member that holds it. */
export function nameOf(fn) {
  const { id, key } = fn.parent ?? {};

  return fn.id?.name ?? id?.name ?? key?.name ?? 'This function';
}

/** The nodes inside a node that run with it, so not those in nested functions. */
export function findInside(sourceCode, node, type) {
  const children = (sourceCode.visitorKeys[node.type] ?? [])
    .flatMap((key) => node[key])
    .filter((child) => Boolean(child) && !isFunction(child));

  return children.flatMap((child) => [
    ...(child.type === type ? [child] : []),
    ...findInside(sourceCode, child, type),
  ]);
}

/** The initial value of a `const`, or undefined. */
export function findConstValue(sourceCode, identifier) {
  const [definition] = resolveVariable(sourceCode, identifier)?.defs ?? [];
  const { id, init, parent } = definition?.node ?? {};

  return parent?.kind === 'const' && id?.type === 'Identifier' ? (init ?? undefined) : undefined;
}

const testApis = new Set([
  'afterAll',
  'afterEach',
  'beforeAll',
  'beforeEach',
  'bench',
  'describe',
  'it',
  'suite',
  'test',
]);

/** The identifier a call chain such as `test.each(rows)` or `it.concurrent` starts from. */
export function rootName(callee) {
  const node = unwrap(callee);

  if (node?.type === 'CallExpression') {
    return rootName(node.callee);
  }

  return node?.type === 'MemberExpression' ? rootName(node.object) : node?.name;
}

/** Whether a call is to a test runner API: `test`, `it.each(…)`, `beforeEach` and so on. */
export const isTestCall = (node) =>
  node.type === 'CallExpression' && testApis.has(rootName(node.callee));

/** Whether a node runs inside a callback passed to a test runner API. */
export function isInTest(node) {
  const fn = findFunction(node);

  if (!fn) {
    return false;
  }

  return (fn.parent.type === 'CallExpression' && isTestCall(fn.parent)) || isInTest(fn);
}

const fakeTimerMethods = new Set(['installFakeTimers', 'useFakeTimers']);

const nameOfNode = (node) => (node?.type === 'MemberExpression' ? node.property.name : node?.name);

/**
 * Whether a call turns on fake timers, which make sleeps and clock reads deterministic:
 * `vi.useFakeTimers()`, `jest.useFakeTimers()`, `sinon.useFakeTimers()`, `FakeTimers.install()`
 * or Playwright's `page.clock.install()`.
 */
export function isFakeTimerCall({ callee }) {
  const node = unwrap(callee);

  if (fakeTimerMethods.has(nameOfNode(node))) {
    return true;
  }

  return (
    node.type === 'MemberExpression' &&
    node.property.name === 'install' &&
    ['FakeTimers', 'clock'].includes(nameOfNode(unwrap(node.object)))
  );
}

const arithmetic = { '*': (a, b) => a * b, '+': (a, b) => a + b };

const numbers = {
  BinaryExpression(sourceCode, { left, operator, right }) {
    const apply = arithmetic[operator];
    const [a, b] = [numberOf(sourceCode, left), numberOf(sourceCode, right)];

    return apply && a !== undefined && b !== undefined ? apply(a, b) : undefined;
  },
  Identifier(sourceCode, node) {
    const value = findConstValue(sourceCode, node);

    return value ? numberOf(sourceCode, value) : undefined;
  },
  Literal: (sourceCode, { value }) => (Number.isFinite(value) ? value : undefined),
};

/** The number a literal, a sum or product of literals, or a `const` of one comes to, or undefined. */
export function numberOf(sourceCode, node) {
  const expression = unwrap(node);

  return numbers[expression?.type]?.(sourceCode, expression);
}

export const isUndefined = (node) => node.type === 'Identifier' && node.name === 'undefined';

const constants = {
  ArrayExpression: ({ elements }) => elements.every((element) => isConstant(element)),
  Identifier: (node) => isUndefined(node),
  Literal: () => true,
  ObjectExpression: ({ properties }) =>
    properties.every(({ computed, value }) => computed === false && isConstant(value)),
  TemplateLiteral: ({ expressions }) => expressions.length === 0,
  UnaryExpression: ({ argument }) => isConstant(argument),
};

/** Whether an expression is written out in full, so it can't depend on anything. */
export function isConstant(node) {
  const expression = unwrap(node);

  return constants[expression?.type]?.(expression) ?? false;
}
