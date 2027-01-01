import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRAST_RULES } from '../tools/lib/contrast.mjs';
import { TOKEN_KEYS } from '../tools/lib/theme.mjs';
import { KINDS, LANGUAGES, PACK_ERROR_CODES, TOPICS } from '../tools/lib/pack.mjs';
import { CHARTS, GROUPS, INSIGHT_ERROR_CODES, METRICS, WINDOWS } from '../tools/lib/insight.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const docs = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'OWNER-SETUP.md', 'themes/LICENSE.md', 'packs/LICENSE.md', 'insights/LICENSE.md', '.github/PULL_REQUEST_TEMPLATE.md'];

test('the docs hold no em or en dashes, and the Indonesian follows the house words', () => {
  for (const file of docs) {
    const text = read(file);
    assert.doesNotMatch(text, /[\u2013\u2014]/, file);
    // a word named in a code span is a mention (the pack rules list them), not a use
    assert.doesNotMatch(text.replace(/`[^`\n]+`/g, ''), /\b(gak|nggak|pengin)\b/i, file);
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

test('CONTRIBUTING lists every pack error code, kind, topic and language', () => {
  const text = read('CONTRIBUTING.md');
  for (const value of [...PACK_ERROR_CODES, ...KINDS, ...TOPICS, ...LANGUAGES]) {
    assert.ok(text.includes(`\`${value}\``), value);
  }
});

test('CONTRIBUTING lists every insight choice in both languages, and its error codes', () => {
  const text = read('CONTRIBUTING.md');
  for (const part of text.split('\n## English\n')) {
    for (const value of [...METRICS, ...GROUPS, ...WINDOWS, ...CHARTS]) {
      assert.ok(part.includes(`\`${value}\``), String(value));
    }
  }
  for (const code of INSIGHT_ERROR_CODES) {
    assert.ok(text.includes(`\`${code}\``), code);
  }
});

test('the README says what a pack is, in both languages, and that it gives no XP', () => {
  const text = read('README.md');
  assert.match(text, /### Paket latihan/);
  assert.match(text, /### Practice packs/);
  assert.match(text, /enggak memberi XP/);
  assert.match(text, /gives no XP/);
});

test('the tiny pack examples in CONTRIBUTING are valid specs', async () => {
  const { validatePack } = await import('../tools/lib/pack.mjs');
  const blocks = [...read('CONTRIBUTING.md').matchAll(/```json\n(\{ "kind"[\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(blocks.map((b) => b.kind), [...KINDS]);
  const pack = {
    schema: 1, slug: 'contoh', title: { id: 'Contoh', en: 'Sample' }, description: { id: 'Contoh.', en: 'Sample.' },
    author: { github: 'ivqonsanada' }, license: 'CC-BY-4.0', topic: 'git',
    items: blocks.map((spec, i) => ({ id: `soal-${i}`, brief: { id: 'Kerjakan.', en: 'Do it.' }, spec })),
  };
  assert.deepEqual(validatePack(pack, { folder: 'contoh' }), []);
});

test('OWNER-SETUP names every setting the security review asked for', () => {
  const text = read('OWNER-SETUP.md');
  assert.match(text, /^# Owner setup before going public$/m);
  for (const needle of [
    'repository ruleset', 'Require status checks to pass', '`check`', 'Require workflows to pass before merging',
    'Require review from Code Owners', 'Require approval for all outside collaborators',
    'Never switch `check.yml` to `pull_request_target`', 'touches anything under `.github/`',
  ]) {
    assert.ok(text.includes(needle), needle);
  }
});

test('CONTRIBUTING gives the security-review rules in both languages', () => {
  const text = read('CONTRIBUTING.md');
  const [id, en] = text.split('\n## English\n');
  for (const [part, needles] of [
    [id, ['### Daftar untuk dibaca pemilik', 'folder baru ditolak', 'milik orang lain', 'karakter kontrol', '`examples/`', 'NFKC', 'U+200D', '`COLOR_HUE`', '| 1.25 |']],
    [en, ['### A list for the owner to read', 'a new folder is refused', "someone else's theme or pack", 'control characters', '`examples/`', 'NFKC', 'U+200D', '`COLOR_HUE`', '| 1.25 |']],
  ]) {
    for (const needle of needles) {
      assert.ok(part.includes(needle), needle);
    }
  }
});
