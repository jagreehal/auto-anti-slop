// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { findConstValue, isFakeTimerCall, unwrap } from './shared/syntax.js';

const clocks = [
  ['Date', 'now'],
  ['performance', 'now'],
];

/** Whether an expression reads the wall clock, directly or through a `const`. */
function readsClock(sourceCode, node) {
  const expression = unwrap(node);

  if (expression?.type === 'Identifier') {
    const value = findConstValue(sourceCode, expression);

    return value ? readsClock(sourceCode, value) : false;
  }

  const callee = expression?.type === 'CallExpression' ? unwrap(expression.callee) : undefined;

  return (
    callee?.type === 'MemberExpression' &&
    clocks.some(
      ([object, method]) => callee.object.name === object && callee.property.name === method,
    )
  );
}

/** Whether an expression is a time taken: `Date.now() - start`, or a `const` holding one. */
function isElapsed(sourceCode, node) {
  const expression = unwrap(node);

  if (expression?.type === 'Identifier') {
    const value = findConstValue(sourceCode, expression);

    return value ? isElapsed(sourceCode, value) : false;
  }

  return (
    expression?.type === 'BinaryExpression' &&
    expression.operator === '-' &&
    readsClock(sourceCode, expression.left)
  );
}

const bounds = new Set([
  'toBeGreaterThan',
  'toBeGreaterThanOrEqual',
  'toBeLessThan',
  'toBeLessThanOrEqual',
]);

const comparisons = new Set(['<', '<=', '>', '>=']);

/** The subject of `expect(subject).toBeLessThan(…)`, or undefined. */
function boundedSubject(node) {
  const { callee } = node;

  if (callee.type !== 'MemberExpression' || !bounds.has(callee.property.name)) {
    return undefined;
  }

  const target = callee.object.type === 'MemberExpression' ? callee.object.object : callee.object;

  return target.type === 'CallExpression' && target.callee.name === 'expect'
    ? target.arguments[0]
    : undefined;
}

/** The comparison in `assert(a < b)` or `assert.ok(a < b)`, or undefined. */
function assertedComparison({ arguments: [first], callee }) {
  const isAssert =
    callee.name === 'assert' || (callee.object?.name === 'assert' && callee.property.name === 'ok');

  const condition = unwrap(first);

  return isAssert && condition?.type === 'BinaryExpression' && comparisons.has(condition.operator)
    ? condition
    : undefined;
}

/** Tests that assert how long the code took by the wall clock. */
export const noElapsedTimeBoundRule = {
  createOnce(context) {
    const elapsed = (node) => isElapsed(context.sourceCode, node);

    let fakeTimers = false;
    let bounds = [];

    return {
      before() {
        fakeTimers = false;
        bounds = [];
      },
      CallExpression(node) {
        fakeTimers ||= isFakeTimerCall(node);

        const subject = boundedSubject(node);
        const comparison = subject ? undefined : assertedComparison(node);

        if (
          (subject && elapsed(subject)) ||
          (comparison && (elapsed(comparison.left) || elapsed(comparison.right)))
        ) {
          bounds.push(node);
        }
      },
      // Fake timers can be turned on anywhere in the file, so report once it's all read.
      'Program:exit'() {
        for (const node of fakeTimers ? [] : bounds) {
          context.report({ messageId: 'elapsed', node });
        }
      },
    };
  },
  meta: {
    docs: { description: 'Disallow asserting how long code took by the wall clock.' },
    messages: {
      elapsed:
        'A wall-clock bound fails when the machine is busy, and passes when the code is wrong but fast. Use fake timers, or assert on what the code did.',
    },
    type: 'problem',
  },
};
