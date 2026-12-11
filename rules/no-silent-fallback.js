// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { findInside, isProductionFile, unwrap } from './shared/syntax.js';

const isEmpty = (node) =>
  node?.type === 'ArrayExpression' || node?.type === 'ObjectExpression'
    ? (node.elements ?? node.properties).length === 0
    : false;

/** A failed call that callers can't tell from one that found nothing. */
export const noSilentFallbackRule = {
  createOnce(context) {
    return {
      before: () => isProductionFile(context),
      CatchClause({ body, parent }) {
        const { sourceCode } = context;
        const [statement] = body.body;

        if (
          body.body.length === 1 &&
          statement.type === 'ReturnStatement' &&
          isEmpty(unwrap(statement.argument)) &&
          // A comment can say why nothing is the right answer.
          sourceCode.getCommentsInside(body).length === 0 &&
          findInside(sourceCode, parent.block, 'AwaitExpression').length > 0
        ) {
          const value = sourceCode.getText(statement.argument);
          context.report({ data: { value }, messageId: 'swallowed', node: statement });
        }
      },
    };
  },
  meta: {
    docs: { description: 'Disallow turning a failed call into an empty result.' },
    messages: {
      swallowed:
        'This turns any failure into `{{value}}`, so callers can\'t tell "nothing found" from "the call failed". Let the error through, or return a result that says it failed. If empty is right, say why in a comment.',
    },
    type: 'problem',
  },
};
