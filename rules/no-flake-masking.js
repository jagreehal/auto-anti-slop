// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { isTestCall, numberOf } from './shared/syntax.js';

const retryKeys = new Set(['retries', 'retry']);

// A spread (`{ ...options }`) has no key.
const keyName = ({ computed, key, type }) =>
  type !== 'Property' || computed ? undefined : (key.name ?? key.value);

/** Whether a call asks the runner to retry, as in `jest.retryTimes(3)` or mocha's `this.retries(3)`. */
function isRetryCall({ callee }) {
  if (callee.type !== 'MemberExpression') {
    return false;
  }

  const { object, property } = callee;

  return (
    (object.name === 'jest' && property.name === 'retryTimes') ||
    (object.type === 'ThisExpression' && property.name === 'retries')
  );
}

/** Tests that pass by running again until a flaky result goes their way. */
export const noFlakeMaskingRule = {
  createOnce(context) {
    // Without an argument, mocha's `this.retries()` reads the count rather than setting it.
    const isRetry = (node) => node !== undefined && numberOf(context.sourceCode, node) !== 0;

    return {
      CallExpression(node) {
        if (isRetryCall(node)) {
          if (isRetry(node.arguments[0])) {
            context.report({ messageId: 'retry', node });
          }

          return;
        }

        if (!isTestCall(node)) {
          return;
        }

        // `test('…', { retry: 3 }, fn)` or Playwright's `test.describe.configure({ retries: 2 })`.
        const options = node.arguments.filter(({ type }) => type === 'ObjectExpression');

        for (const property of options.flatMap(({ properties }) => properties)) {
          if (retryKeys.has(keyName(property)) && isRetry(property.value)) {
            context.report({ messageId: 'retry', node: property });
          }
        }
      },
    };
  },
  meta: {
    docs: { description: 'Disallow retrying a test until it passes.' },
    messages: {
      retry:
        'Retrying hides a flaky test instead of fixing it. Find what the test races with and wait for it, or make the code deterministic.',
    },
    type: 'problem',
  },
};
