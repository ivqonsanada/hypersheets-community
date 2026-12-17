import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateThemeBytes } from '../tools/lib/theme.mjs';

const root = new URL('../examples/', import.meta.url);

for (const folder of readdirSync(root)) {
  test(`example ${folder} passes every rule`, () => {
    const { theme, errors } = validateThemeBytes(readFileSync(new URL(`${folder}/theme.json`, root)), { folder });
    assert.deepEqual(errors, []);
    assert.equal(theme.author.github, 'ivqonsanada');
  });
}
