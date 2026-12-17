import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRAST_RULES } from '../tools/lib/contrast.mjs';
import { TOKEN_KEYS } from '../tools/lib/theme.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const docs = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'themes/LICENSE.md', 'packs/LICENSE.md', '.github/PULL_REQUEST_TEMPLATE.md'];

test('the docs hold no em or en dashes, and the Indonesian follows the house words', () => {
  for (const file of docs) {
    const text = read(file);
    assert.doesNotMatch(text, /[\u2013\u2014]/, file);
    assert.doesNotMatch(text, /\b(gak|nggak|pengin)\b/i, file);
  }
});

test('CONTRIBUTING lists every token and every contrast floor', () => {
  const text = read('CONTRIBUTING.md');
  for (const key of TOKEN_KEYS) {
    assert.ok(text.includes(`\`${key}\``), key);
  }
  for (const rule of CONTRAST_RULES) {
    const floor = Number.isInteger(rule.floor) ? rule.floor.toFixed(1) : String(rule.floor);
    assert.ok(text.includes(`| ${floor} |`), String(rule.floor));
  }
});

test('the legal code link is the official one', () => {
  for (const file of ['themes/LICENSE.md', 'packs/LICENSE.md']) {
    assert.ok(read(file).includes('https://creativecommons.org/licenses/by/4.0/legalcode'), file);
  }
});
