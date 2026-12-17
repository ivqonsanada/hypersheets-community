import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { canonicalJson, contentHash, compareCodePoints } from '../tools/lib/canonical.mjs';
import { parseJson, parseJsonBytes, JsonError } from '../tools/lib/json-strict.mjs';

const fixture = (p) => new URL(`./fixtures/${p}`, import.meta.url);

test('the hash fixture has the expected hash', () => {
  const theme = parseJsonBytes(readFileSync(fixture('hash/theme.json')));
  const expected = readFileSync(fixture('hash/expected.txt'), 'utf8').trim();
  assert.match(expected, /^[0-9a-f]{64}$/);
  assert.equal(contentHash(theme), expected);
});

test('the hash does not depend on whitespace or key order in the file', () => {
  const theme = parseJsonBytes(readFileSync(fixture('hash/theme.json')));
  const reordered = Object.fromEntries(Object.entries(theme).reverse());
  const compact = parseJson(JSON.stringify(reordered));
  assert.equal(contentHash(compact), contentHash(theme));
});

test('canonical JSON sorts keys by code point at every level, with no whitespace', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: true, c: 'x' } }), '{"a":{"c":"x","d":true},"b":1}');
  // U+FFFF sorts before U+1F600 by code point, though not by UTF-16 unit
  assert.equal(canonicalJson({ '\u{1F600}': 1, '\uffff': 2, é: 3, z: 4, Z: 5 }), '{"Z":5,"z":4,"é":3,"\uffff":2,"\u{1F600}":1}');
  assert.ok(compareCodePoints('\uffff', '\u{1F600}') < 0);
});

test('canonical JSON keeps / and non-ASCII as they are and escapes U+2028 and U+2029 like PHP', () => {
  assert.equal(canonicalJson('a/b é 😀'), '"a/b é 😀"');
  assert.equal(canonicalJson('x\u2028y\u2029'), '"x\\u2028y\\u2029"');
  assert.equal(canonicalJson('\u0007\n"\\'), '"\\u0007\\n\\"\\\\"');
});

test('the hash is sha256 of the canonical UTF-8 bytes, lowercase hex', () => {
  const value = { é: 'ü' };
  assert.equal(contentHash(value), createHash('sha256').update(Buffer.from('{"é":"ü"}', 'utf8')).digest('hex'));
});

test('the strict reader refuses what would make the hash ambiguous', () => {
  const code = (text) => {
    try {
      parseJson(text);
    } catch (err) {
      assert.ok(err instanceof JsonError);
      return err.code;
    }
    return 'OK';
  };
  assert.equal(code('{"a":1,"a":2}'), 'JSON_DUPLICATE_KEY');
  assert.equal(code('{"schema":1.0}'), 'JSON_NUMBER');
  assert.equal(code('{"schema":1e0}'), 'JSON_NUMBER');
  assert.equal(code('{"a":"\\ud800"}'), 'JSON_PARSE');
  assert.equal(code('\ufeff{}'), 'JSON_PARSE');
  assert.equal(code('{"a":1,}'), 'JSON_PARSE');
  assert.equal(code('{"a":1} x'), 'JSON_PARSE');
  assert.equal(code('"\u0001"'), 'JSON_PARSE');
  assert.equal(code('['.repeat(40) + ']'.repeat(40)), 'JSON_PARSE');
  assert.equal(code('{"a":"\\ud83d\\ude00"}'), 'OK');
});

test('a key named __proto__ stays an own key', () => {
  const value = parseJson('{"__proto__":{"x":1}}');
  assert.deepEqual(Object.keys(value), ['__proto__']);
  assert.equal(Object.getPrototypeOf(value), Object.prototype);
});

test('the reader refuses bad UTF-8 and files over the size limit', () => {
  assert.throws(() => parseJsonBytes(Uint8Array.from([0x22, 0xff, 0x22])), { code: 'JSON_ENCODING' });
  assert.throws(() => parseJsonBytes(new Uint8Array(17 * 1024).fill(0x20)), { code: 'FILE_TOO_LARGE' });
});

test('the size limit can be set per file kind, and is counted in bytes', () => {
  const padded = (size) => {
    const bytes = new Uint8Array(size).fill(0x20);
    bytes.set(Buffer.from('{}'), 0);
    return bytes;
  };
  assert.deepEqual(parseJsonBytes(padded(64 * 1024), { maxBytes: 64 * 1024 }), {});
  assert.throws(() => parseJsonBytes(padded(64 * 1024 + 1), { maxBytes: 64 * 1024 }), { code: 'FILE_TOO_LARGE', message: /limit is 65536/ });
  assert.throws(() => parseJsonBytes(padded(16 * 1024 + 1)), { code: 'FILE_TOO_LARGE', message: /limit is 16384/ });
});
