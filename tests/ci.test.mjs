import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run as ci, classify } from '../tools/ci.mjs';
import { run as dco, isSignedBy } from '../tools/dco.mjs';
import { contentHash } from '../tools/lib/canonical.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const bawaan = readFileSync(join(here, 'fixtures/themes/bawaan/theme.json'), 'utf8');
const themeAs = (slug) => JSON.stringify({ ...JSON.parse(bawaan), slug }, null, 2) + '\n';

const ME = { name: 'Ana Pembuat', email: 'ana@example.com' };

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'hs-community-'));
  const g = (args, env = {}) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...args], {
      cwd: dir,
      env: { ...process.env, GIT_AUTHOR_NAME: ME.name, GIT_AUTHOR_EMAIL: ME.email, GIT_COMMITTER_NAME: ME.name, GIT_COMMITTER_EMAIL: ME.email, ...env },
    }).toString().trim();
  g(['init', '-q', '-b', 'main']);
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = (message, { signoff = true, env = {} } = {}) => {
    g(['add', '-A']);
    g(['commit', '-q', '--allow-empty', ...(signoff ? ['-s'] : []), '-m', message], env);
    return g(['rev-parse', 'HEAD']);
  };
  write('README.md', '# test\n');
  const base = commit('start');
  return { dir, g, write, commit, base, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function capture(fn, argv, cwd) {
  const out = [];
  const err = [];
  const code = fn(argv, { cwd, log: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

test('paths are sorted into the right buckets', () => {
  assert.deepEqual(classify('themes/teh-hijau/theme.json'), { kind: 'theme', folder: 'teh-hijau' });
  assert.deepEqual(classify('themes/teh-hijau/header.png'), { kind: 'theme-extra', folder: 'teh-hijau' });
  assert.equal(classify('themes/LICENSE.md').kind, 'owner');
  assert.equal(classify('tools/ci.mjs').kind, 'owner');
  assert.equal(classify('.github/workflows/check.yml').kind, 'owner');
  assert.equal(classify('schemas/theme.schema.json').kind, 'owner');
  assert.equal(classify('examples/teh-hijau/theme.json').kind, 'community');
  assert.equal(classify('CONTRIBUTING.md').kind, 'community');
  assert.equal(classify('mods/x/index.js').kind, 'outside');
  assert.equal(classify('theme.json').kind, 'outside');
});

test('a PR with one valid theme passes and prints its slug and hash', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.commit('add bawaan');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, new RegExp(`ok +bawaan ${contentHash(JSON.parse(bawaan))}`));
  } finally {
    r.done();
  }
});

test('a PR touching two theme folders is refused', () => {
  const r = repo();
  try {
    r.write('themes/satu/theme.json', themeAs('satu'));
    r.write('themes/dua/theme.json', themeAs('dua'));
    r.commit('two themes');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: this PR touches 2 theme folders/);
  } finally {
    r.done();
  }
});

test('a PR touching a path outside themes/, examples/ and the docs is refused', () => {
  const r = repo();
  try {
    r.write('mods/x/index.js', 'alert(1)\n');
    r.commit('a code mod');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: "mods\/x\/index.js" is outside/);
  } finally {
    r.done();
  }
});

test('a file other than theme.json in a theme folder is refused', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.write('themes/bawaan/header.svg', '<svg/>');
    r.commit('theme with an image');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /a theme folder holds only theme.json/);
  } finally {
    r.done();
  }
});

test('a change to repository files passes with a loud owner notice', () => {
  const r = repo();
  try {
    r.write('tools/ci.mjs', '// changed\n');
    r.write('examples/x/theme.json', '{}');
    r.commit('change the tools');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /OWNER REVIEW NEEDED/);
    assert.match(res.out, /"tools\/ci.mjs"/);
    assert.doesNotMatch(res.out, /"examples\/x\/theme.json"\n!!!/);
  } finally {
    r.done();
  }
});

test('an invalid theme fails with its error codes, and slug must equal the folder', () => {
  const r = repo();
  try {
    r.write('themes/lain/theme.json', bawaan);
    r.commit('slug differs from folder');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /SLUG_FOLDER/);
  } finally {
    r.done();
  }
});

test('the theme is read from the commit, not the working tree', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.commit('add bawaan');
    r.write('themes/bawaan/theme.json', 'not json');
    assert.equal(capture(ci, ['--base', r.base], r.dir).code, 0);
  } finally {
    r.done();
  }
});

test('a symbolic link in place of theme.json is refused', () => {
  const r = repo();
  try {
    mkdirSync(join(r.dir, 'themes/bawaan'), { recursive: true });
    symlinkSync('/etc/hosts', join(r.dir, 'themes/bawaan/theme.json'));
    r.commit('a link');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /NOT_A_FILE/);
  } finally {
    r.done();
  }
});

test('removing a theme is reported, not validated', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    const added = r.commit('add bawaan');
    r.g(['rm', '-q', 'themes/bawaan/theme.json']);
    r.commit('remove bawaan');
    const res = capture(ci, ['--base', added], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /removed +"bawaan"/);
  } finally {
    r.done();
  }
});

test('release mode writes each changed theme with its hash, and nothing when one fails', () => {
  const r = repo();
  const out = mkdtempSync(join(tmpdir(), 'hs-out-'));
  try {
    r.write('themes/satu/theme.json', themeAs('satu'));
    r.write('themes/dua/theme.json', themeAs('dua'));
    const head = r.commit('two themes');
    const res = capture(ci, ['--release', '--base', r.base, '--head', head, '--out', out], r.dir);
    assert.equal(res.code, 0, res.err);
    const hash = readFileSync(join(out, 'satu/theme.json.canonical-sha256'), 'utf8').trim();
    assert.equal(hash, contentHash(JSON.parse(themeAs('satu'))));
    assert.equal(readFileSync(join(out, 'dua/theme.json'), 'utf8'), themeAs('dua'));
    const manifest = JSON.parse(readFileSync(join(out, 'release.json'), 'utf8'));
    assert.equal(manifest.commit, head);
    assert.deepEqual(manifest.themes.map((t) => t.slug), ['dua', 'satu']);

    // a first push to main (before = all zeros) compares with the empty tree
    const first = capture(ci, ['--release', '--base', '0'.repeat(40), '--out', out], r.dir);
    assert.equal(first.code, 0, first.err);

    const out2 = mkdtempSync(join(tmpdir(), 'hs-out-'));
    r.write('themes/tiga/theme.json', bawaan);
    const bad = r.commit('slug mismatch');
    const failed = capture(ci, ['--release', '--base', head, '--head', bad, '--out', out2], r.dir);
    assert.equal(failed.code, 1);
    assert.ok(!existsSync(join(out2, 'release.json')));
    rmSync(out2, { recursive: true, force: true });
  } finally {
    r.done();
    rmSync(out, { recursive: true, force: true });
  }
});

test('ci refuses bad arguments and unknown refs with exit code 2', () => {
  const r = repo();
  try {
    assert.equal(capture(ci, [], r.dir).code, 2);
    assert.equal(capture(ci, ['--base', 'nope'], r.dir).code, 2);
    assert.equal(capture(ci, ['--base', '--upload-pack=x'], r.dir).code, 2);
    assert.equal(capture(ci, ['--release', '--base', r.base], r.dir).code, 2);
  } finally {
    r.done();
  }
});

test('the ci script runs from the command line', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.commit('add bawaan');
    const out = execFileSync(process.execPath, [join(here, '../tools/ci.mjs'), '--base', r.base], { cwd: r.dir }).toString();
    assert.match(out, /ok +bawaan [0-9a-f]{64}/);
  } finally {
    r.done();
  }
});

test('DCO passes when every commit is signed off by its author', () => {
  const r = repo();
  try {
    r.commit('one');
    r.commit('two');
    const res = capture(dco, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.equal((res.out.match(/^signed/gm) ?? []).length, 2);
  } finally {
    r.done();
  }
});

test('DCO fails on a commit with no sign-off, or one by someone else', () => {
  const r = repo();
  try {
    r.commit('signed');
    r.commit('not signed', { signoff: false });
    let res = capture(dco, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /UNSIGNED .* needs "Signed-off-by: Ana Pembuat <ana@example.com>"/);

    const mid = r.g(['rev-parse', 'HEAD']);
    r.commit('someone else signed\n\nSigned-off-by: Budi Lain <budi@example.com>', { signoff: false });
    res = capture(dco, ['--base', mid], r.dir);
    assert.equal(res.code, 1);
  } finally {
    r.done();
  }
});

test('DCO matching: name exact, email in any letter case, the line must be a whole trailer', () => {
  const msg = (line) => `subject\n\nbody\n\n${line}\n`;
  assert.ok(isSignedBy(msg('Signed-off-by: Ana Pembuat <ana@example.com>'), 'Ana Pembuat', 'ana@example.com'));
  assert.ok(isSignedBy(msg('Signed-off-by: Ana Pembuat <ANA@Example.com>'), 'Ana Pembuat', 'ana@example.com'));
  assert.ok(!isSignedBy(msg('Signed-off-by: ana pembuat <ana@example.com>'), 'Ana Pembuat', 'ana@example.com'));
  assert.ok(!isSignedBy(msg('Signed-off-by: Ana Pembuat <ana@example.org>'), 'Ana Pembuat', 'ana@example.com'));
  assert.ok(!isSignedBy(msg('Signed-off-by: Ana Pembuat'), 'Ana Pembuat', 'ana@example.com'));
  assert.ok(!isSignedBy(msg('  Not Signed-off-by: Ana Pembuat <ana@example.com>'), 'Ana Pembuat', 'ana@example.com'));
});
