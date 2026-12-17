import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateThemeBytes } from '../tools/lib/theme.mjs';
import { KINDS, validatePackBytes } from '../tools/lib/pack.mjs';
import { contentHash } from '../tools/lib/canonical.mjs';

const root = new URL('../examples/', import.meta.url);
const packs = new URL('packs/', root);

for (const folder of readdirSync(root).filter((f) => f !== 'packs')) {
  test(`example ${folder} passes every rule`, () => {
    const { theme, errors } = validateThemeBytes(readFileSync(new URL(`${folder}/theme.json`, root)), { folder });
    assert.deepEqual(errors, []);
    assert.equal(theme.author.github, 'ivqonsanada');
  });
}

for (const folder of readdirSync(packs)) {
  test(`example pack ${folder} passes every rule and uses all four kinds`, () => {
    const { pack, errors } = validatePackBytes(readFileSync(new URL(`${folder}/pack.json`, packs)), { folder });
    assert.deepEqual(errors, []);
    assert.equal(pack.author.github, 'ivqonsanada');
    assert.ok(pack.items.length >= 4 && pack.items.length <= 6, String(pack.items.length));
    assert.deepEqual([...new Set(pack.items.map((i) => i.spec.kind))].sort(), [...KINDS].sort());
  });
}

// The API's PackManifest test and the app's client check can use this file and hash.
test('the sample pack git-dasar has its pinned content hash', () => {
  const { pack } = validatePackBytes(readFileSync(new URL('git-dasar/pack.json', packs)), { folder: 'git-dasar' });
  assert.equal(contentHash(pack), '37742f09c2e2917038b2832b2bc2207a069befb960f2176358ee213c83339867');
});
