import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentHash } from '../tools/lib/canonical.mjs';

const tool = (name) => fileURLToPath(new URL(`../tools/${name}`, import.meta.url));
const fixture = (p) => fileURLToPath(new URL(`./fixtures/${p}`, import.meta.url));
const run = (name, args) => spawnSync(process.execPath, [tool(name), ...args], { encoding: 'utf8' });
const hashOf = (p) => contentHash(JSON.parse(readFileSync(p, 'utf8')));

test('validate picks the check by file name and prints slug and hash', () => {
  const theme = fixture('themes/bawaan/theme.json');
  const pack = fixture('packs/valid/order-steps/pack.json');
  const res = run('validate.mjs', [theme, pack]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, new RegExp(`ok +bawaan ${hashOf(theme)}`));
  assert.match(res.stdout, new RegExp(`ok +order-steps ${hashOf(pack)}`));
});

test('validate prints each pack error with its code and fails', () => {
  const res = run('validate.mjs', [fixture('packs/invalid/text-invite/pack.json')]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /TEXT_INVITE items\[1\]\.spec\.bins\[1\]\.hint\.en/);
});

test('validate checks the slug against the folder, and refuses other file names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hs-validate-'));
  try {
    mkdirSync(join(dir, 'lain'));
    writeFileSync(join(dir, 'lain/pack.json'), readFileSync(fixture('packs/valid/sort-bins/pack.json')));
    writeFileSync(join(dir, 'paket.json'), '{}');
    const res = run('validate.mjs', [join(dir, 'lain/pack.json'), join(dir, 'paket.json')]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /SLUG_FOLDER/);
    assert.match(res.stderr, /FILE_NAME/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('hash reads a pack over the theme limit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hs-hash-'));
  try {
    const text = readFileSync(fixture('packs/valid/match-pairs/pack.json'), 'utf8');
    writeFileSync(join(dir, 'pack.json'), text + ' '.repeat(20 * 1024));
    writeFileSync(join(dir, 'theme.json'), text + ' '.repeat(20 * 1024));
    const res = run('hash.mjs', [join(dir, 'pack.json'), join(dir, 'theme.json')]);
    assert.equal(res.status, 1);
    assert.match(res.stdout, new RegExp(`^${contentHash(JSON.parse(text))}  `));
    assert.match(res.stderr, /theme\.json: FILE_TOO_LARGE/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
