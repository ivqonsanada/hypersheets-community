import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateThemeBytes } from '../tools/lib/theme.mjs';
import { KINDS, validatePackBytes } from '../tools/lib/pack.mjs';
import { validateInsightBytes } from '../tools/lib/insight.mjs';
import { contentHash } from '../tools/lib/canonical.mjs';

const root = new URL('../examples/', import.meta.url);
const packs = new URL('packs/', root);
const insights = new URL('insights/', root);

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

const INSIGHTS = {
  'latihan-paling-sulit': 'd3cccd454dd5d627e4fd1edf3160dd99f8553ae581d8b615937958dc73b8f5bd',
  'murid-aktif-mingguan': '9c2527f9cc972d06864ab3bf5cc690bf2dfee2a4ca26c493962d4c81d6ee7051',
  'percobaan-per-topik': 'c6ea0dc8ff142a4f6e0c3ee92d5009f222208c9492f0dfbb53649799dd640f3f',
  'berhasil-per-latihan': '6a0c05d72df50335047eebdc3997c96f29cbd73fd2cf758678ab44fcf934fd8a',
  'ritme-latihan': '58db660832b03f1427a418ec35736fa77e87eb9d1d283e1f5404aed14f437bd3',
};

test('every sample theme, pack and insight folder is pinned here', () => {
  assert.deepEqual(readdirSync(root).filter((f) => f !== 'packs' && f !== 'insights' && f !== 'previews').sort(), Object.keys(THEMES).sort());
  assert.deepEqual(readdirSync(packs).sort(), Object.keys(PACKS).sort());
  assert.deepEqual(readdirSync(insights).sort(), Object.keys(INSIGHTS).sort());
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

for (const [folder, hash] of Object.entries(INSIGHTS)) {
  test(`example insight ${folder} passes every rule and has its pinned content hash`, () => {
    const bytes = readFileSync(new URL(`${folder}/insight.json`, insights));
    const { insight, errors } = validateInsightBytes(bytes, { folder });
    assert.deepEqual(errors, []);
    assert.equal(contentHash(insight), hash);
  });
}
