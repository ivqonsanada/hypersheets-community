import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.yml'));

test('the workflows exist', () => {
  assert.deepEqual(files.sort(), ['check.yml', 'claude-review.yml', 'release.yml']);
});

for (const file of files) {
  const text = readFileSync(new URL(file, dir), 'utf8');
  const code = text.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');

  test(`${file}: every action is pinned by a full commit SHA with its version noted`, () => {
    const uses = [...code.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/gm)];
    assert.ok(uses.length > 0);
    for (const [, ref, rest] of uses) {
      assert.match(ref, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, ref);
      assert.match(rest, /#\s*v\d+\.\d+\.\d+/, `${ref} needs a version comment`);
    }
  });

  test(`${file}: read-only token by default, no pull_request_target`, () => {
    assert.match(code, /^permissions:\n\s+contents: read\s*$/m);
    assert.doesNotMatch(code, /pull_request_target/);
    assert.doesNotMatch(code, /write-all/);
  });

  // claude-review.yml needs both, in separate jobs: its own test is below.
  if (file !== 'claude-review.yml') {
    test(`${file}: no secrets and no write permission`, () => {
      assert.doesNotMatch(code, /secrets\./);
      assert.doesNotMatch(code, /:\s*write\b/);
    });
  }

  test(`${file}: every setup-node step turns the package manager cache off`, () => {
    const steps = code.split(/\n(?=\s*- (?:name|uses):)/).filter((step) => /uses:\s*actions\/setup-node@/.test(step));
    assert.ok(steps.length > 0);
    for (const step of steps) {
      assert.match(step, /^\s+package-manager-cache: false\s*$/m, step);
    }
  });

  test(`${file}: no event value is pasted straight into a shell line`, () => {
    for (const line of code.split('\n').filter((l) => /^\s*run:/.test(l))) {
      assert.doesNotMatch(line, /\$\{\{/, line);
    }
  });
}

test('check.yml passes the PR author to ci.mjs through the environment', () => {
  const text = readFileSync(new URL('check.yml', dir), 'utf8');
  assert.match(text, /PR_AUTHOR: \$\{\{ github\.event\.pull_request\.user\.login \}\}/);
  const step = text.slice(text.indexOf('PR_AUTHOR:'));
  assert.match(step.split('\n').find((l) => /^\s*run:/.test(l)), /tools\/ci\.mjs/);
});

test('check.yml no longer claims a PR cannot loosen its own checks, and says why', () => {
  const text = readFileSync(new URL('check.yml', dir), 'utf8');
  assert.doesNotMatch(text, /a PR cannot\s+(#\s*)?loosen the checks that run on itself/);
  assert.match(text, /GitHub runs the PR's own copy of this file/);
  assert.match(text, /OWNER-SETUP\.md/);
  assert.match(text, /^on:\n  pull_request:\n/m);
});

test('claude-review.yml: no job holds both the key and a token that can write', () => {
  const text = readFileSync(new URL('claude-review.yml', dir), 'utf8');
  const code = text.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  const at = code.indexOf('\n  comment:\n');
  const review = code.slice(code.indexOf('\n  review:\n'), at);
  const comment = code.slice(at);
  assert.deepEqual(code.match(/secrets\.\w+/g), ['secrets.ANTHROPIC_API_KEY']);
  assert.match(review, /secrets\.ANTHROPIC_API_KEY/);
  assert.match(review, /^    environment: claude-review$/m);
  assert.doesNotMatch(review, /:\s*write\b/);
  assert.deepEqual(comment.match(/[\w-]+:\s*write\b/g), ['pull-requests: write']);
});

test("claude-review.yml: starts from main after check, and never takes the pull request's files", () => {
  const text = readFileSync(new URL('claude-review.yml', dir), 'utf8');
  const code = text.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.match(code, /^  workflow_run:\n    workflows: \[check\]$/m);
  assert.doesNotMatch(code, /^  (push|pull_request|issue_comment):/m);
  assert.match(code, /github\.ref == 'refs\/heads\/main'/);
  // a checkout with no ref is main's own commit on workflow_run
  assert.doesNotMatch(code, /^\s+(ref|repository|allow-unsafe-pr-checkout):/m);
  assert.doesNotMatch(code, /git fetch|gh pr|download-artifact/);
});
