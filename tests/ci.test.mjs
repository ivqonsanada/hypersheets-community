import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run as ci, classify, escapeData, escapeProperty, mdCode, ownersFrom } from '../tools/ci.mjs';
import { run as dco, isSignedBy } from '../tools/dco.mjs';
import { contentHash } from '../tools/lib/canonical.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const bawaan = readFileSync(join(here, 'fixtures/themes/bawaan/theme.json'), 'utf8');
const themeAs = (slug) => JSON.stringify({ ...JSON.parse(bawaan), slug }, null, 2) + '\n';
const sortBins = readFileSync(join(here, 'fixtures/packs/valid/sort-bins/pack.json'), 'utf8');
const packAs = (slug) => JSON.stringify({ ...JSON.parse(sortBins), slug }, null, 2) + '\n';
const themeBy = (slug, github, extra = {}) => JSON.stringify({ ...JSON.parse(bawaan), slug, author: { github }, ...extra }, null, 2) + '\n';
const packBy = (slug, github) => JSON.stringify({ ...JSON.parse(sortBins), slug, author: { github } }, null, 2) + '\n';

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

// The environment is empty unless a test gives one, so these tests behave the
// same when `node --test` itself runs inside GitHub Actions.
function capture(fn, argv, cwd, env = {}) {
  const out = [];
  const err = [];
  const code = fn(argv, { cwd, log: (s) => out.push(s), err: (s) => err.push(s), env });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

test('paths are sorted into the right buckets', () => {
  assert.deepEqual(classify('themes/teh-hijau/theme.json'), { kind: 'theme', folder: 'teh-hijau' });
  assert.deepEqual(classify('themes/teh-hijau/header.png'), { kind: 'theme-extra', folder: 'teh-hijau' });
  assert.deepEqual(classify('packs/git-dasar/pack.json'), { kind: 'pack', folder: 'git-dasar' });
  assert.deepEqual(classify('packs/git-dasar/cover.png'), { kind: 'pack-extra', folder: 'git-dasar' });
  assert.deepEqual(classify('packs/git-dasar/sub/pack.json'), { kind: 'pack-extra', folder: 'git-dasar' });
  assert.deepEqual(classify('packs/git-dasar/theme.json'), { kind: 'pack-extra', folder: 'git-dasar' });
  assert.equal(classify('packs/LICENSE.md').kind, 'owner');
  assert.equal(classify('packs/.gitkeep').kind, 'owner');
  assert.equal(classify('schemas/pack.schema.json').kind, 'owner');
  assert.equal(classify('examples/packs/git-dasar/pack.json').kind, 'owner');
  assert.equal(classify('packs/README.md').kind, 'outside');
  assert.equal(classify('pack.json').kind, 'outside');
  assert.equal(classify('themes/LICENSE.md').kind, 'owner');
  assert.equal(classify('tools/ci.mjs').kind, 'owner');
  assert.equal(classify('.github/workflows/check.yml').kind, 'owner');
  assert.equal(classify('schemas/theme.schema.json').kind, 'owner');
  assert.equal(classify('examples/teh-hijau/theme.json').kind, 'owner');
  for (const doc of ['CONTRIBUTING.md', 'README.md', 'SECURITY.md', 'OWNER-SETUP.md', 'notes.MD', '.github/PULL_REQUEST_TEMPLATE.md']) {
    assert.equal(classify(doc).kind, 'owner', doc);
  }
  assert.equal(classify('docs/guide.md').kind, 'outside');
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
    assert.match(res.out, new RegExp(`ok +theme +bawaan ${contentHash(JSON.parse(bawaan))}`));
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
    assert.match(res.err, /REFUSED: this PR touches 2 folders across themes\/, packs\/ and insights\/ \("themes\/dua", "themes\/satu"\)/);
  } finally {
    r.done();
  }
});

test('a PR touching a path outside themes/, packs/ and the repository files is refused', () => {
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
    assert.match(res.out, /!!! +"examples\/x\/theme.json"/);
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
    assert.match(res.out, /removed +theme +"bawaan"/);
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
    const hash = readFileSync(join(out, 'themes/satu/theme.json.canonical-sha256'), 'utf8').trim();
    assert.equal(hash, contentHash(JSON.parse(themeAs('satu'))));
    assert.equal(readFileSync(join(out, 'themes/dua/theme.json'), 'utf8'), themeAs('dua'));
    const manifest = JSON.parse(readFileSync(join(out, 'release.json'), 'utf8'));
    assert.equal(manifest.commit, head);
    assert.deepEqual(manifest.themes.map((t) => t.slug), ['dua', 'satu']);
    assert.deepEqual(manifest.packs, []);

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

test('a PR with one valid pack passes and prints its kind, slug and hash', () => {
  const r = repo();
  try {
    r.write('packs/memilah/pack.json', packAs('memilah'));
    r.commit('add a pack');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, new RegExp(`ok +pack +memilah ${contentHash(JSON.parse(packAs('memilah')))}`));
  } finally {
    r.done();
  }
});

test('a PR changing a theme and a pack, or two packs, is refused: one folder across themes/ and packs/', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.write('packs/memilah/pack.json', packAs('memilah'));
    r.commit('a theme and a pack');
    let res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: this PR touches 2 folders across themes\/, packs\/ and insights\/ \("packs\/memilah", "themes\/bawaan"\)/);

    const mid = r.g(['rev-parse', 'HEAD']);
    r.write('packs/satu/pack.json', packAs('satu'));
    r.write('packs/dua/pack.json', packAs('dua'));
    r.commit('two packs');
    res = capture(ci, ['--base', mid], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /touches 2 folders/);
  } finally {
    r.done();
  }
});

test('a theme folder and a pack folder of the same name are still two folders', () => {
  const r = repo();
  try {
    r.write('themes/sama/theme.json', themeAs('sama'));
    r.write('packs/sama/pack.json', packAs('sama'));
    r.commit('same name');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /touches 2 folders/);
  } finally {
    r.done();
  }
});

test('an invalid pack fails with its error codes, read from the commit', () => {
  const r = repo();
  try {
    r.write('packs/lain/pack.json', packAs('memilah'));
    r.write('packs/README.md', '# not here\n');
    r.commit('slug differs from folder');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /invalid +pack +"packs\/lain\/pack.json"/);
    assert.match(res.err, /SLUG_FOLDER/);
    assert.match(res.err, /"packs\/README.md" is outside themes\/, packs\/ and insights\/, and is not a repository file/);
  } finally {
    r.done();
  }
});

test('a file other than pack.json in a pack folder, or a link in its place, is refused', () => {
  const r = repo();
  try {
    r.write('packs/memilah/pack.json', packAs('memilah'));
    r.write('packs/memilah/cover.png', 'x');
    r.commit('pack with a picture');
    let res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /a pack folder holds only pack.json/);

    const mid = r.g(['rev-parse', 'HEAD']);
    mkdirSync(join(r.dir, 'packs/tautan'), { recursive: true });
    symlinkSync('/etc/hosts', join(r.dir, 'packs/tautan/pack.json'));
    r.commit('a link');
    res = capture(ci, ['--base', mid], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /NOT_A_FILE/);
  } finally {
    r.done();
  }
});

test('the pack licence notice and the schemas are owner-only, with the loud notice', () => {
  const r = repo();
  try {
    r.write('packs/LICENSE.md', 'changed\n');
    r.write('schemas/pack.schema.json', '{}\n');
    r.commit('change the pack licence and schema');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /OWNER REVIEW NEEDED/);
    assert.match(res.out, /!!! +"packs\/LICENSE.md"/);
    assert.match(res.out, /!!! +"schemas\/pack.schema.json"/);
  } finally {
    r.done();
  }
});

test('removing a pack is reported, not validated', () => {
  const r = repo();
  try {
    r.write('packs/memilah/pack.json', packAs('memilah'));
    const added = r.commit('add');
    r.g(['rm', '-q', 'packs/memilah/pack.json']);
    r.commit('remove');
    const res = capture(ci, ['--base', added], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /removed +pack +"memilah"/);
  } finally {
    r.done();
  }
});

test('release mode writes packs with their hashes beside themes, and nothing when a pack fails', () => {
  const r = repo();
  const out = mkdtempSync(join(tmpdir(), 'hs-out-'));
  const out2 = mkdtempSync(join(tmpdir(), 'hs-out-'));
  try {
    r.write('themes/satu/theme.json', themeAs('satu'));
    r.write('packs/memilah/pack.json', packAs('memilah'));
    r.write('packs/sama/pack.json', packAs('sama'));
    const head = r.commit('a theme and two packs');
    const res = capture(ci, ['--release', '--base', r.base, '--head', head, '--out', out], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.equal(readFileSync(join(out, 'packs/memilah/pack.json'), 'utf8'), packAs('memilah'));
    assert.equal(readFileSync(join(out, 'packs/memilah/pack.json.canonical-sha256'), 'utf8'), `${contentHash(JSON.parse(packAs('memilah')))}\n`);
    const manifest = JSON.parse(readFileSync(join(out, 'release.json'), 'utf8'));
    assert.deepEqual(manifest.themes.map((t) => t.path), ['themes/satu/theme.json']);
    assert.deepEqual(manifest.packs, [
      { slug: 'memilah', hash: contentHash(JSON.parse(packAs('memilah'))), path: 'packs/memilah/pack.json' },
      { slug: 'sama', hash: contentHash(JSON.parse(packAs('sama'))), path: 'packs/sama/pack.json' },
    ]);
    assert.match(res.out, /Wrote 1 theme\(s\), 2 pack\(s\) and 0 insight\(s\)/);

    r.write('packs/rusak/pack.json', packAs('memilah'));
    const bad = r.commit('slug mismatch');
    const failed = capture(ci, ['--release', '--base', head, '--head', bad, '--out', out2], r.dir);
    assert.equal(failed.code, 1);
    assert.ok(!existsSync(join(out2, 'release.json')));
  } finally {
    r.done();
    rmSync(out, { recursive: true, force: true });
    rmSync(out2, { recursive: true, force: true });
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
    const out = execFileSync(process.execPath, [join(here, '../tools/ci.mjs'), '--base', r.base, '--author', 'ivqonsanada'], { cwd: r.dir }).toString();
    assert.match(out, /ok +theme +bawaan [0-9a-f]{64}/);
  } finally {
    r.done();
  }
});

test('owner-look matches are listed in the log and the step summary, and never refuse', () => {
  const r = repo();
  const summary = join(mkdtempSync(join(tmpdir(), 'hs-sum-')), 'summary.md');
  try {
    const theme = JSON.parse(bawaan);
    theme.description = { id: 'Tema tenang. Info di ig @tehku.', en: 'A calm theme, see tiktok.com/tehku.' };
    r.write('themes/bawaan/theme.json', JSON.stringify(theme, null, 2));
    r.commit('a theme with handles');
    const res = capture(ci, ['--base', r.base], r.dir, { GITHUB_STEP_SUMMARY: summary });
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /Owner look \(advisory, not refused\): 3 match/);
    assert.match(res.out, /look +"themes\/bawaan" description\.id handle "@tehku"/);
    assert.match(res.out, /look +"themes\/bawaan" description\.en host "tiktok\.com"/);
    const text = readFileSync(summary, 'utf8');
    assert.match(text, /### Owner look \(advisory, not refused\)/);
    assert.match(text, /\| `themes\/bawaan` \| `description\.id` \| word \| `ig` \|/);
    assert.match(text, /\| theme \| `bawaan` \| ok \|/);
  } finally {
    r.done();
    rmSync(dirname(summary), { recursive: true, force: true });
  }
});

test('a theme with no owner-look match prints no owner-look list', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.commit('add bawaan');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.doesNotMatch(res.out, /Owner look/);
  } finally {
    r.done();
  }
});

// ── authorship (security review M3) ──

/** A repo whose main holds CODEOWNERS with the owner, ana's theme and ana's pack. */
function repoWithFolders() {
  const r = repo();
  r.write('.github/CODEOWNERS', '# owner\n* @ivqonsanada\n');
  r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'ana'));
  r.write('packs/paket-ana/pack.json', packBy('paket-ana', 'ana'));
  const main = r.commit("main with ana's folders");
  return { ...r, main };
}

test('ownersFrom reads the users on the last * line, not teams or comments', () => {
  assert.deepEqual([...ownersFrom('* @IvqonSanada\n')], ['ivqonsanada']);
  assert.deepEqual([...ownersFrom('# * @nobody\n*  @a @org/team @b # @c\n/docs/ @d\n')].sort(), ['a', 'b']);
  assert.deepEqual([...ownersFrom('* @old\n* @new\n')], ['new']);
  assert.deepEqual([...ownersFrom('/themes/ @x\n')], []);
  assert.deepEqual([...ownersFrom('')], []);
});

test('a new folder passes when author.github is the PR author, letter case aside', () => {
  const r = repo();
  try {
    r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'Ana-1'));
    r.commit('ana adds a theme');
    const res = capture(ci, ['--base', r.base, '--author', 'ana-1'], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /author +"themes\/teh-ana" new, by its author "ana-1"/);
  } finally {
    r.done();
  }
});

test('a new folder is refused when author.github is someone else, even the owner', () => {
  const r = repo();
  try {
    r.write('.github/CODEOWNERS', '* @ivqonsanada\n');
    const base = r.commit('codeowners');
    r.write('packs/paket-budi/pack.json', packBy('paket-budi', 'ivqonsanada'));
    r.commit("budi adds a pack in the owner's name");
    const res = capture(ci, ['--base', base, '--author', 'budi'], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: "packs\/paket-budi" is a new folder, so its author.github \("ivqonsanada"\) must be the PR author \("budi"\)/);
  } finally {
    r.done();
  }
});

test('an existing folder may be changed by its author on the base branch', () => {
  const r = repoWithFolders();
  try {
    r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'ana', { title: { id: 'Teh Ana', en: 'Ana Tea' } }));
    r.commit('ana renames her theme');
    const res = capture(ci, ['--base', r.main, '--author', 'ANA'], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /author +"themes\/teh-ana" changed by its author "ANA"/);
  } finally {
    r.done();
  }
});

test('an existing folder is refused for anyone but its author or the owner', () => {
  const r = repoWithFolders();
  try {
    r.write('packs/paket-ana/pack.json', packBy('paket-ana', 'budi'));
    r.commit("budi takes ana's pack");
    const res = capture(ci, ['--base', r.main, '--author', 'budi'], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: "packs\/paket-ana" belongs to "ana" on the base branch; only that author or the owner may change or remove it, and this PR is by "budi"/);
  } finally {
    r.done();
  }
});

test('the author may not hand the folder to another login; the owner may change anything', () => {
  const r = repoWithFolders();
  try {
    r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'budi'));
    r.commit('ana hands her theme to budi');
    let res = capture(ci, ['--base', r.main, '--author', 'ana'], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /author.github must stay "ana", the PR author; only the owner may hand a folder to another login/);
    res = capture(ci, ['--base', r.main, '--author', 'IvqonSanada'], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /author +"themes\/teh-ana" changed by the owner "IvqonSanada"/);
  } finally {
    r.done();
  }
});

test('removing an existing folder follows the same rule', () => {
  const r = repoWithFolders();
  try {
    r.g(['rm', '-q', 'themes/teh-ana/theme.json']);
    r.commit("remove ana's theme");
    assert.equal(capture(ci, ['--base', r.main, '--author', 'budi'], r.dir).code, 1);
    const res = capture(ci, ['--base', r.main, '--author', 'ana'], r.dir);
    assert.equal(res.code, 0, res.err);
  } finally {
    r.done();
  }
});

test("the owner comes from the base branch's CODEOWNERS, so a PR cannot name itself owner", () => {
  const r = repoWithFolders();
  try {
    r.write('.github/CODEOWNERS', '* @budi\n');
    r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'budi'));
    r.commit('budi names himself owner');
    const res = capture(ci, ['--base', r.main, '--author', 'budi'], r.dir);
    assert.equal(res.code, 1);
    assert.match(res.err, /belongs to "ana" on the base branch/);
  } finally {
    r.done();
  }
});

test('the PR author comes from PR_AUTHOR when --author is absent', () => {
  const r = repoWithFolders();
  try {
    r.write('themes/teh-ana/theme.json', themeBy('teh-ana', 'ana', { title: { id: 'Teh', en: 'Tea' } }));
    r.commit('ana edits');
    assert.equal(capture(ci, ['--base', r.main], r.dir, { PR_AUTHOR: 'ana' }).code, 0);
    assert.equal(capture(ci, ['--base', r.main], r.dir, { PR_AUTHOR: 'budi' }).code, 1);
  } finally {
    r.done();
  }
});

test('with no PR author: refused in GitHub Actions, a note when run locally; a bad login is a usage error', () => {
  const r = repo();
  try {
    r.write('themes/bawaan/theme.json', bawaan);
    r.commit('add bawaan');
    const local = capture(ci, ['--base', r.base], r.dir);
    assert.equal(local.code, 0, local.err);
    assert.match(local.out, /authorship not checked: no --author given/);
    const actions = capture(ci, ['--base', r.base], r.dir, { GITHUB_ACTIONS: 'true', PR_AUTHOR: '' });
    assert.equal(actions.code, 1);
    assert.match(actions.err, /REFUSED: the PR author is unknown/);
    assert.equal(capture(ci, ['--base', r.base, '--author', 'a b'], r.dir).code, 2);
    assert.equal(capture(ci, ['--base', r.base], r.dir, { PR_AUTHOR: '-x' }).code, 2);
  } finally {
    r.done();
  }
});

test('a PR that changes no theme or pack needs no PR author', () => {
  const r = repo();
  try {
    r.write('README.md', '# changed\n');
    r.commit('docs');
    assert.equal(capture(ci, ['--base', r.base], r.dir, { GITHUB_ACTIONS: 'true' }).code, 0);
  } finally {
    r.done();
  }
});

// ── workflow command and Markdown escaping, control characters in paths (security review L4) ──

test('annotation messages escape % CR LF, and titles also : and ,', () => {
  assert.equal(escapeData('50% done\r\nnext'), '50%25 done%0D%0Anext');
  assert.equal(escapeData('a:b,c'), 'a:b,c');
  assert.equal(escapeProperty('Invalid theme a:b,c%d\n'), 'Invalid theme a%3Ab%2Cc%25d%0A');
  // % first, so an escape is never escaped twice
  assert.equal(escapeData('%0A'), '%250A');
});

test('a code span in the summary escapes the table pipe, outgrows backticks and shows controls as escapes', () => {
  assert.equal(mdCode('bawaan'), '`bawaan`');
  assert.equal(mdCode('a|b'), '`a\\|b`');
  assert.equal(mdCode('x`y'), '``x`y``');
  assert.equal(mdCode('``x'), '``` ``x ```');
  assert.equal(mdCode('a\nb\u0007'), '`a\\nb\\u0007`');
});

test('in GitHub Actions, annotations from file and path values are escaped', () => {
  const r = repo();
  try {
    r.write('themes/a:b,c%d/theme.json', bawaan);
    r.commit('a strange folder name');
    const res = capture(ci, ['--base', r.base], r.dir, { GITHUB_ACTIONS: 'true', PR_AUTHOR: 'ivqonsanada' });
    assert.equal(res.code, 1);
    assert.match(res.out, /^::error title=Invalid theme a%3Ab%2Cc%25d::SLUG_FOLDER$/m);
  } finally {
    r.done();
  }
});

test('a changed path holding a control character is refused, and every log line stays one line', () => {
  const r = repo();
  try {
    r.write('examples/x\ny/note.md', 'x\n');
    r.write('examples/tab\there.md', 'x\n');
    r.commit('control characters in names');
    const res = capture(ci, ['--base', r.base], r.dir, { GITHUB_ACTIONS: 'true' });
    assert.equal(res.code, 1);
    assert.match(res.err, /REFUSED: "examples\/x\\ny\/note.md" holds a control or line separator character; no path may/);
    assert.match(res.err, /REFUSED: "examples\/tab\\there.md" holds a control/);
    for (const line of res.out.split('\n').filter((l) => l.startsWith('::'))) {
      assert.match(line, /^::(error|warning) title=[^:,\r\n]*::[^\r\n]*$/, line);
    }
    assert.match(res.out, /::error title=Refused::"examples\/x\\ny\/note.md" holds/);
  } finally {
    r.done();
  }
});

test('the step summary escapes Markdown in folder names', () => {
  const r = repo();
  const summary = join(mkdtempSync(join(tmpdir(), 'hs-sum-')), 'summary.md');
  try {
    r.write('themes/a|b`c/theme.json', bawaan);
    r.commit('a pipe and a backtick');
    capture(ci, ['--base', r.base, '--author', 'ivqonsanada'], r.dir, { GITHUB_STEP_SUMMARY: summary });
    const row = readFileSync(summary, 'utf8').split('\n').find((l) => l.startsWith('| theme |'));
    assert.equal(row, '| theme | ``a\\|b`c`` | invalid | `SLUG_FOLDER` |');
    // four cells: the escaped pipe does not open a fifth
    assert.equal(row.split(/(?<!\\)\|/).length - 2, 4);
  } finally {
    r.done();
    rmSync(dirname(summary), { recursive: true, force: true });
  }
});

test('examples, the docs and the PR template are owner-only, with the loud notice', () => {
  const r = repo();
  try {
    r.write('examples/teh-hijau/theme.json', '{}\n');
    r.write('README.md', '# changed\n');
    r.write('CONTRIBUTING.md', 'changed\n');
    r.write('SECURITY.md', 'changed\n');
    r.write('.github/PULL_REQUEST_TEMPLATE.md', 'changed\n');
    r.commit('change the docs');
    const res = capture(ci, ['--base', r.base], r.dir);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /OWNER REVIEW NEEDED/);
    for (const p of ['examples/teh-hijau/theme.json', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', '.github/PULL_REQUEST_TEMPLATE.md']) {
      assert.match(res.out, new RegExp(`!!! +"${p.replace(/[./]/g, '\\$&')}"`), p);
    }
  } finally {
    r.done();
  }
});

test('a PR that changes .github/ is flagged as untrusted; one that changes only tools/ is not', () => {
  const r = repo();
  try {
    r.write('tools/ci.mjs', '// changed\n');
    const mid = r.commit('tools only');
    let res = capture(ci, ['--base', r.base], r.dir, { GITHUB_ACTIONS: 'true' });
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /from the base branch, so a change to tools\/ does not judge itself/);
    assert.doesNotMatch(res.out, /untrusted/);
    r.write('.github/workflows/check.yml', 'name: check\n');
    r.commit('the workflow');
    res = capture(ci, ['--base', mid], r.dir, { GITHUB_ACTIONS: 'true' });
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /This PR changes \.github\/\. A pull_request run uses the PR's own workflow files/);
    assert.match(res.out, /Read the PR as untrusted \(OWNER-SETUP\.md\)/);
    assert.match(res.out, /^::warning title=Untrusted workflow::/m);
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
