#!/usr/bin/env node
// DCO check: every commit in base..head carries a trailer
//   Signed-off-by: Name <email>
// whose name equals the commit's author name and whose email equals the
// author email (letter case aside). `git commit -s` writes it.
//
//   node tools/dco.mjs --base <ref> [--head <ref>] [--repo <dir>]
//
// Exit codes: 0 every commit signed, 1 a commit is not, 2 usage or git error.

import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gitText, resolveCommit } from './lib/git.mjs';

const SIGNOFF = /^Signed-off-by:[ \t]*(.+?)[ \t]*<([^<>\s]+)>[ \t]*$/gm;

/** @returns {Array<{ name: string, email: string }>} */
export function signOffs(message) {
  return [...message.matchAll(SIGNOFF)].map((m) => ({ name: m[1], email: m[2] }));
}

export function isSignedBy(message, name, email) {
  return signOffs(message).some((s) => s.name === name.trim() && s.email.toLowerCase() === email.trim().toLowerCase());
}

export function run(argv, { cwd: defaultCwd = process.cwd(), log = console.log, err = console.error } = {}) {
  let args;
  try {
    ({ values: args } = parseArgs({
      args: argv,
      options: { base: { type: 'string' }, head: { type: 'string', default: 'HEAD' }, repo: { type: 'string' } },
      strict: true,
    }));
  } catch (e) {
    err(`usage: node tools/dco.mjs --base <ref> [--head <ref>] [--repo <dir>]\n${e.message}`);
    return 2;
  }
  if (!args.base) {
    err('usage: node tools/dco.mjs --base <ref> [--head <ref>] [--repo <dir>]');
    return 2;
  }
  const cwd = args.repo ? resolve(args.repo) : defaultCwd;

  let commits;
  try {
    const head = resolveCommit(args.head, cwd);
    const range = /^0+$/.test(args.base) ? [head] : [`${resolveCommit(args.base, cwd)}..${head}`];
    commits = gitText(['rev-list', '--reverse', ...range], { cwd }).split('\n').filter(Boolean);
  } catch (e) {
    err(`git error: ${e.stderr?.toString().trim() || e.message}`);
    return 2;
  }

  let failed = 0;
  for (const sha of commits) {
    const [name, email, message] = gitText(['show', '-s', '--format=%an%x00%ae%x00%B', sha], { cwd }).split('\0');
    if (isSignedBy(message, name, email)) {
      log(`signed    ${sha.slice(0, 12)} ${JSON.stringify(name)} <${email}>`);
    } else {
      failed++;
      err(`UNSIGNED  ${sha.slice(0, 12)} needs "Signed-off-by: ${name} <${email}>" (commit with git commit -s)`);
    }
  }
  if (commits.length === 0) {
    log('No commits to check.');
  }
  if (failed > 0) {
    err(`${failed} of ${commits.length} commit(s) lack a matching Signed-off-by line. Fix with: git rebase --signoff <base>`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
