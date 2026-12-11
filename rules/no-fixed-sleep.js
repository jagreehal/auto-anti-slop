// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { findFunction, isFakeTimerCall, isInTest, numberOf, unwrap } from './shared/syntax.js';

const sleeps = new Set(['delay', 'sleep', 'wait', 'waitForTimeout']);

const calleeName = (callee) => {
  const node = unwrap(callee);

  return node.type === 'MemberExpression' ? node.property.name : node.name;
};

/** Whether a function is the executor of `new Promise(…)`. */
const isPromiseExecutor = (fn) =>
  fn?.parent.type === 'NewExpression' &&
  fn.parent.callee.name === 'Promise' &&
  fn.parent.arguments[0] === fn;

/** The delay a call waits for, or undefined if it isn't a fixed sleep. */
function delayOf(sourceCode, node) {
  const name = calleeName(node.callee);
  const [first, second] = node.arguments;

  if (sleeps.has(name) && node.arguments.length === 1) {
    return numberOf(sourceCode, first);
  }

  if (name !== 'setTimeout') {
    return undefined;
  }

  // `await setTimeout(100)` from node:timers/promises, or `new Promise((r) => setTimeout(r, 100))`.
  return node.arguments.length === 1 || isPromiseExecutor(findFunction(node))
    ? numberOf(sourceCode, node.arguments.length === 1 ? first : second)
    : undefined;
}

/** Tests that wait a fixed time for something to happen. */
export const noFixedSleepRule = {
  createOnce(context) {
    let fakeTimers = false;
    let sleeps = [];

    return {
      before() {
        fakeTimers = false;
        sleeps = [];
      },
      CallExpression(node) {
        fakeTimers ||= isFakeTimerCall(node);

        // A zero delay yields to the event loop rather than waiting.
        if (delayOf(context.sourceCode, node) > 0 && isInTest(node)) {
          sleeps.push(node);
        }
      },
      // Fake timers can be turned on anywhere in the file, so report once it's all read.
      'Program:exit'() {
        for (const node of fakeTimers ? [] : sleeps) {
          context.report({ messageId: 'fixedSleep', node });
        }
      },
    };
  },
  meta: {
    docs: { description: 'Disallow tests that wait a fixed time for something to happen.' },
    messages: {
      fixedSleep:
        'A fixed sleep makes the test slow, and still fails when the machine is slower. Wait for the condition itself (expect.poll, vi.waitFor, an event or a promise), or use fake timers.',
    },
    type: 'problem',
  },
};
