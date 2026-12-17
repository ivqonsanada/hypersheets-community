import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { KINDS, PACK_ERROR_CODES, PACK_MAX_BYTES, validatePack, validatePackBytes } from '../tools/lib/pack.mjs';

const dir = (p) => fileURLToPath(new URL(`./fixtures/packs/${p}`, import.meta.url));
const load = (p) => readFileSync(`${dir(p)}/pack.json`);
const check = (p, folder) => validatePackBytes(load(p), { folder });
const codes = (pack, folder) => validatePack(pack, { folder }).map((e) => e.code);

// A valid pack to change one thing in: one item of each kind.
const base = () => JSON.parse(load('invalid/slug-folder').toString('utf8'));
const ok = (pack) => ({ ...pack, slug: 'contoh' });
const ORDER = 0;
const SORT = 1;
const MATCH = 2;
const CLICK = 3;

test('a passing fixture of each kind passes, and holds only that kind', () => {
  assert.deepEqual(readdirSync(dir('valid')).sort(), [...KINDS].sort());
  for (const kind of KINDS) {
    const { pack, errors } = check(`valid/${kind}`, kind);
    assert.deepEqual(errors, [], kind);
    assert.ok(pack.items.length >= 3, kind);
    assert.deepEqual([...new Set(pack.items.map((i) => i.spec.kind))], [kind]);
  }
});

test('the base of the failing fixtures passes once its slug fits its folder', () => {
  assert.deepEqual(validatePack(base(), { folder: 'slug-folder' }).map((e) => e.code), ['SLUG_FOLDER']);
  assert.deepEqual(codes(ok(base()), 'contoh'), []);
});

const invalid = {
  'json-duplicate-key': ['JSON_DUPLICATE_KEY'],
  'json-float': ['JSON_NUMBER'],
  'extra-key': ['KEY_UNKNOWN'],
  'missing-description': ['KEY_MISSING'],
  'schema-version': ['SCHEMA_VERSION'],
  'bad-slug': ['SLUG_FORMAT'],
  'slug-folder': ['SLUG_FOLDER'],
  'bad-login': ['AUTHOR_LOGIN'],
  'wrong-license': ['LICENSE'],
  'topic': ['TOPIC'],
  'item-count': ['ITEM_COUNT'],
  'item-id-format': ['ID_FORMAT'],
  'item-id-duplicate': ['ID_DUPLICATE'],
  'spec-id-format': ['ID_FORMAT'],
  'spec-id-duplicate': ['ID_DUPLICATE'],
  'title-length': ['TEXT_LENGTH'],
  'description-length': ['TEXT_LENGTH'],
  'brief-length': ['TEXT_LENGTH'],
  'text-length': ['TEXT_LENGTH'],
  'text-empty': ['TEXT_LENGTH'],
  'title-markup': ['TEXT_CHAR'],
  'brief-backtick': ['TEXT_CHAR'],
  'text-control': ['TEXT_CHAR'],
  'text-bidi': ['TEXT_CHAR'],
  'text-url': ['TEXT_URL'],
  'text-www': ['TEXT_URL'],
  'text-email': ['TEXT_EMAIL'],
  'text-digits': ['TEXT_DIGITS'],
  'text-invite': ['TEXT_INVITE'],
  'text-word': ['TEXT_WORD'],
  'spec-kind': ['SPEC_KIND'],
  'spec-language': ['SPEC_LANGUAGE'],
  'spec-key-app': ['KEY_UNKNOWN'],
  'sort-language': ['KEY_UNKNOWN'],
  'click-fix': ['KEY_UNKNOWN'],
  'click-wrong-count-key': ['KEY_UNKNOWN'],
  'order-layout': ['SPEC_LAYOUT'],
  'order-steps-count': ['SPEC_COUNT'],
  'order-extra-count': ['SPEC_COUNT'],
  'order-indent': ['SPEC_RANGE'],
  'order-same-small': ['SPEC_SAME'],
  'order-same-twice': ['SPEC_SAME'],
  'order-same-ref': ['SPEC_REF'],
  'sort-bins-count': ['SPEC_COUNT'],
  'sort-items-count': ['SPEC_COUNT'],
  'sort-bin-ref': ['SPEC_REF'],
  'sort-bin-empty': ['SPEC_BIN_EMPTY'],
  'sort-sample': ['SPEC_RANGE'],
  'match-left-count': ['SPEC_COUNT'],
  'match-right-count': ['SPEC_COUNT'],
  'match-pair-ref': ['SPEC_REF'],
  'match-pair-right-twice': ['SPEC_PAIR'],
  'match-pair-missing': ['SPEC_PAIR'],
  'click-lines-count': ['SPEC_COUNT'],
  'click-wrong-count': ['SPEC_COUNT'],
  'click-decoy-count': ['SPEC_COUNT'],
  'click-line-range': ['SPEC_RANGE'],
  'click-wrong-twice': ['SPEC_LINE'],
  'click-decoy-wrong': ['SPEC_LINE'],
  // section 11.1
  'spec-id-across-lists': ['ID_DUPLICATE'],
  'order-shuffle-false': ['SPEC_SHUFFLE'],
  'order-same-apart': ['SPEC_SAME'],
  'order-same-all': ['SPEC_SAME'],
  'click-all-wrong': ['SPEC_COUNT'],
  'click-decoy-twice': ['SPEC_LINE'],
  // the 11.2 amendments (2026-12-18)
  'text-zero-width-host': ['TEXT_CHAR'],
  'text-soft-hyphen': ['TEXT_CHAR'],
  'text-tag-chars': ['TEXT_CHAR'],
  'text-email-zero-width': ['TEXT_CHAR'],
  'text-joiner-host': ['TEXT_INVITE'],
  'text-fullwidth-url': ['TEXT_URL'],
  'text-digits-spaces': ['TEXT_DIGITS'],
  'text-digits-plus': ['TEXT_DIGITS', 'TEXT_DIGITS'],
};

test('every failing fixture has a case here, and every case a fixture', () => {
  assert.deepEqual(readdirSync(dir('invalid')).sort(), Object.keys(invalid).sort());
});

for (const [name, expected] of Object.entries(invalid)) {
  test(`failing fixture ${name} fails with exactly ${expected.join(', ')}`, () => {
    const { errors } = check(`invalid/${name}`, name);
    assert.deepEqual(errors.map((e) => e.code), expected, JSON.stringify(errors, null, 2));
  });
}

test('accepted fixtures pass: joined emoji and Persian with U+200C and U+200D', () => {
  const { pack, errors } = check('accepted/joiners', 'joiners');
  assert.deepEqual(errors, []);
  assert.match(JSON.stringify(pack), /\u200d/);
  assert.match(JSON.stringify(pack), /\u200c/);
});

test('accepted fixtures pass: a file name like logo@2x.png is not an email address', () => {
  assert.deepEqual(readdirSync(dir('accepted')).sort(), ['email-extension', 'joiners']);
  const { pack, errors } = check('accepted/email-extension', 'email-extension');
  assert.deepEqual(errors, []);
  assert.match(JSON.stringify(pack), /logo@2x\.png/);
});

test('every error code has a failing fixture or a case below, and is listed', () => {
  const fromFixtures = new Set(Object.values(invalid).flat());
  const inTests = new Set(['FILE_TOO_LARGE', 'JSON_ENCODING', 'JSON_PARSE', 'TYPE']);
  for (const code of PACK_ERROR_CODES) {
    assert.ok(fromFixtures.has(code) || inTests.has(code), code);
  }
  for (const code of fromFixtures) {
    assert.ok(PACK_ERROR_CODES.includes(code), code);
  }
  assert.equal(new Set(PACK_ERROR_CODES).size, PACK_ERROR_CODES.length);
});

test('the reading codes: bad UTF-8, a byte order mark, and the 64 KiB limit', () => {
  assert.deepEqual(validatePackBytes(Uint8Array.from([0x22, 0xff, 0x22])).errors.map((e) => e.code), ['JSON_ENCODING']);
  assert.deepEqual(validatePackBytes(Buffer.from('\ufeff{}')).errors.map((e) => e.code), ['JSON_PARSE']);
  const text = JSON.stringify(ok(base()), null, 2);
  const padded = (size) => Buffer.from(text + ' '.repeat(size - Buffer.byteLength(text)));
  // over the theme limit, so packs really read with their own
  assert.deepEqual(validatePackBytes(padded(20 * 1024), { folder: 'contoh' }).errors, []);
  assert.deepEqual(validatePackBytes(padded(PACK_MAX_BYTES), { folder: 'contoh' }).errors, []);
  assert.deepEqual(validatePackBytes(padded(PACK_MAX_BYTES + 1)).errors.map((e) => e.code), ['FILE_TOO_LARGE']);
});

test('wrong JSON types are refused with TYPE, and nothing throws', () => {
  const cases = [
    (p) => { p.title = 'Campuran'; },
    (p) => { p.items = {}; },
    (p) => { p.topic = 3; },
    (p) => { p.items[ORDER].spec = []; },
    (p) => { p.items[ORDER].spec.steps[0].text = 7; },
    (p) => { p.items[ORDER].spec.steps[2].indent = '1'; },
    (p) => { p.items[ORDER].spec.same = [[1, 'head']]; },
    (p) => { p.items[SORT].spec.sample = '4'; },
    (p) => { p.items[MATCH].spec.pairs = {}; },
    (p) => { p.items[CLICK].spec.wrong[0].line = '2'; },
    (p) => { p.items[CLICK].spec.tell_count = 'ya'; },
    (p) => { p.items[CLICK].spec.shuffle = 1; },
    (p) => { p.items[CLICK].spec.lines[0] = ['<ul>']; },
    (p) => { p.items[ORDER].brief = 'Susun kerangka.'; },
  ];
  cases.forEach((mutate, i) => {
    const p = ok(base());
    mutate(p);
    assert.deepEqual(codes(p, 'contoh'), ['TYPE'], `case ${i}`);
  });
  assert.deepEqual(codes([]), ['TYPE']);
  assert.deepEqual(codes(null), ['TYPE']);
});

test('no value anywhere makes the validator throw', () => {
  const values = [null, true, 0, -1, 99, '', 'x', [], [null], {}, { id: 'x' }];
  const paths = [];
  const collect = (value, path) => {
    paths.push(path);
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        collect(value[key], [...path, key]);
      }
    }
  };
  collect(ok(base()), []);
  for (const path of paths.filter((p) => p.length > 0)) {
    for (const value of values) {
      const p = ok(base());
      let at = p;
      for (const key of path.slice(0, -1)) {
        at = at[key];
      }
      at[path[path.length - 1]] = value;
      assert.doesNotThrow(() => validatePack(p, { folder: 'contoh' }), `${path.join('.')} = ${JSON.stringify(value)}`);
    }
  }
});

test('a text is { id, en } or a bare string; title, description and brief are { id, en } only', () => {
  const p = ok(base());
  p.items[MATCH].spec.right[0].text = { id: 'Tautan' };
  assert.deepEqual(codes(p, 'contoh'), ['KEY_MISSING']);
  p.items[MATCH].spec.right[0].text = { id: 'Tautan', en: 'A link', ja: 'リンク' };
  assert.deepEqual(codes(p, 'contoh'), ['KEY_UNKNOWN']);
  p.items[MATCH].spec.right[0].text = 'Tautan';
  assert.deepEqual(codes(p, 'contoh'), []);
  p.description = 'Satu latihan dari tiap jenis.';
  assert.deepEqual(codes(p, 'contoh'), ['TYPE']);
});

test('length counts characters, not UTF-16 units, with 300 for spec texts', () => {
  const p = ok(base());
  p.items[MATCH].spec.right[3].text = '🧺'.repeat(300);
  p.title.id = '🧺'.repeat(40);
  assert.deepEqual(codes(p, 'contoh'), []);
  p.items[MATCH].spec.right[3].text = '🧺'.repeat(301);
  assert.deepEqual(codes(p, 'contoh'), ['TEXT_LENGTH']);
});

test('code fields may hold < > ` and \\, which title, description and brief refuse', () => {
  const p = ok(base());
  p.items[ORDER].spec.steps[1].text = '<html lang="id"> `x` \\n';
  p.items[CLICK].spec.lines[0] = 'printf("a\\tb")';
  assert.deepEqual(codes(p, 'contoh'), []);
  for (const ch of ['<', '>', '`', '\\']) {
    const q = ok(base());
    q.items[ORDER].brief.en = `Order ${ch} these`;
    assert.deepEqual(codes(q, 'contoh'), ['TEXT_CHAR'], ch);
  }
});

test('control and line separator characters are refused in every string, code too', () => {
  for (const ch of ['\t', '\n', '\u0000', '\u007f', '\u0085', '\u2028', '\u2029', '\u061c', '\u200e', '\u2066']) {
    const p = ok(base());
    p.items[CLICK].spec.lines[1] = `  <li>Beras</li>${ch}`;
    assert.deepEqual(codes(p, 'contoh'), ['TEXT_CHAR'], JSON.stringify(ch));
  }
});

test('links, emails, long digit runs and invite hosts are refused anywhere, in either letter case', () => {
  const refused = {
    TEXT_URL: ['ftp://x', 'WWW.contoh.id', 'javascript://'],
    TEXT_EMAIL: ['a@b.co', 'nama.saya+x@contoh.co.id', 'git@github.com:x'],
    TEXT_DIGITS: ['0812345678', 'id 12345678901234', '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669', '12 345 678 901'],
    TEXT_INVITE: ['chat.whatsapp.com/abc', 'wa.me/62', 'T.ME/grup', 'discord.gg/x', 'discord.com/invite/x', 'ke t.me.', 'lewat api.t.me saja'],
  };
  for (const [code, samples] of Object.entries(refused)) {
    for (const s of samples) {
      const p = ok(base());
      p.items[CLICK].spec.lines[1] = s;
      assert.deepEqual(codes(p, 'contoh'), [code], s);
    }
  }
  // the item id is a string in the pack too
  const p = ok(base());
  p.items[SORT].id = '1234567890';
  assert.deepEqual(codes(p, 'contoh'), ['TEXT_DIGITS']);
});

test('names that only look like those pass', () => {
  for (const s of ['logo@2x.png', 'foto@3X.JPEG', 'a@b.c.md', 'bundle@1.0.0.js', 'git.merge()', 'obj.set.meta', 'halo.txt', 'npm i @types/node', 'a @ b', '@media (width > 40em)', 'www', 'http:/x', '123456789', '12 345 678 9', 'swa.mena', 'discord.com']) {
    const p = ok(base());
    p.items[CLICK].spec.lines[1] = s;
    assert.deepEqual(codes(p, 'contoh'), [], s);
  }
});

test('gak, nggak and pengin are refused as whole words in Indonesian strings only', () => {
  for (const word of ['gak', 'nggak', 'pengin', 'Gak', 'NGGAK', 'Pengin']) {
    const p = ok(base());
    p.items[ORDER].spec.extra[0].why.id = `Tag ini ${word} lengkap.`;
    assert.deepEqual(codes(p, 'contoh'), ['TEXT_WORD'], word);
  }
  const header = ok(base());
  header.title.id = 'Pokoknya gak susah';
  assert.deepEqual(codes(header, 'contoh'), ['TEXT_WORD']);
  // a bare string is shown on the Indonesian page as it is
  const bare = ok(base());
  bare.items[CLICK].spec.lines[1] = 'echo "gak jadi"';
  assert.deepEqual(codes(bare, 'contoh'), ['TEXT_WORD']);
  // the English side, and the right words, pass
  const fine = ok(base());
  fine.items[ORDER].spec.extra[0].why = { id: 'Enggak lengkap, dan aku ingin menutupnya. Enggak, ganggak, pengingat.', en: 'Gak is not an English word.' };
  assert.deepEqual(codes(fine, 'contoh'), []);
});

test('order-steps: language is allowed, ids are unique across steps and extra, same names steps only', () => {
  const p = ok(base());
  p.items[ORDER].spec.same = [['head', 'body']];
  assert.deepEqual(codes(p, 'contoh'), []);
  p.items[ORDER].spec.same = [['head', 'head']];
  assert.deepEqual(codes(p, 'contoh'), ['SPEC_SAME']);
  p.items[ORDER].spec.same = [['head', 'nope']];
  assert.deepEqual(codes(p, 'contoh'), ['SPEC_REF']);
  p.items[ORDER].spec.same = [];
  p.items[ORDER].spec.steps[2].indent = 0;
  p.items[ORDER].spec.steps[3].indent = 8;
  assert.deepEqual(codes(p, 'contoh'), []);
  p.items[ORDER].spec.steps[3].indent = -1;
  assert.deepEqual(codes(p, 'contoh'), ['SPEC_RANGE']);
});

test('sort-bins: sample from the number of bins to the number of items', () => {
  for (const [sample, expected] of [[2, []], [6, []], [1, ['SPEC_RANGE']], [7, ['SPEC_RANGE']]]) {
    const p = ok(base());
    p.items[SORT].spec.sample = sample;
    assert.deepEqual(codes(p, 'contoh'), expected, String(sample));
  }
});

test('match-pairs: right holds from left\'s count to left\'s count + 3, and language is not a key', () => {
  const p = ok(base());
  const s = p.items[MATCH].spec;
  s.right = s.right.slice(0, 3);
  assert.deepEqual(codes(p, 'contoh'), []);
  s.right = s.right.slice(0, 2);
  assert.deepEqual(codes(p, 'contoh'), ['SPEC_COUNT', 'SPEC_REF']);
  const q = ok(base());
  q.items[MATCH].spec.language = 'html';
  assert.deepEqual(codes(q, 'contoh'), ['KEY_UNKNOWN']);
  const twice = ok(base());
  twice.items[MATCH].spec.pairs[2].left = 'a';
  assert.deepEqual(codes(twice, 'contoh'), ['SPEC_PAIR', 'SPEC_PAIR']);
});

test('click-the-line: a decoy needs its why, and line indexes are 0-based', () => {
  const p = ok(base());
  delete p.items[CLICK].spec.decoys[0].why;
  assert.deepEqual(codes(p, 'contoh'), ['KEY_MISSING']);
  const q = ok(base());
  q.items[CLICK].spec.wrong[0].line = 4;
  assert.deepEqual(codes(q, 'contoh'), []);
  q.items[CLICK].spec.wrong[0].line = -1;
  assert.deepEqual(codes(q, 'contoh'), ['SPEC_RANGE']);
});

test('items: 3 to 30', () => {
  const p = ok(base());
  p.items = Array.from({ length: 30 }, (_, i) => ({ ...structuredClone(base().items[i % 4]), id: `butir-${i}` }));
  assert.deepEqual(codes(p, 'contoh'), []);
  p.items.push({ ...structuredClone(base().items[0]), id: 'butir-30' });
  assert.deepEqual(codes(p, 'contoh'), ['ITEM_COUNT']);
});

test('the slug is checked against the folder only when a folder is given', () => {
  const bytes = load('invalid/slug-folder');
  assert.deepEqual(validatePackBytes(bytes).errors, []);
  assert.deepEqual(validatePackBytes(bytes, { folder: 'lain-folder' }).errors, []);
});

test('section 11.1: an email beside a file name is still refused, and only the last part counts', () => {
  for (const [value, expected] of [['logo@2x.png dan halo@contoh.id', ['TEXT_EMAIL']], ['halo@contoh.png.id', ['TEXT_EMAIL']], ['halo@contoh.id.png', []], ['a@b.pngx', ['TEXT_EMAIL']]]) {
    const p = ok(base());
    p.items[CLICK].spec.lines[1] = value;
    assert.deepEqual(codes(p, 'contoh'), expected, value);
  }
});

test('section 11.1: ids are unique across left and right, and across steps and extra', () => {
  const p = ok(base());
  p.items[MATCH].spec.right[3].id = 'a';
  assert.deepEqual(codes(p, 'contoh'), ['ID_DUPLICATE']);
  const q = ok(base());
  q.items[ORDER].spec.extra[0].id = 'body';
  assert.deepEqual(codes(q, 'contoh'), ['ID_DUPLICATE']);
});

test('section 11.1: order-steps shuffle true or absent passes, and a group of every step passes beside an extra', () => {
  const p = ok(base());
  p.items[ORDER].spec.shuffle = true;
  p.items[ORDER].spec.same = [p.items[ORDER].spec.steps.map((x) => x.id)];
  assert.deepEqual(codes(p, 'contoh'), []);
  p.items[ORDER].spec.extra = [];
  assert.deepEqual(codes(p, 'contoh'), ['SPEC_SAME']);
  const q = ok(base());
  q.items[ORDER].spec.same = [['head', 'body'], ['doctype', 'html-open']];
  assert.deepEqual(codes(q, 'contoh'), []);
  q.items[ORDER].spec.same = [['body', 'head', 'html-close']];
  assert.deepEqual(codes(q, 'contoh'), []);
  q.items[ORDER].spec.same = [['html-open', 'html-close']];
  assert.deepEqual(codes(q, 'contoh'), ['SPEC_SAME']);
});

test('section 11.1: click-the-line takes up to one fewer wrong line than lines', () => {
  const p = ok(base());
  const s = p.items[CLICK].spec;
  s.lines = s.lines.slice(0, 3);
  s.wrong = [{ line: 0 }, { line: 2 }];
  s.decoys = [];
  assert.deepEqual(codes(p, 'contoh'), []);
});

// ── the 11.2 amendments (2026-12-18, after the security review) ──

const lineCodes = (value) => {
  const p = ok(base());
  p.items[CLICK].spec.lines[1] = value;
  return codes(p, 'contoh');
};

test('11.2: format and private-use characters are refused in every string, code too', () => {
  for (const ch of ['\u200b', '\u2060', '\u00ad', '\ufeff', '\u{E0041}', '\u{E007F}', '\ue000', '\u{F0000}', '\u206a', '\u180e']) {
    assert.deepEqual(lineCodes(`  <li>Beras${ch}</li>`), ['TEXT_CHAR'], JSON.stringify(ch));
  }
  // in an id too: every string is walked
  const p = ok(base());
  p.items[SORT].id = 'memilah\u200b';
  assert.ok(codes(p, 'contoh').includes('TEXT_CHAR'));
  // a plain emoji, an accent and a variation selector are not format characters
  assert.deepEqual(lineCodes('  <li>Beras 🍚 café ❤\ufe0f</li>'), []);
  // the joiners are allowed, and unassigned code points are not refused
  assert.deepEqual(lineCodes('\u{1F468}\u200d\u{1F469}\u200d\u{1F467} می\u200cخواهم'), []);
  assert.deepEqual(lineCodes('a\u0378 b\u{10FFFF}'), []);
});

test('11.2: the joiners are removed before links, emails, digit runs and invites are matched', () => {
  for (const [value, code] of [
    ['wa\u200d.me/62', 'TEXT_INVITE'],
    ['t\u200c.me/grup', 'TEXT_INVITE'],
    ['kak\u200d@gmail\u200d.com', 'TEXT_EMAIL'],
    ['ww\u200dw.contoh', 'TEXT_URL'],
    ['0812\u200d3456\u200d7890', 'TEXT_DIGITS'],
  ]) {
    assert.deepEqual(lineCodes(value), [code], JSON.stringify(value));
  }
});

test('11.2: links, emails, digit runs and invites are matched on the NFKC form', () => {
  for (const [value, code] of [
    ['ｈｔｔｐｓ：／／contoh.example', 'TEXT_URL'],
    ['ｗｗｗ．contoh', 'TEXT_URL'],
    ['ａｎａ＠ｃｏｎｔｏｈ．ｉｄ', 'TEXT_EMAIL'],
    ['０８１２３４５６７８９', 'TEXT_DIGITS'],
    ['０８１２ ３４５６ ７８９０', 'TEXT_DIGITS'],
    ['ｗａ．ｍｅ/62', 'TEXT_INVITE'],
    ['ｔ．ｍｅ／grup', 'TEXT_INVITE'],
  ]) {
    assert.deepEqual(lineCodes(value), [code], value);
  }
  // the stored text is not changed
  const p = ok(base());
  p.items[CLICK].spec.lines[1] = '  <li>Ｔｅｌｕｒ</li>';
  assert.deepEqual(codes(p, 'contoh'), []);
  assert.equal(p.items[CLICK].spec.lines[1], '  <li>Ｔｅｌｕｒ</li>');
});

test('11.2: 10 or more digits joined only by spaces . - + ( ) are one run', () => {
  for (const s of ['0812 3456 7890', '+62-812-3456-7890', '+62 (812) 3456-7890', '0812.3456.7890', '192.168.100.200', '1 2 3 4 5 6 7 8 9 0']) {
    assert.deepEqual(lineCodes(s), ['TEXT_DIGITS'], s);
  }
  for (const s of ['192.0.2.1', '0812 3456 7', '2026-12-18', 'v1.2.3', '1, 2, 3, 4, 5, 6, 7, 8, 9, 10', '12:34:56:78:90', '12/34/56/78/90', 'a1b2c3d4e5f6g7h8i9j0']) {
    assert.deepEqual(lineCodes(s), [], s);
  }
});
