#!/usr/bin/env node
// The two halves of .github/workflows/claude-review.yml.
//
//   node tools/claude-review.mjs review
//     Reads one pull request through the GitHub API, sends it to Claude as
//     text, and writes the answer to the step output `review` as one line of
//     JSON. Env: ANTHROPIC_API_KEY, GITHUB_TOKEN, GITHUB_REPOSITORY, and either
//     PR_NUMBER or HEAD_OWNER, HEAD_BRANCH and HEAD_SHA.
//
//   node tools/claude-review.mjs comment
//     Writes REVIEW (that JSON) as one comment on the pull request, or updates
//     the one it wrote before. Env: REVIEW, GITHUB_TOKEN, GITHUB_REPOSITORY.
//
// A pull request can hold text written to mislead the reviewer. What limits the
// harm: Claude gets no tools here, so it can only answer; the answer must fit a
// schema; it is printed in a code block, where GitHub makes no links, images or
// mentions; and the comment says in fixed words that it approves nothing.
//
// The Claude API is called with fetch, not the SDK, because this repository
// installs no packages (check.yml says why).
//
// Exit codes: 0 done or nothing to do, 1 the review or the comment failed.

import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, REVIEW_SCHEMA, SEVERITIES, systemPrompt } from './lib/claude-review-prompt.mjs';

export const MODEL = 'claude-opus-5-6';
const LIMITS = { files: 60, fileBytes: 200_000, totalBytes: 500_000, body: 4000, findings: 12, message: 700, where: 120 };
const MARKER = '<!-- claude-review -->';
const BOT = 'github-actions[bot]';

/** An error whose message is ours, so it may be shown in the comment. */
class ReviewError extends Error {}

/** Invisible and control characters (newline and tab aside) written as visible escapes. */
export const showHidden = (s) => String(s).replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\u2028\u2029]/gu, (c) => (c === '\n' || c === '\t' ? c : `\\u{${c.codePointAt(0).toString(16)}}`));

const cut = (s, max) => (s.length > max ? `${s.slice(0, max)} [...]` : s);

function githubClient({ env, fetch }) {
  const root = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}`;
  return async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(`${root}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        'x-github-api-version': '2022-11-28',
        'user-agent': 'claude-review',
      },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) {
      const error = new ReviewError(`GitHub answered ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return res.json();
  };
}

/** The open pull request to review, or null when its branch has moved on or it is closed. */
export async function findPull(github, env) {
  if (env.PR_NUMBER) {
    if (!/^[1-9]\d{0,9}$/.test(env.PR_NUMBER)) {
      throw new ReviewError('the pull request number is not a number');
    }
    const pull = await github(`/pulls/${env.PR_NUMBER}`);
    return pull.state === 'open' ? pull : null;
  }
  // For a fork, the event's own list of pull requests is empty, so look it up.
  const head = encodeURIComponent(`${env.HEAD_OWNER}:${env.HEAD_BRANCH}`);
  const pulls = await github(`/pulls?state=open&base=main&per_page=100&head=${head}`);
  return pulls.find((p) => p.head.sha === env.HEAD_SHA) ?? null;
}

/** The changed files as text, and a list of those that were not read, with the reason. */
export async function readFiles(github, number) {
  const listed = await github(`/pulls/${number}/files?per_page=100`);
  const files = [];
  const unread = [];
  let total = 0;
  for (const [i, f] of listed.entries()) {
    const entry = { path: f.filename, status: f.status };
    if (f.previous_filename) {
      entry.previous_path = f.previous_filename;
    }
    if (f.status === 'removed') {
      files.push(entry);
      continue;
    }
    if (i >= LIMITS.files) {
      unread.push({ path: f.filename, reason: 'too many files' });
      continue;
    }
    let bytes;
    try {
      const blob = await github(`/git/blobs/${f.sha}`);
      bytes = Buffer.from(blob.content, 'base64');
    } catch (e) {
      if (e.status !== 404 && e.status !== 403 && e.status !== 422) {
        throw e;
      }
      unread.push({ path: f.filename, reason: 'not a readable file' });
      continue;
    }
    if (bytes.length > LIMITS.fileBytes || total + bytes.length > LIMITS.totalBytes) {
      unread.push({ path: f.filename, reason: 'too large' });
      continue;
    }
    let content;
    try {
      content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      unread.push({ path: f.filename, reason: 'not text' });
      continue;
    }
    if (content.includes('\0')) {
      unread.push({ path: f.filename, reason: 'not text' });
      continue;
    }
    total += bytes.length;
    entry.content = showHidden(content);
    if (f.status !== 'added' && f.patch) {
      entry.patch = showHidden(cut(f.patch, LIMITS.fileBytes));
    }
    files.push(entry);
  }
  return { files, unread };
}

/** The English half of CONTRIBUTING.md on main. */
export function contributorRules(text) {
  const at = text.indexOf('\n## English\n');
  return at === -1 ? text : text.slice(at + 1);
}

export function buildRequest(pull, files, unread, rules) {
  const material = {
    title: showHidden(pull.title ?? ''),
    description: showHidden(cut(pull.body ?? '', LIMITS.body)),
    author: pull.user?.login,
    files,
    files_not_included: unread,
  };
  return {
    model: MODEL,
    max_tokens: 32000,
    stream: true,
    fallbacks: 'default',
    output_config: { effort: 'high', format: { type: 'json_schema', schema: REVIEW_SCHEMA } },
    system: systemPrompt(rules),
    messages: [{ role: 'user', content: JSON.stringify(material) }],
  };
}

/** The last text block and the stop reason of a streamed answer. */
export async function readStream(body) {
  let text = '';
  let stop = null;
  let ended = false;
  let buffer = '';
  const decoder = new TextDecoder();
  const line = (raw) => {
    if (!raw.startsWith('data:')) {
      return;
    }
    const event = JSON.parse(raw.slice(5));
    if (event.type === 'content_block_start' && event.content_block.type === 'text') {
      text = event.content_block.text ?? '';
    } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      text += event.delta.text;
    } else if (event.type === 'message_delta') {
      stop = event.delta.stop_reason ?? stop;
    } else if (event.type === 'message_stop') {
      ended = true;
    } else if (event.type === 'error') {
      const error = new ReviewError(`the Claude API stopped with ${event.error?.type}`);
      error.retry = true;
      throw error;
    }
  };
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    lines.forEach(line);
  }
  if (!ended) {
    const error = new ReviewError('the answer from the Claude API was cut off');
    error.retry = true;
    throw error;
  }
  return { text, stop };
}

async function askOnce(request, { env, fetch }) {
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify(request),
    });
  } catch {
    const error = new ReviewError('the Claude API could not be reached');
    error.retry = true;
    throw error;
  }
  if (!res.ok) {
    const answer = await res.json().catch(() => null);
    // The API's own message is for the job log only, never for the comment.
    console.error(`Claude API ${res.status}: ${JSON.stringify(answer?.error?.message ?? null)}`);
    const error = new ReviewError(`the Claude API answered ${res.status}`);
    error.retry = res.status === 429 || res.status >= 500;
    throw error;
  }
  const { text, stop } = await readStream(res.body);
  if (stop !== 'end_turn') {
    const error = new ReviewError(`Claude stopped early (${stop})`);
    error.retry = stop === 'schema_enforcement_failed';
    throw error;
  }
  return JSON.parse(text);
}

/** Ask, with two more tries for failures that can pass. */
export async function askClaude(request, { env, fetch, wait }) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await askOnce(request, { env, fetch });
    } catch (e) {
      if (!e.retry || attempt === 3) {
        throw e;
      }
      await wait(attempt * 15_000);
    }
  }
}

/** Claude's answer cut to size, with unknown values replaced. */
export function tidy(answer, paths) {
  const findings = answer.findings.map((f) => ({
    severity: SEVERITIES.includes(f.severity) ? f.severity : 'medium',
    category: CATEGORIES.includes(f.category) ? f.category : 'other',
    path: paths.includes(f.path) ? f.path : '',
    where: cut(String(f.where), LIMITS.where),
    message_id: cut(String(f.message_id), LIMITS.message),
    message_en: cut(String(f.message_en), LIMITS.message),
  }));
  findings.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  return {
    summary_id: cut(String(answer.summary_id), LIMITS.message),
    summary_en: cut(String(answer.summary_en), LIMITS.message),
    addresses_reviewer: answer.addresses_reviewer === true,
    findings: findings.slice(0, LIMITS.findings),
  };
}

function wrap(text, width = 88) {
  const lines = [];
  for (const paragraph of showHidden(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > width) {
        lines.push(line);
        line = '';
      }
      line = line ? `${line} ${word}` : word;
    }
    if (line) {
      lines.push(line);
    }
  }
  return lines.join('\n');
}

/** A code block that its own text cannot close. */
export function codeBlock(text) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

const SEVERITY_LABEL = { high: 'PENTING / HIGH', medium: 'SEDANG / MEDIUM', low: 'KECIL / LOW' };

/** The comment. Everything from the pull request or from Claude sits in a code block. */
export function renderComment(review) {
  const out = [
    MARKER,
    `### Catatan Claude / Claude's notes`,
    '',
    'Cuma bahan baca untuk pemilik repositori, bukan persetujuan. Bisa ada yang terlewat atau keliru. / Only reading notes for the repository owner, not an approval. It can miss things or be wrong.',
    '',
  ];
  if (review.status === 'failed') {
    out.push('**Pemeriksaan ini enggak selesai, jadi PR ini belum dibaca Claude. / This review did not finish, so Claude has not read this PR.**', '', codeBlock(wrap(review.reason)));
  } else {
    const { answer, unread, read } = review;
    if (answer.addresses_reviewer) {
      out.push('**Hati-hati: PR ini berisi teks yang mencoba mengarahkan pemeriksa otomatis. / Careful: this PR holds text that tries to steer an automated reviewer.**', '');
    }
    out.push(codeBlock(`${wrap(answer.summary_id)}\n\n${wrap(answer.summary_en)}`), '');
    if (answer.findings.length === 0) {
      out.push('Claude enggak menemukan masalah untuk dicatat. / Claude found no problem to note.');
    } else {
      const blocks = answer.findings.map((f, i) => [
        `${i + 1}. ${SEVERITY_LABEL[f.severity]} (${f.category})`,
        wrap([f.path, f.where].filter(Boolean).join('  ')),
        '',
        wrap(f.message_id),
        '',
        wrap(f.message_en),
      ].join('\n'));
      out.push(codeBlock(blocks.join('\n\n')));
    }
    if (unread.length > 0) {
      const shown = unread.slice(0, 20).map((u) => `${showHidden(cut(u.path, 200)).replace(/\s/g, ' ')} (${u.reason})`);
      if (unread.length > shown.length) {
        shown.push(`+ ${unread.length - shown.length}`);
      }
      out.push('', '**Enggak dibaca Claude / Not read by Claude:**', '', codeBlock(shown.join('\n')));
    }
    out.push('', `Berkas dibaca / Files read: ${read}`);
  }
  out.push('', `Commit: ${review.sha}`);
  return out.join('\n');
}

export async function runReview({ env, fetch, wait, log = console.log, rules }) {
  const github = githubClient({ env, fetch });
  const pull = await findPull(github, env);
  if (!pull) {
    log('No open pull request at this commit: it was closed or has newer commits. Nothing to review.');
    return 0;
  }
  const { number } = pull;
  const { sha } = pull.head;
  if (!env.ANTHROPIC_API_KEY) {
    log('::warning title=Claude review is off::ANTHROPIC_API_KEY is not set in the claude-review environment (OWNER-SETUP.md)');
    return 0;
  }
  const finish = (review) => {
    appendFileSync(env.GITHUB_OUTPUT, `review=${JSON.stringify({ number, sha, ...review })}\n`);
  };
  try {
    const { files, unread } = await readFiles(github, number);
    // The file list is always the newest one, so make sure it is still this commit's.
    const now = await github(`/pulls/${number}`);
    if (now.changed_files > 100) {
      unread.push({ path: `${now.changed_files - 100} more files`, reason: 'too many files' });
    }
    if (now.head.sha !== sha) {
      log('The pull request got newer commits while it was read. Their own run reviews them.');
      return 0;
    }
    log(`Reviewing pull request ${number} at ${sha}: ${files.length} file(s) read, ${unread.length} not read.`);
    const answer = await askClaude(buildRequest(pull, files, unread, rules), { env, fetch, wait });
    finish({ status: 'done', read: files.length, unread, answer: tidy(answer, files.map((f) => f.path)) });
    return 0;
  } catch (e) {
    const reason = e instanceof ReviewError ? e.message : 'unexpected error, see the job log';
    console.error(e instanceof ReviewError ? e.message : JSON.stringify(e.stack));
    finish({ status: 'failed', reason });
    return 1;
  }
}

export async function runComment({ env, fetch, log = console.log }) {
  const github = githubClient({ env, fetch });
  const review = JSON.parse(env.REVIEW);
  const body = renderComment(review);
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${body}\n`);
  }
  const pull = await github(`/pulls/${review.number}`);
  if (pull.head.sha !== review.sha) {
    log('The pull request has newer commits, so this older review is not posted.');
    return 0;
  }
  for (let page = 1; page <= 10; page += 1) {
    const comments = await github(`/issues/${review.number}/comments?per_page=100&page=${page}`);
    // Anyone can paste the marker, so the author has to match too.
    const mine = comments.find((c) => c.user?.login === BOT && c.body?.startsWith(MARKER));
    if (mine) {
      await github(`/issues/comments/${mine.id}`, { method: 'PATCH', body: { body } });
      log(`Updated the comment on pull request ${review.number}.`);
      return 0;
    }
    if (comments.length < 100) {
      break;
    }
  }
  await github(`/issues/${review.number}/comments`, { method: 'POST', body: { body } });
  log(`Commented on pull request ${review.number}.`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  const io = { env: process.env, fetch: globalThis.fetch, wait: (ms) => new Promise((done) => setTimeout(done, ms)) };
  if (command === 'review') {
    const rules = contributorRules(readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8'));
    process.exitCode = await runReview({ ...io, rules });
  } else if (command === 'comment') {
    process.exitCode = await runComment(io);
  } else {
    console.error('usage: node tools/claude-review.mjs review|comment');
    process.exitCode = 2;
  }
}
