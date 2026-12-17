import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateTheme, validateThemeBytes, TOKEN_KEYS, MODES } from '../tools/lib/theme.mjs';
import { CONTRAST_RULES, HUE_RULES, contrastRatio, hue, hueInRange, relativeLuminance, showRatio } from '../tools/lib/contrast.mjs';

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
  // the 10.1 amendments (2026-12-18)
  'text-zero-width-host': ['TEXT_CHAR'],
  'text-soft-hyphen': ['TEXT_CHAR'],
  'text-tag-chars': ['TEXT_CHAR'],
  'text-email-zero-width': ['TEXT_CHAR'],
  'text-joiner-host': ['TEXT_INVITE'],
  'text-fullwidth-url': ['TEXT_URL'],
  'text-digits-spaces': ['TEXT_DIGITS'],
  'text-digits-plus': ['TEXT_DIGITS'],
  'text-email': ['TEXT_EMAIL'],
  'text-invite': ['TEXT_INVITE'],
  'text-word': ['TEXT_WORD'],
  'contrast-accent': ['CONTRAST', 'CONTRAST', 'CONTRAST', 'CONTRAST'],
  'contrast-coin-hi': ['CONTRAST', 'CONTRAST', 'CONTRAST', 'CONTRAST'],
  'contrast-line-strong': ['CONTRAST', 'CONTRAST', 'CONTRAST', 'CONTRAST'],
  'hue-swapped': ['COLOR_HUE', 'COLOR_HUE', 'COLOR_HUE', 'COLOR_HUE'],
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
  assert.deepEqual(CONTRAST_RULES.map((r) => r.floor), [4.5, 3.5, 3.0, 3.85, 4.5, 2.4, 1.8, 1.25]);
  assert.deepEqual(CONTRAST_RULES.slice(5).map((r) => r.fg), [['accent'], ['coin-hi'], ['line-strong']]);
  for (const rule of CONTRAST_RULES.slice(5)) {
    assert.deepEqual(rule.on, ['ground', 'bg', 'surface', 'raised']);
  }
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
  for (const bad of ['a<b', 'a>b', 'a`b', 'a\\b', 'a\u0007', 'a\u202e', 'a\u2028', 'a\u200b', 'a\u00ad', 'a\u{E0041}', 'a\ue000']) {
    assert.ok(!textPattern.test(bad), JSON.stringify(bad));
  }
  for (const fine of ['Teh Hijau 🍵', '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}', 'می\u200cخواهم', 'a\u0378']) {
    assert.ok(textPattern.test(fine), JSON.stringify(fine));
  }
  // and the 10.1 text rules, as far as a pattern can (no NFKC, no word list)
  for (const field of ['title', 'description']) {
    for (const lang of ['id', 'en']) {
      const not = new RegExp(schema.properties[field].properties[lang].not.pattern, 'u');
      for (const bad of ['https://x', 'www.x', 'ana@contoh.id', '0812 3456 7890', '+62-812-3456-7890', 't.me/x']) {
        assert.ok(not.test(bad), `${field}.${lang} ${bad}`);
      }
      for (const fine of ['Teh Hijau', 'logo@2x.png', '192.0.2.1']) {
        assert.ok(!not.test(fine), `${field}.${lang} ${fine}`);
      }
    }
  }
  assert.match(schema.description, /accent on ground bg surface raised 2\.4; coin-hi on ground bg surface raised 1\.8; line-strong on ground bg surface raised 1\.25/);
});

// ── the 10.1 amendments (2026-12-18, after the security review) ──

const bawaanTheme = () => JSON.parse(load('themes/bawaan').toString('utf8'));
const textCodes = (field, lang, value) => {
  const theme = bawaanTheme();
  theme[field] = { id: 'Bawaan', en: 'Default', ...theme[field], [lang]: value };
  return validateTheme(theme, { folder: 'bawaan' }).map((e) => e.code);
};

test('10.1: format and private-use characters are refused in a title or description', () => {
  for (const ch of ['\u200b', '\u2060', '\u00ad', '\ufeff', '\u{E0041}', '\u{E007F}', '\ue000', '\u{F0000}', '\u206a']) {
    assert.deepEqual(textCodes('title', 'en', `Teh${ch}Hijau`), ['TEXT_CHAR'], JSON.stringify(ch));
    assert.deepEqual(textCodes('description', 'id', `Teh${ch}hijau.`), ['TEXT_CHAR'], JSON.stringify(ch));
  }
  // what the message names is the character found
  const theme = bawaanTheme();
  theme.title.en = 'Teh\u200bHijau';
  assert.match(validateTheme(theme, { folder: 'bawaan' })[0].message, /U\+200B/);
});

test('10.1: the joiners U+200C and U+200D pass, and unassigned code points are not refused', () => {
  const { errors } = check('themes/joiners', 'joiners');
  assert.deepEqual(errors, []);
  const theme = JSON.parse(load('themes/joiners').toString('utf8'));
  assert.ok(theme.title.en.includes('\u200d') && theme.description.id.includes('\u200c'));
  // engines' Unicode versions differ, so the checkers leave unassigned code points alone
  assert.deepEqual(textCodes('title', 'en', 'Teh\u0378Hijau'), []);
  assert.deepEqual(textCodes('title', 'en', 'Teh\u{10FFFF}'), []);
});

test('10.1: the joiners are removed before links, emails, digit runs and invites are matched', () => {
  assert.deepEqual(textCodes('description', 'en', 'see wa\u200d.me/62'), ['TEXT_INVITE']);
  assert.deepEqual(textCodes('description', 'en', 'kak\u200d@gmail\u200c.com'), ['TEXT_EMAIL']);
  assert.deepEqual(textCodes('description', 'en', 'h\u200dttps://x'), ['TEXT_URL']);
  assert.deepEqual(textCodes('description', 'en', '0812\u200c3456\u200d7890'), ['TEXT_DIGITS']);
});

test('10.1: links, emails, digit runs and invites are matched on the NFKC form, the stored text unchanged', () => {
  assert.deepEqual(textCodes('title', 'en', 'ｗｗｗ．teh'), ['TEXT_URL']);
  assert.deepEqual(textCodes('description', 'en', 'Tanya ａｎａ＠ｃｏｎｔｏｈ．ｉｄ'), ['TEXT_EMAIL']);
  assert.deepEqual(textCodes('description', 'en', 'Nomor ０８１２３４５６７８９'), ['TEXT_DIGITS']);
  assert.deepEqual(textCodes('description', 'en', 'Grup ｔ．ｍｅ／teh'), ['TEXT_INVITE']);
  const theme = bawaanTheme();
  theme.title = { id: 'Teh Ｈｉｊａｕ', en: 'Green Tea' };
  assert.deepEqual(validateTheme(theme, { folder: 'bawaan' }), []);
  assert.equal(theme.title.id, 'Teh Ｈｉｊａｕ');
});

test('10.1: digit runs joined by spaces . - + ( ) are refused; short ones and other joins pass', () => {
  for (const s of ['0812 3456 7890', '+62-812-3456-7890', '(021) 555-0123-4', '0812.3456.7890', '192.168.100.200']) {
    assert.deepEqual(textCodes('description', 'en', s), ['TEXT_DIGITS'], s);
  }
  for (const s of ['192.0.2.1', '0812 3456 7', '2026-12-18', 'versi 1.2.3', '12/34/56/78/90']) {
    assert.deepEqual(textCodes('description', 'en', s), [], s);
  }
});

test('10.1: the word check runs on the Indonesian side only', () => {
  assert.deepEqual(textCodes('description', 'id', 'Enggak silau, dan aku ingin tenang.'), []);
  assert.deepEqual(textCodes('description', 'en', 'Gak is not an English word.'), []);
  assert.deepEqual(textCodes('description', 'id', 'Pengin yang teduh.'), ['TEXT_WORD']);
  assert.deepEqual(textCodes('title', 'id', 'Nggak silau'), ['TEXT_WORD']);
});

test('10.1: the hiding floors hold at their edges in both modes', () => {
  // #424242 is 1.2514 on dark raised, #414141 is 1.2320: only raised is under
  const edge = (value) => {
    const theme = bawaanTheme();
    theme.dark['line-strong'] = value;
    return validateTheme(theme, { folder: 'bawaan' }).map((e) => `${e.code} ${e.path} ${e.on}`);
  };
  assert.deepEqual(edge('#424242'), []);
  assert.deepEqual(edge('#414141'), ['CONTRAST dark.line-strong raised']);
  const dark = bawaanTheme();
  dark.dark.accent = dark.dark.surface;
  assert.deepEqual(validateTheme(dark, { folder: 'bawaan' }).map((e) => `${e.code} ${e.path}`), [
    'CONTRAST dark.accent', 'CONTRAST dark.accent', 'CONTRAST dark.accent', 'CONTRAST dark.accent',
  ]);
});

test('10.1: live stays red and pass stays green, ends included, in both modes', () => {
  assert.deepEqual(HUE_RULES.map((r) => [r.token, r.from, r.to]), [['live', 330, 30], ['pass', 90, 180]]);
  assert.equal(hue('#ff0000'), 0);
  assert.equal(hue('#ff8000'), 30.11764705882353);
  assert.equal(hue('#00ff00'), 120);
  assert.equal(hue('#0000ff'), 240);
  assert.equal(hue('#ff00ff'), 300);
  assert.equal(hue('#808080'), null);
  assert.ok(hueInRange(330, 330, 30) && hueInRange(0, 330, 30) && hueInRange(30, 330, 30) && hueInRange(359.9, 330, 30));
  assert.ok(!hueInRange(329.9, 330, 30) && !hueInRange(30.1, 330, 30) && !hueInRange(null, 330, 30));
  assert.ok(hueInRange(90, 90, 180) && hueInRange(180, 90, 180) && !hueInRange(89.9, 90, 180) && !hueInRange(180.1, 90, 180));

  const at = (mode, token, value) => {
    const theme = bawaanTheme();
    theme[mode][token] = value;
    return validateTheme(theme, { folder: 'bawaan' }).filter((e) => e.code === 'COLOR_HUE').map((e) => e.path);
  };
  // #e0004b is hue 340 (red side of magenta), #2a8a00 is hue 102 (green)
  assert.deepEqual(at('light', 'live', '#e0004b'), []);
  assert.deepEqual(at('dark', 'pass', '#2a8a00'), []);
  // #c26100 is hue 30 exactly, inside; orange #c27000 (34.6), blue pass, and a grey either way
  assert.deepEqual(at('light', 'live', '#c26100'), []);
  assert.deepEqual(at('light', 'live', '#c27000'), ['light.live']);
  assert.deepEqual(at('dark', 'pass', '#3399ff'), ['dark.pass']);
  assert.deepEqual(at('dark', 'live', '#999999'), ['dark.live']);
  assert.deepEqual(at('light', 'pass', '#6b6b6b'), ['light.pass']);
});
