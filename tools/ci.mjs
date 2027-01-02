#!/usr/bin/env node
// The CI entry.
//
//   node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>] [--author <login>]
//     Pull request check. Lists the paths changed since the merge base and
//     refuses the PR when it touches more than one folder across themes/, packs/
//     and insights/ together, or anything outside them and the repository
//     files. Repository files (tools/, schemas/, .github/ with the PR template,
//     tests/, examples/, every Markdown file at the root such as README,
//     CONTRIBUTING and SECURITY, the licence notices and the root config) may
//     be changed only by the code owner: a loud notice says so. Validates each changed theme, pack or insight from the head
//     commit (never from the working tree) and prints its kind, slug and hash.
//     Lists the owner-look matches (social hosts, @handles, words such as dm or
//     wa) for the owner to read; that list is advisory and never refuses.
//
//     Authorship. The PR author's GitHub login comes from --author, or from
//     the PR_AUTHOR environment variable (check.yml sets it from the event).
//     A new folder is refused unless its author.github is the PR author. A
//     folder that exists on the base branch may be changed or removed only by
//     its author.github there or by the owner (the users on the `*` line of
//     the base branch's .github/CODEOWNERS), and an author other than the
//     owner keeps author.github as their own login. Letter case is ignored.
//     In GitHub Actions a PR with no known author is refused; run locally,
//     authorship is skipped with a note.
//
//   node tools/ci.mjs --release --base <before> --head <after> --out <dir>
//     After a push to main. Validates every theme, pack and insight the push changed
//     and writes <out>/themes/<slug>/theme.json, <out>/packs/<slug>/pack.json,
//     <out>/insights/<slug>/insight.json, each beside its .canonical-sha256, and <out>/release.json. Writes
//     nothing when any of them fails.
//
// Exit codes: 0 passed, 1 refused or invalid, 2 usage or git error.

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { changedPaths, readBlob, resolveBase, resolveCommit, treeEntry } from './lib/git.mjs';
import { LOGIN_PATTERN, validateThemeBytes } from './lib/theme.mjs';
import { validatePackBytes } from './lib/pack.mjs';
import { validateInsightBytes } from './lib/insight.mjs';
import { contentHash } from './lib/canonical.mjs';
import { ownerLook } from './lib/owner-look.mjs';

/** The kinds of community folder: where they live, their one file, and its check. */
const KINDS = {
  theme: { dir: 'themes', file: 'theme.json', check: (bytes, folder) => { const r = validateThemeBytes(bytes, { folder }); return { value: r.theme, errors: r.errors }; } },
  pack: { dir: 'packs', file: 'pack.json', check: (bytes, folder) => { const r = validatePackBytes(bytes, { folder }); return { value: r.pack, errors: r.errors }; } },
  insight: { dir: 'insights', file: 'insight.json', check: (bytes, folder) => { const r = validateInsightBytes(bytes, { folder }); return { value: r.insight, errors: r.errors }; } },
};
const OWNER_FILES = new Set([
  'package.json', 'LICENSE', '.gitignore', '.gitattributes',
  'themes/LICENSE.md', 'themes/.gitkeep', 'packs/LICENSE.md', 'packs/.gitkeep', 'insights/LICENSE.md', 'insights/.gitkeep',
]);
const OWNER_DIRS = ['tools/', 'schemas/', '.github/', 'tests/', 'examples/'];
/** Doc files at the root (README.md, CONTRIBUTING.md, SECURITY.md and any other): owner-only, like schemas/. */
const ROOT_DOC = /^[^/]+\.md$/i;
const CODEOWNERS = '.github/CODEOWNERS';

/** Sort one changed path into a bucket. */
export function classify(path) {
  if (OWNER_FILES.has(path) || OWNER_DIRS.some((d) => path.startsWith(d)) || ROOT_DOC.test(path)) {
    return { kind: 'owner' };
  }
  for (const [kind, { dir, file }] of Object.entries(KINDS)) {
    const m = new RegExp(`^${dir}/([^/]+)/(.+)$`).exec(path);
    if (m) {
      return { kind: m[2] === file ? kind : `${kind}-extra`, folder: m[1] };
    }
  }
  return { kind: 'outside' };
}

const q = (s) => JSON.stringify(s);

/** C0 and C1 controls, DEL and the line and paragraph separators: refused in any changed path. */
export const PATH_CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

/** A workflow command's message: % \r \n escaped, so it stays one command on one line. */
export const escapeData = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
/** A workflow command's property value (title=): also : and , escaped, which end a property. */
export const escapeProperty = (s) => escapeData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

/**
 * Text from a file or a path as an inline code span in a Markdown table cell:
 * controls written as JSON escapes, | escaped for the table, and a backtick
 * fence longer than any run of backticks inside.
 */
export function mdCode(value) {
  const text = JSON.stringify(String(value)).slice(1, -1).replace(/\\"/g, '"').replace(/\|/g, '\\|');
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') || text.startsWith(' ') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

/**
 * Check one theme or pack folder at a commit.
 * @returns {{ kind: string, folder: string, path: string, status: 'ok' | 'removed' | 'invalid', slug?: string, hash?: string, bytes?: Buffer, errors?: object[] }}
 */
function checkFolder(kind, folder, head, cwd) {
  const { dir, file, check } = KINDS[kind];
  const path = `${dir}/${folder}/${file}`;
  const result = { kind, folder, path };
  const entry = treeEntry(head, path, cwd);
  if (!entry) {
    return { ...result, status: 'removed' };
  }
  if (entry.type !== 'blob' || entry.mode !== '100644') {
    return { ...result, status: 'invalid', errors: [{ code: 'NOT_A_FILE', path: '', message: `${path} must be a plain file (mode 100644), found mode ${entry.mode}` }] };
  }
  const bytes = readBlob(entry.sha, cwd);
  const { value, errors } = check(bytes, folder);
  if (errors.length > 0) {
    return { ...result, status: 'invalid', errors, value };
  }
  return { ...result, status: 'ok', slug: value.slug, hash: contentHash(value), bytes, value };
}

/**
 * The owner logins: the users (not teams) on the last `*` line of a CODEOWNERS
 * text, the line that covers every path. Lowercase.
 * @param {string} text
 * @returns {Set<string>}
 */
export function ownersFrom(text) {
  let owners = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/(^|\s)#.*$/, '').trim();
    const [pattern, ...names] = line.split(/\s+/);
    if (pattern === '*') {
      owners = new Set(names.filter((n) => /^@[^/]+$/.test(n)).map((n) => n.slice(1).toLowerCase()).filter((n) => LOGIN_PATTERN.test(n)));
    }
  }
  return owners;
}

/** author.github of a theme or pack file at a commit: a string, or null when absent, not a plain file or unreadable. */
function authorAt(kind, folder, commit, cwd) {
  const { dir, file, check } = KINDS[kind];
  const entry = treeEntry(commit, `${dir}/${folder}/${file}`, cwd);
  if (!entry) {
    return { exists: false, author: null };
  }
  if (entry.type !== 'blob' || entry.mode !== '100644') {
    return { exists: true, author: null };
  }
  const { value } = check(readBlob(entry.sha, cwd), folder);
  const author = value?.author?.github;
  return { exists: true, author: typeof author === 'string' && LOGIN_PATTERN.test(author) ? author : null };
}

const LOOK_ROWS = 100;

/** The owner-look table for the step summary, cut at LOOK_ROWS rows. */
function ownerLookSummary(looks) {
  const rows = looks.slice(0, LOOK_ROWS).map((l) => `| ${mdCode(l.where)} | ${mdCode(l.path)} | ${l.kind} | ${mdCode(l.found)} |`);
  return [
    '',
    `### Owner look (advisory, not refused)`,
    '',
    'Social hosts, @handles and the words dm, ig, wa, line, discord and telegram. A person may use them to move a learner to another app; most are harmless. Read each in context.',
    '',
    '| Folder | Where | Kind | Found |\n| --- | --- | --- | --- |',
    ...rows,
    looks.length > LOOK_ROWS ? `\n${looks.length - LOOK_ROWS} more in the job log.` : '',
  ].join('\n');
}

export function run(argv, { cwd: defaultCwd = process.cwd(), log = console.log, err = console.error, env = process.env } = {}) {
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
        author: { type: 'string' },
      },
      strict: true,
    }));
  } catch (e) {
    err(`usage: node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>] [--author <login>] [--release --out <dir>]\n${e.message}`);
    return 2;
  }
  if (!args.base || (args.release && !args.out)) {
    err('usage: node tools/ci.mjs --base <ref> [--head <ref>] [--repo <dir>] [--author <login>] [--release --out <dir>]');
    return 2;
  }
  const inActions = env.GITHUB_ACTIONS === 'true';
  const author = args.author ?? (env.PR_AUTHOR || undefined);
  if (author !== undefined && !LOGIN_PATTERN.test(author)) {
    err(`the PR author ${q(author)} is not a GitHub login`);
    return 2;
  }
  // Paths are printed quoted, so a name holding a newline cannot start a line of
  // its own in the CI log (where a line starting with :: is a workflow command),
  // and an annotation's title and message are escaped the way GitHub reads them.
  const annotate = (level, title, message) => {
    if (inActions) {
      log(`::${level} title=${escapeProperty(title)}::${escapeData(message)}`);
    }
  };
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

  const folders = new Map();
  const buckets = { owner: [], outside: [], extra: [] };
  for (const p of paths) {
    const c = classify(p);
    if (KINDS[c.kind] || KINDS[c.kind.replace(/-extra$/, '')]) {
      const kind = c.kind.replace(/-extra$/, '');
      folders.set(`${KINDS[kind].dir}/${c.folder}`, { kind, folder: c.folder });
      if (c.kind.endsWith('-extra')) {
        buckets.extra.push({ path: p, kind });
      }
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

  for (const p of paths.filter((x) => PATH_CONTROL.test(x))) {
    refuse(`${q(p)} holds a control or line separator character; no path may`);
  }

  if (!args.release) {
    if (folders.size > 1) {
      refuse(`this PR touches ${folders.size} folders across themes/, packs/ and insights/ (${[...folders.keys()].map(q).join(', ')}); a PR may change one folder only`);
    }
    for (const p of buckets.outside) {
      refuse(`${q(p)} is outside themes/, packs/ and insights/, and is not a repository file`);
    }
    if (buckets.owner.length > 0) {
      const bar = '!'.repeat(72);
      log(`\n${bar}\n!!! OWNER REVIEW NEEDED\n!!! This PR changes repository files that only the code owner may change:`);
      for (const p of buckets.owner) {
        log(`!!!   ${q(p)}`);
      }
      log("!!! check.yml runs ci.mjs and dco.mjs from the base branch, so a change to tools/ does not judge itself.");
      if (buckets.owner.some((p) => p.startsWith('.github/'))) {
        log("!!! This PR changes .github/. A pull_request run uses the PR's own workflow files, so this run");
        log('!!! may not be the check on main at all. Read the PR as untrusted (OWNER-SETUP.md).');
        annotate('warning', 'Untrusted workflow', 'this PR changes .github/, and a pull_request run uses the PR\'s own workflow files');
      }
      log(`${bar}\n`);
      annotate('warning', 'Owner review needed', `changes repository files: ${buckets.owner.map(q).join(', ')}`);
    }
  }
  if (!args.release && folders.size > 0) {
    if (author === undefined) {
      if (inActions) {
        refuse('the PR author is unknown (PR_AUTHOR is not set), so authorship cannot be checked');
      } else {
        log('authorship not checked: no --author given (CI passes the PR author)');
      }
    } else {
      const me = author.toLowerCase();
      let owners;
      try {
        const entry = base.emptyTree ? null : treeEntry(base.sha, CODEOWNERS, cwd);
        owners = entry && entry.type === 'blob' ? ownersFrom(readBlob(entry.sha, cwd).toString('utf8')) : new Set();
      } catch (e) {
        err(`git error: ${e.stderr?.toString().trim() || e.message}`);
        return 2;
      }
      const isOwner = owners.has(me);
      for (const key of [...folders.keys()].sort()) {
        const { kind, folder } = folders.get(key);
        const before = base.emptyTree ? { exists: false, author: null } : authorAt(kind, folder, base.sha, cwd);
        const after = authorAt(kind, folder, head, cwd);
        if (before.exists) {
          if (isOwner) {
            log(`author   ${q(key)} changed by the owner ${q(author)}`);
          } else if (before.author === null || before.author.toLowerCase() !== me) {
            refuse(`${q(key)} belongs to ${before.author === null ? 'nobody the check can read' : q(before.author)} on the base branch; only that author or the owner may change or remove it, and this PR is by ${q(author)}`);
          } else if (after.exists && after.author !== null && after.author.toLowerCase() !== me) {
            refuse(`${q(key)}: author.github must stay ${q(author)}, the PR author; only the owner may hand a folder to another login`);
          } else {
            log(`author   ${q(key)} changed by its author ${q(author)}`);
          }
        } else if (after.exists && after.author !== null) {
          if (after.author.toLowerCase() !== me) {
            refuse(`${q(key)} is a new folder, so its author.github (${q(after.author)}) must be the PR author (${q(author)})`);
          } else {
            log(`author   ${q(key)} new, by its author ${q(author)}`);
          }
        }
      }
    }
  }
  for (const { path, kind } of buckets.extra) {
    refuse(`${q(path)}: a ${kind} folder holds only ${KINDS[kind].file} (no images or other files in schema 1)`);
  }

  const results = [...folders.keys()].sort().map((key) => checkFolder(folders.get(key).kind, folders.get(key).folder, head, cwd));
  for (const r of results) {
    if (r.status === 'ok') {
      log(`ok       ${r.kind.padEnd(5)} ${r.slug} ${r.hash}`);
    } else if (r.status === 'removed') {
      log(`removed  ${r.kind.padEnd(5)} ${q(r.folder)} (removing a folder does not unpublish it; the owner revokes it in Hyper Sheets)`);
    } else {
      failed = true;
      err(`invalid  ${r.kind.padEnd(5)} ${q(r.path)}`);
      for (const e of r.errors) {
        err(`  ${e.code}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
      }
      annotate('error', `Invalid ${r.kind} ${r.folder}`, r.errors.map((e) => e.code).join(', '));
    }
  }
  if (results.length === 0) {
    log('No theme, pack or insight changed.');
  }

  // Advisory only: listed for the owner, never a reason to refuse.
  const looks = args.release ? [] : results.flatMap((r) => (r.value === undefined ? [] : ownerLook(r.value).map((l) => ({ ...l, where: `${KINDS[r.kind].dir}/${r.folder}` }))));
  if (looks.length > 0) {
    log(`\nOwner look (advisory, not refused): ${looks.length} match(es) to read in context`);
    for (const l of looks) {
      log(`  look     ${q(l.where)} ${l.path} ${l.kind} ${q(l.found)}`);
    }
  }

  if (env.GITHUB_STEP_SUMMARY) {
    const rows = results.map((r) => `| ${r.kind} | ${mdCode(r.folder)} | ${r.status} | ${r.hash ? mdCode(r.hash) : (r.errors ?? []).map((e) => mdCode(e.code)).join(', ')} |`);
    const summary = [
      `### Themes, packs and insights at ${head.slice(0, 12)}`,
      '',
      rows.length ? '| Kind | Folder | Status | Content hash or errors |\n| --- | --- | --- | --- |\n' + rows.join('\n') : 'No theme, pack or insight changed.',
      buckets.owner.length && !args.release ? '\n**Owner review needed:** this change touches repository files.' : '',
      looks.length ? ownerLookSummary(looks) : '',
      '',
    ].join('\n');
    appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
  }

  if (failed) {
    return 1;
  }

  if (args.release) {
    const ok = results.filter((r) => r.status === 'ok');
    if (ok.length > 0) {
      const out = resolve(args.out);
      for (const r of ok) {
        const { dir, file } = KINDS[r.kind];
        mkdirSync(join(out, dir, r.slug), { recursive: true });
        writeFileSync(join(out, dir, r.slug, file), r.bytes);
        writeFileSync(join(out, dir, r.slug, `${file}.canonical-sha256`), `${r.hash}\n`);
      }
      const list = (kind) => ok.filter((r) => r.kind === kind).map((r) => ({ slug: r.slug, hash: r.hash, path: r.path }));
      const manifest = { commit: head, themes: list('theme'), packs: list('pack'), insights: list('insight') };
      writeFileSync(join(out, 'release.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      log(`Wrote ${manifest.themes.length} theme(s), ${manifest.packs.length} pack(s) and ${manifest.insights.length} insight(s) to ${out}`);
    }
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
