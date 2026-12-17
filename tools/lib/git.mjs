// Small git helpers. Every call passes arguments as a list (no shell) and
// --literal-pathspecs, so a path name is never read as an option or a pattern.

import { execFileSync } from 'node:child_process';

export function git(args, { cwd, input } = {}) {
  return execFileSync('git', ['--literal-pathspecs', ...args], {
    cwd,
    input,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

export const gitText = (args, opts) => git(args, opts).toString('utf8');

/** A pushed-before value of all zeros means "no commit before": compare with the empty tree. */
export function resolveBase(ref, cwd) {
  if (/^0+$/.test(ref)) {
    return { sha: gitText(['hash-object', '-t', 'tree', '--stdin'], { cwd, input: '' }).trim(), emptyTree: true };
  }
  return { sha: resolveCommit(ref, cwd), emptyTree: false };
}

export function resolveCommit(ref, cwd) {
  if (ref.startsWith('-')) {
    throw new Error(`not a ref: ${JSON.stringify(ref)}`);
  }
  try {
    return gitText(['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], { cwd }).trim();
  } catch {
    throw new Error(`unknown commit: ${JSON.stringify(ref)}`);
  }
}

/** Paths changed between two commits, NUL-separated so any file name survives. Renames count as delete plus add. */
export function changedPaths(base, head, { cwd, mergeBase = true } = {}) {
  const range = mergeBase && !base.emptyTree ? [`${base.sha}...${head}`] : [base.sha, head];
  return gitText(['diff', '--name-only', '--no-renames', '-z', ...range], { cwd })
    .split('\0')
    .filter(Boolean);
}

/** The entry for one path at a commit: { mode, type, sha } or null when the path is absent. */
export function treeEntry(commit, path, cwd) {
  const out = gitText(['ls-tree', '-z', commit, '--', path], { cwd });
  const line = out.split('\0').find(Boolean);
  if (!line) {
    return null;
  }
  const [meta, name] = line.split('\t');
  if (name !== path) {
    return null;
  }
  const [mode, type, sha] = meta.split(' ');
  return { mode, type, sha };
}

export const readBlob = (sha, cwd) => git(['cat-file', 'blob', sha], { cwd });
