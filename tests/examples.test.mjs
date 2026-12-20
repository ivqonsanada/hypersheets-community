import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateThemeBytes } from '../tools/lib/theme.mjs';
import { KINDS, validatePackBytes } from '../tools/lib/pack.mjs';
import { contentHash } from '../tools/lib/canonical.mjs';

const root = new URL('../examples/', import.meta.url);
const packs = new URL('packs/', root);

// Every sample and its pinned content hash. The API's ThemeManifest and
// PackManifest tests and the app's client checks can use these files and hashes.
const THEMES = {
  'teh-hijau': 'd81c8db302413c7672081e3a963bcbd9577ba0438af7894d50e2a8429166b914',
  pasir: 'bfeae74307e2cabb3247b79e437db35e81c5e6a847eef709c2f3ded8b728f7b6',
  'kontras-tinggi': '22259ac1f924092fdbebf9daf350943bd9e07e160fcd5bb9ac76963ff7bab80e',
  kabut: 'fdcbce4bd6e284a45417ac90d8f1058ec5aed9953af742887e11e6ed6e4d6fef',
};

// git-dasar shows all four kinds in one pack; each of the others is a
// single-kind reference with 3 to 5 items.
const PACKS = {
  'git-dasar': { topic: 'git', kinds: [...KINDS], hash: '37742f09c2e2917038b2832b2bc2207a069befb960f2176358ee213c83339867' },
  'kerangka-html': { topic: 'html', kinds: ['order-steps'], hash: '093e2c78c2437009594656094372a029d27ad350f803ecbef1154c07ece5a4b9' },
  'pilah-css': { topic: 'css', kinds: ['sort-bins'], hash: 'cfe0ced5437d293468086c3c9416e505b79ef7cc182aba3320ced8a11a4481a8' },
  'metode-array': { topic: 'javascript', kinds: ['match-pairs'], hash: '6d5bb26a26aba4ab256497ef4f7de45ba80b380f6ed7fb7a1cfc62b692f4638c' },
  'cari-salah-python': { topic: 'python', kinds: ['click-the-line'], hash: '21c6c42c7872bea920abf1e7a29cd1c9821bc5821d6a1c5c000a6ac24d423028' },
};

test('every sample theme and pack folder is pinned here', () => {
  assert.deepEqual(readdirSync(root).filter((f) => f !== 'packs' && f !== 'previews').sort(), Object.keys(THEMES).sort());
  assert.deepEqual(readdirSync(packs).sort(), Object.keys(PACKS).sort());
});

for (const [folder, hash] of Object.entries(THEMES)) {
  test(`example ${folder} passes every rule and has its pinned content hash`, () => {
    const { theme, errors } = validateThemeBytes(readFileSync(new URL(`${folder}/theme.json`, root)), { folder });
    assert.deepEqual(errors, []);
    assert.equal(theme.author.github, 'ivqonsanada');
    assert.equal(contentHash(theme), hash);
  });
}

for (const [folder, want] of Object.entries(PACKS)) {
  test(`example pack ${folder} passes every rule, uses ${want.kinds.length === 1 ? want.kinds[0] : 'all four kinds'} and has its pinned content hash`, () => {
    const { pack, errors } = validatePackBytes(readFileSync(new URL(`${folder}/pack.json`, packs)), { folder });
    assert.deepEqual(errors, []);
    assert.equal(pack.author.github, 'ivqonsanada');
    assert.equal(pack.topic, want.topic);
    const [min, max] = want.kinds.length === 1 ? [3, 5] : [4, 6];
    assert.ok(pack.items.length >= min && pack.items.length <= max, String(pack.items.length));
    assert.deepEqual([...new Set(pack.items.map((i) => i.spec.kind))].sort(), [...want.kinds].sort());
    assert.equal(contentHash(pack), want.hash);
  });
}

test('the html sample pack shows both order-steps layouts', () => {
  const { pack } = validatePackBytes(readFileSync(new URL('kerangka-html/pack.json', packs)), { folder: 'kerangka-html' });
  assert.deepEqual([...new Set(pack.items.map((i) => i.spec.layout))].sort(), ['inline', 'list']);
});
