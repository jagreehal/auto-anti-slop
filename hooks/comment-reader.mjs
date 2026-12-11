// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

// An Oxlint plugin that writes each file's comments to the file OXLINT_COMMENTS names, one JSON
// line per script. It doesn't report them, because the comments it looks for could silence it.

import { appendFileSync, readFileSync } from 'node:fs';

const read = {
  create: (context) => ({
    Program() {
      const { filename, sourceCode } = context;
      const { lines, text } = sourceCode;

      // In a Vue, Svelte or Astro file, the text and its line numbers are the script's.
      const file = readFileSync(filename, 'utf8');
      const offset = file.slice(0, Math.max(0, file.indexOf(text))).split('\n').length - 1;

      const comments = sourceCode.getAllComments().map(({ loc, value }) => ({
        code: lines.slice(loc.start.line - 1, loc.end.line + 1).join('\n'),
        filename,
        line: loc.start.line + offset,
        value,
      }));

      appendFileSync(process.env.OXLINT_COMMENTS, `${JSON.stringify(comments)}\n`);
    },
  }),
};

export default { meta: { name: 'comments' }, rules: { read } };
