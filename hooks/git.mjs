// Copyright (c) 2026 Jag Reehal
// Licensed under the Apache 2.0 license found in the LICENSE file or at:
//     https://opensource.org/licenses/Apache-2.0

import { spawnSync } from 'node:child_process';

/** Run git in a directory. Paths come back unquoted. */
export const git = (cwd, ...args) =>
  spawnSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: Infinity,
  });

const defaultBranches = ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master'];

/** The commit where HEAD left the first of these branches that exists, or undefined. */
export function findMergeBase(root, branches = defaultBranches) {
  const branch = branches.find(
    (name) => git(root, 'rev-parse', '--verify', '--quiet', `${name}^{commit}`).status === 0,
  );

  if (branch === undefined) {
    return undefined;
  }

  return git(root, 'merge-base', branch, 'HEAD').stdout.trim() || undefined;
}
