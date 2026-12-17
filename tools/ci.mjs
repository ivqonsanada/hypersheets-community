#!/usr/bin/env node
// The CI entry.
//
//   node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>]
//     Pull request check. Lists the paths changed since the merge base and
//     refuses the PR when it touches more than one theme folder, or anything
//     outside themes/, examples/ and the docs. Repository files (tools/,
//     schemas/, .github/, tests/ and the root config) may be changed only by
//     the code owner: a loud notice says so. Validates each changed theme from
//     the head commit (never from the working tree) and prints slug and hash.
//
//   node tools/ci.mjs --release --base <before> --head <after> --out <dir>
//     After a push to main. Validates every theme the push changed and writes
//     <out>/<slug>/theme.json, <out>/<slug>/theme.json.canonical-sha256 and
//     <out>/release.json. Writes nothing when any theme fails.
//
// Exit codes: 0 passed, 1 refused or invalid, 2 usage or git error.

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { changedPaths, readBlob, resolveBase, resolveCommit, treeEntry } from './lib/git.mjs';
import { validateThemeBytes } from './lib/theme.mjs';
import { contentHash } from './lib/canonical.mjs';

const THEME_FILE = /^themes\/([^/]+)\/theme\.json$/;
const THEME_FOLDER = /^themes\/([^/]+)\//;
const DOCS = new Set(['README.md', 'CONTRIBUTING.md', 'SECURITY.md']);
const OWNER_FILES = new Set(['package.json', 'LICENSE', '.gitignore', '.gitattributes', 'themes/LICENSE.md', 'themes/.gitkeep']);
const OWNER_DIRS = ['tools/', 'schemas/', '.github/', 'tests/'];

/** Sort one changed path into a bucket. */
export function classify(path) {
  if (OWNER_FILES.has(path) || OWNER_DIRS.some((d) => path.startsWith(d))) {
    return { kind: 'owner' };
  }
  const file = THEME_FILE.exec(path);
  if (file) {
    return { kind: 'theme', folder: file[1] };
  }
  const folder = THEME_FOLDER.exec(path);
  if (folder) {
    return { kind: 'theme-extra', folder: folder[1] };
  }
  if (DOCS.has(path) || path.startsWith('examples/')) {
    return { kind: 'community' };
  }
  return { kind: 'outside' };
}

// Paths are printed quoted, so a name holding a newline cannot start a line of
// its own in the CI log (where a line starting with :: is a workflow command).
const q = (s) => JSON.stringify(s);
const inActions = process.env.GITHUB_ACTIONS === 'true';
const annotate = (level, title, message) => {
  if (inActions) {
    console.log(`::${level} title=${title}::${message.replace(/[\r\n%]/g, ' ')}`);
  }
};

/**
 * Check one theme folder at a commit.
 * @returns {{ folder: string, status: 'ok' | 'removed' | 'invalid', slug?: string, hash?: string, bytes?: Buffer, errors?: object[] }}
 */
function checkTheme(folder, head, cwd) {
  const path = `themes/${folder}/theme.json`;
  const entry = treeEntry(head, path, cwd);
  if (!entry) {
    return { folder, status: 'removed' };
  }
  if (entry.type !== 'blob' || entry.mode !== '100644') {
    return { folder, status: 'invalid', errors: [{ code: 'NOT_A_FILE', path: '', message: `${path} must be a plain file (mode 100644), found mode ${entry.mode}` }] };
  }
  const bytes = readBlob(entry.sha, cwd);
  const { theme, errors } = validateThemeBytes(bytes, { folder });
  if (errors.length > 0) {
    return { folder, status: 'invalid', errors };
  }
  return { folder, status: 'ok', slug: theme.slug, hash: contentHash(theme), bytes };
}

export function run(argv, { cwd: defaultCwd = process.cwd(), log = console.log, err = console.error } = {}) {
  let args;
  try {
    ({ values: args } = parseArgs({
      args: argv,
      options: {
        base: { type: 'string' },
        head: { type: 'string', default: 'HEAD' },
        repo: { type: 'string' },
        release: { type: 'boolean', default: false },
        out: { type: 'string' },
      },
      strict: true,
    }));
  } catch (e) {
    err(`usage: node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>] [--release --out <dir>]\n${e.message}`);
    return 2;
  }
  if (!args.base || (args.release && !args.out)) {
    err('usage: node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>] [--release --out <dir>]');
    return 2;
  }
  const cwd = args.repo ? resolve(args.repo) : defaultCwd;

  let base;
  let head;
  let paths;
  try {
    base = resolveBase(args.base, cwd);
    head = resolveCommit(args.head, cwd);
    paths = changedPaths(base, head, { cwd, mergeBase: !args.release });
  } catch (e) {
    err(`git error: ${e.stderr?.toString().trim() || e.message}`);
    return 2;
  }

  log(`Changed paths (${paths.length}) between ${base.emptyTree ? 'the empty tree' : base.sha.slice(0, 12)} and ${head.slice(0, 12)}:`);
  for (const p of paths) {
    log(`  ${q(p)}`);
  }

  const buckets = { theme: new Set(), owner: [], outside: [], extra: [] };
  for (const p of paths) {
    const c = classify(p);
    if (c.kind === 'theme') {
      buckets.theme.add(c.folder);
    } else if (c.kind === 'theme-extra') {
      buckets.theme.add(c.folder);
      buckets.extra.push(p);
    } else if (c.kind === 'owner') {
      buckets.owner.push(p);
    } else if (c.kind === 'outside') {
      buckets.outside.push(p);
    }
  }

  let failed = false;
  const refuse = (message) => {
    failed = true;
    err(`REFUSED: ${message}`);
    annotate('error', 'Refused', message);
  };

  if (!args.release) {
    if (buckets.theme.size > 1) {
      refuse(`this PR touches ${buckets.theme.size} theme folders (${[...buckets.theme].map(q).join(', ')}); a PR may change one theme folder only`);
    }
    for (const p of buckets.outside) {
      refuse(`${q(p)} is outside themes/, examples/ and the docs files`);
    }
    if (buckets.owner.length > 0) {
      const bar = '!'.repeat(72);
      log(`\n${bar}\n!!! OWNER REVIEW NEEDED\n!!! This PR changes repository files that only the code owner may change:`);
      for (const p of buckets.owner) {
        log(`!!!   ${q(p)}`);
      }
      log(`!!! check.yml validates themes with the base branch's tools, so these changes do not judge themselves.\n${bar}\n`);
      annotate('warning', 'Owner review needed', `changes repository files: ${buckets.owner.join(', ')}`);
    }
  }
  for (const p of buckets.extra) {
    refuse(`${q(p)}: a theme folder holds only theme.json (no images or other files in schema 1)`);
  }

  const results = [...buckets.theme].sort().map((folder) => checkTheme(folder, head, cwd));
  for (const r of results) {
    if (r.status === 'ok') {
      log(`ok       ${r.slug} ${r.hash}`);
    } else if (r.status === 'removed') {
      log(`removed  ${q(r.folder)} (removing a folder does not unpublish it; the owner revokes it in Hyper Sheets)`);
    } else {
      failed = true;
      err(`invalid  themes/${q(r.folder)}/theme.json`);
      for (const e of r.errors) {
        err(`  ${e.code}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
      }
      annotate('error', `Invalid theme ${r.folder}`, r.errors.map((e) => e.code).join(', '));
    }
  }
  if (results.length === 0) {
    log('No theme changed.');
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = results.map((r) => `| \`${r.folder}\` | ${r.status} | ${r.hash ? `\`${r.hash}\`` : (r.errors ?? []).map((e) => e.code).join(', ')} |`);
    const summary = [
      `### Themes at ${head.slice(0, 12)}`,
      '',
      rows.length ? '| Folder | Status | Content hash or errors |\n| --- | --- | --- |\n' + rows.join('\n') : 'No theme changed.',
      buckets.owner.length && !args.release ? '\n**Owner review needed:** this change touches repository files.' : '',
      '',
    ].join('\n');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }

  if (failed) {
    return 1;
  }

  if (args.release) {
    const ok = results.filter((r) => r.status === 'ok');
    if (ok.length > 0) {
      const out = resolve(args.out);
      for (const r of ok) {
        mkdirSync(join(out, r.slug), { recursive: true });
        writeFileSync(join(out, r.slug, 'theme.json'), r.bytes);
        writeFileSync(join(out, r.slug, 'theme.json.canonical-sha256'), `${r.hash}\n`);
      }
      const manifest = { commit: head, themes: ok.map((r) => ({ slug: r.slug, hash: r.hash, path: `themes/${r.slug}/theme.json` })) };
      writeFileSync(join(out, 'release.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      log(`Wrote ${ok.length} theme(s) to ${out}`);
    }
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
