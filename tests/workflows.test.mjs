import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../.github/workflows/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.yml'));

test('the workflows exist', () => {
  assert.deepEqual(files.sort(), ['check.yml', 'release.yml']);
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

  test(`${file}: read-only token, no pull_request_target, no secrets`, () => {
    assert.match(code, /^permissions:\n\s+contents: read\s*$/m);
    assert.doesNotMatch(code, /pull_request_target/);
    assert.doesNotMatch(code, /secrets\./);
    assert.doesNotMatch(code, /write-all|:\s*write\b/);
  });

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
