import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateTheme, validateThemeBytes, TOKEN_KEYS, MODES } from '../tools/lib/theme.mjs';
import { CONTRAST_RULES, contrastRatio, relativeLuminance, showRatio } from '../tools/lib/contrast.mjs';

const dir = (p) => fileURLToPath(new URL(`./fixtures/${p}`, import.meta.url));
const load = (p) => readFileSync(`${dir(p)}/theme.json`);
const check = (p, folder) => validateThemeBytes(load(p), { folder });

test('bawaan, the app defaults as a theme, passes in both modes', () => {
  const { theme, errors } = check('themes/bawaan', 'bawaan');
  assert.deepEqual(errors, []);
  for (const mode of MODES) {
    assert.deepEqual(Object.keys(theme[mode]).sort(), [...TOKEN_KEYS].sort());
  }
});

test('bawaan holds the exact default values of the contract', () => {
  const { theme } = check('themes/bawaan', 'bawaan');
  assert.equal(theme.light['push-face'], '#e44d26');
  assert.equal(theme.light.coin, '#b07207');
  assert.equal(theme.dark.raised, '#283446');
  assert.equal(theme.dark.live, '#e75569');
  assert.equal(theme.dark.f4, '#959dab');
});

test('the tightest default pairs sit just above their floors, compared unrounded', () => {
  const { theme } = check('themes/bawaan', 'bawaan');
  const white = contrastRatio('#ffffff', theme.light['push-face']);
  assert.ok(white > 3.85 && white < 3.9, `white on push-face is ${white}`);
  assert.ok(contrastRatio(theme.light.coin, theme.light.bg) > 3.5);
  assert.ok(contrastRatio(theme.dark.live, theme.dark.raised) > 3.5);
});

const invalid = {
  'extra-key': ['KEY_UNKNOWN'],
  'extra-token': ['KEY_UNKNOWN'],
  'missing-key': ['KEY_MISSING'],
  'missing-token': ['KEY_MISSING'],
  'uppercase-hex': ['COLOR_FORMAT'],
  'short-hex': ['COLOR_FORMAT'],
  'bad-slug': ['SLUG_FORMAT'],
  'slug-folder': ['SLUG_FOLDER'],
  'bad-login': ['AUTHOR_LOGIN'],
  'url-title': ['TEXT_URL'],
  'url-description': ['TEXT_URL'],
  'wrong-license': ['LICENSE'],
  'schema-version': ['SCHEMA_VERSION'],
  'text-char': ['TEXT_CHAR'],
  'text-bidi': ['TEXT_CHAR'],
  'text-length': ['TEXT_LENGTH'],
  'duplicate-key': ['JSON_DUPLICATE_KEY'],
  'contrast-text': ['CONTRAST', 'CONTRAST', 'CONTRAST', 'CONTRAST'],
  'contrast-mark': ['CONTRAST', 'CONTRAST', 'CONTRAST', 'CONTRAST'],
  'contrast-field-edge': ['CONTRAST', 'CONTRAST', 'CONTRAST'],
  'contrast-push-face': ['CONTRAST'],
  'contrast-blue-face': ['CONTRAST'],
};

test('every invalid fixture has a case here, and every case a fixture', () => {
  assert.deepEqual(readdirSync(dir('invalid')).sort(), Object.keys(invalid).sort());
});

for (const [name, codes] of Object.entries(invalid)) {
  test(`invalid fixture ${name} fails with exactly ${[...new Set(codes)].join(', ')}`, () => {
    const { errors } = check(`invalid/${name}`, name);
    assert.deepEqual(errors.map((e) => e.code), codes, JSON.stringify(errors, null, 2));
  });
}

test('each contrast row has a fixture that breaks only that row', () => {
  const rowOf = (e) => CONTRAST_RULES.findIndex((r) => r.fg.includes(e.fg) && r.on.includes(e.on) && r.floor === e.floor);
  const rows = new Set();
  for (const name of Object.keys(invalid).filter((n) => n.startsWith('contrast-'))) {
    const found = new Set(check(`invalid/${name}`, name).errors.map(rowOf));
    assert.equal(found.size, 1, name);
    assert.ok(!found.has(-1), name);
    rows.add([...found][0]);
  }
  assert.equal(rows.size, CONTRAST_RULES.length);
});

test('white on push-face just under 3.85 fails, though it shows as 3.84', () => {
  const { errors } = check('invalid/contrast-push-face', 'contrast-push-face');
  assert.equal(errors[0].floor, 3.85);
  assert.ok(errors[0].ratio < 3.85 && errors[0].ratio > 3.849, String(errors[0].ratio));
  assert.match(errors[0].message, /3\.84:1, needs 3\.85:1/);
});

test('the contrast floors are the ones in the contract', () => {
  assert.deepEqual(CONTRAST_RULES.map((r) => r.floor), [4.5, 3.5, 3.0, 3.85, 4.5]);
  assert.deepEqual(CONTRAST_RULES[0].fg, ['f1', 'f2', 'f3', 'f4', 'accent-text', 'blue']);
  assert.deepEqual(CONTRAST_RULES[2].on, ['ground', 'bg', 'surface']);
});

test('luminance and ratio follow WCAG 2', () => {
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#000000'), 21);
  // 0x0a / 255 = 0.0392... sits at the 0.03928 threshold's linear side
  assert.equal(relativeLuminance('#0a0a0a'), (10 / 255) / 12.92);
  assert.equal(showRatio(4.4999), '4.49');
});

test('the slug is checked against the folder only when a folder is given', () => {
  const bytes = load('invalid/slug-folder');
  assert.deepEqual(validateThemeBytes(bytes).errors, []);
  assert.deepEqual(validateThemeBytes(bytes, { folder: 'teh-hijau' }).errors, []);
});

test('wrong JSON types are refused with TYPE, and nothing throws', () => {
  const base = JSON.parse(load('themes/bawaan').toString('utf8'));
  for (const [key, value] of [['title', 'Bawaan'], ['author', ['x']], ['light', null], ['slug', 7], ['schema', '1'], ['license', 4]]) {
    const theme = { ...base, [key]: value };
    const codes = validateTheme(theme, { folder: 'bawaan' }).map((e) => e.code);
    assert.deepEqual(codes, ['TYPE'], `${key}: ${codes}`);
  }
  assert.deepEqual(validateTheme([]).map((e) => e.code), ['TYPE']);
  assert.deepEqual(validateTheme({ ...base, light: { ...base.light, f1: 1 } }, { folder: 'bawaan' }).map((e) => e.code), ['TYPE']);
});

test('the description is optional, but when present needs both languages', () => {
  const base = JSON.parse(load('themes/bawaan').toString('utf8'));
  assert.deepEqual(validateTheme(base, { folder: 'bawaan' }), []);
  const codes = validateTheme({ ...base, description: { id: 'Tema bawaan.' } }, { folder: 'bawaan' }).map((e) => e.code);
  assert.deepEqual(codes, ['KEY_MISSING']);
  const empty = validateTheme({ ...base, description: { id: '', en: 'x' } }, { folder: 'bawaan' }).map((e) => e.code);
  assert.deepEqual(empty, ['TEXT_LENGTH']);
});

test('text length counts characters, not UTF-16 units', () => {
  const base = JSON.parse(load('themes/bawaan').toString('utf8'));
  assert.deepEqual(validateTheme({ ...base, title: { id: '🍵'.repeat(40), en: 'Tea' } }, { folder: 'bawaan' }), []);
  assert.deepEqual(validateTheme({ ...base, title: { id: '🍵'.repeat(41), en: 'Tea' } }, { folder: 'bawaan' }).map((e) => e.code), ['TEXT_LENGTH']);
});

test('slug and login patterns hold at their edges', () => {
  const base = JSON.parse(load('themes/bawaan').toString('utf8'));
  const slugCodes = (slug) => validateTheme({ ...base, slug }).map((e) => e.code);
  assert.deepEqual(slugCodes('abc'), []);
  assert.deepEqual(slugCodes('a'.repeat(40)), []);
  for (const bad of ['ab', 'a'.repeat(41), 'a--b', '-ab', 'ab-', 'a_b', 'Abc', 'abc ']) {
    assert.deepEqual(slugCodes(bad), ['SLUG_FORMAT'], bad);
  }
  const loginCodes = (github) => validateTheme({ ...base, author: { github } }).map((e) => e.code);
  assert.deepEqual(loginCodes('a'), []);
  assert.deepEqual(loginCodes('A-b-1'), []);
  assert.deepEqual(loginCodes('a'.repeat(39)), []);
  for (const bad of ['', 'a'.repeat(40), 'a--b', 'a-', '-a', 'a_b', 'a.b']) {
    assert.deepEqual(loginCodes(bad), ['AUTHOR_LOGIN'], bad);
  }
});

test('the JSON Schema for editors matches the validator', () => {
  const schema = JSON.parse(readFileSync(new URL('../schemas/theme.schema.json', import.meta.url), 'utf8'));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.$defs.tokens.required, [...TOKEN_KEYS]);
  assert.deepEqual(Object.keys(schema.$defs.tokens.properties), [...TOKEN_KEYS]);
  assert.equal(schema.$defs.tokens.additionalProperties, false);
  assert.equal(schema.$defs.color.pattern, '^#[0-9a-f]{6}$');
  assert.equal(schema.properties.license.const, 'CC-BY-4.0');
  assert.equal(schema.properties.schema.const, 1);
  for (const key of ['title', 'description', 'author']) {
    assert.equal(schema.properties[key].additionalProperties, false, key);
  }
  assert.ok(!schema.required.includes('description'));
  assert.match(schema.description, /#ffffff on push-face 3\.85/);
  // every text pattern refuses what the validator refuses
  const textPattern = new RegExp(schema.properties.title.properties.id.pattern, 'u');
  for (const bad of ['a<b', 'a>b', 'a`b', 'a\\b', 'a\u0007', 'a\u202e', 'a\u2028']) {
    assert.ok(!textPattern.test(bad), JSON.stringify(bad));
  }
  assert.ok(textPattern.test('Teh Hijau 🍵'));
});
