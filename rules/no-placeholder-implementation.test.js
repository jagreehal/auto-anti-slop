// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { noPlaceholderImplementationRule } from './no-placeholder-implementation.js';

RuleTester.describe = describe;

RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const error = (messageId) => [{ messageId }];

tester.run('anti-slop/no-placeholder-implementation', noPlaceholderImplementationRule, {
  valid: [
    'const noop = () => {};',
    'function isEnabled() { return true; }',
    'function onImport() { /* TODO: this breaks with nested mocks */ }',
    'function load() { /* TODO: add caching */ return read(); }',
    "function read(kind) { if (kind === 'x') { throw new Error('Not implemented'); } return 1; }",
    "function read() { throw new Error('Not found'); }",
    "abstract class Store { read() { throw new Error('Not implemented'); } }",
    "class Store { /** @abstract */ read() { throw new Error('Not implemented'); } }",
    "class BaseStore { read() { throw new Error('Not implemented'); } }",
    "class Store { read() { throw new Error('Not implemented'); } } class Disk extends Store {}",
    "class Store { read() { throw new Error('Not implemented: override in a subclass'); } }",
    '// Other methods are in store.ts\nexport const a = 1;',
    '// The rest of the file handles errors.\nexport const a = 1;',
    { code: 'function verify() { /* TODO: implement */ }', filename: 'test/mocks/verify.ts' },
  ],
  invalid: [
    { code: 'function verify() { // TODO: implement\nreturn true; }', errors: error('stub') },
    { code: 'const verify = () => { /* TODO */ };', errors: error('stub') },
    {
      code: 'async function send() { // In a real implementation this would send an email\n}',
      errors: error('stub'),
    },
    {
      code: 'class A { list() { /* Placeholder */ return [] as string[]; } }',
      errors: error('stub'),
    },
    {
      code: "function charge() { throw new Error('Not implemented'); }",
      errors: error('notImplemented'),
    },
    {
      code: "class Disk extends Store { read() { throw new Error('Method not implemented.'); } }",
      errors: error('notImplemented'),
    },
    {
      code: 'const read = () => { throw new NotImplementedError(); };',
      errors: error('notImplemented'),
    },
    { code: 'const a = 1;\n// ... rest of the code', errors: error('elided') },
    { code: 'const a = 1;\n/* ...existing methods unchanged... */', errors: error('elided') },
    { code: 'const a = 1;\n// rest of the file remains the same', errors: error('elided') },
    { code: 'function f() { a(); // your logic here\n}', errors: error('elided') },
  ],
});
