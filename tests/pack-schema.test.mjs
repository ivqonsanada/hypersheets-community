import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BRIEF_MAX, DESCRIPTION_MAX, ENTRY_KEYS, ID_PATTERN, ITEM_KEYS, ITEMS_MAX, ITEMS_MIN, KIND_KEYS, KINDS, LANGUAGES, LAYOUTS,
  LIMITS, RIGHT_EXTRA, ROOT_KEYS, TEXT_MAX, TITLE_MAX, TOPICS, validatePackBytes,
} from '../tools/lib/pack.mjs';
import { SLUG_PATTERN } from '../tools/lib/theme.mjs';

const schema = JSON.parse(readFileSync(new URL('../schemas/pack.schema.json', import.meta.url), 'utf8'));
const defs = schema.$defs;
const dir = (p) => fileURLToPath(new URL(`./fixtures/packs/${p}`, import.meta.url));

/**
 * The part of JSON Schema 2020-12 this schema uses, enough to run the
 * fixtures through it: $ref (local), type, const, enum, required, properties,
 * additionalProperties false, items, minItems, maxItems, uniqueItems,
 * minLength, maxLength (code points), pattern (unicode), minimum, maximum,
 * not, oneOf.
 */
function conforms(value, s) {
  if (s.$ref) {
    return conforms(value, defs[s.$ref.replace('#/$defs/', '')]);
  }
  const type = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
  if (s.type && s.type !== type && !(s.type === 'number' && type === 'integer')) {
    return false;
  }
  if ('const' in s && value !== s.const) {
    return false;
  }
  if (s.enum && !s.enum.includes(value)) {
    return false;
  }
  if (type === 'object') {
    if ((s.required ?? []).some((k) => !Object.hasOwn(value, k))) {
      return false;
    }
    for (const [k, v] of Object.entries(value)) {
      if (s.properties?.[k]) {
        if (!conforms(v, s.properties[k])) {
          return false;
        }
      } else if (s.additionalProperties === false) {
        return false;
      }
    }
  }
  if (type === 'array') {
    if (value.length < (s.minItems ?? 0) || value.length > (s.maxItems ?? Infinity)) {
      return false;
    }
    if (s.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) {
      return false;
    }
    if (s.items && !value.every((v) => conforms(v, s.items))) {
      return false;
    }
  }
  if (type === 'string') {
    const length = Array.from(value).length;
    if (length < (s.minLength ?? 0) || length > (s.maxLength ?? Infinity)) {
      return false;
    }
    if (s.pattern && !new RegExp(s.pattern, 'u').test(value)) {
      return false;
    }
  }
  if (type === 'integer' && (value < (s.minimum ?? -Infinity) || value > (s.maximum ?? Infinity))) {
    return false;
  }
  if (s.not && conforms(value, s.not)) {
    return false;
  }
  if (s.oneOf && s.oneOf.filter((o) => conforms(value, o)).length !== 1) {
    return false;
  }
  return true;
}

const keysOf = (def) => Object.keys(def.properties).sort();

test('the schema is 2020-12, closed at every level', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  const walk = (s, path) => {
    if (s && typeof s === 'object') {
      if (s.properties) {
        assert.equal(s.additionalProperties, false, path);
      }
      for (const [k, v] of Object.entries(s)) {
        walk(v, `${path}/${k}`);
      }
    }
  };
  walk(schema, '#');
});

test('the root, item and entry keys are the validator\'s', () => {
  assert.deepEqual(schema.required, [...ROOT_KEYS]);
  assert.deepEqual(Object.keys(schema.properties), [...ROOT_KEYS]);
  assert.deepEqual(defs.item.required, [...ITEM_KEYS]);
  for (const [name, keys] of Object.entries(ENTRY_KEYS)) {
    assert.deepEqual(defs[name].required, keys.required, name);
    assert.deepEqual(keysOf(defs[name]), [...keys.required, ...keys.optional].sort(), name);
  }
});

test('the four kinds hold exactly their keys', () => {
  assert.deepEqual(defs.spec.required, ['kind']);
  assert.deepEqual(defs.spec.oneOf.map((r) => r.$ref), KINDS.map((k) => `#/$defs/${k}`));
  for (const kind of KINDS) {
    const def = defs[kind];
    assert.equal(def.properties.kind.const, kind);
    assert.deepEqual(def.required, KIND_KEYS[kind].required, kind);
    assert.deepEqual(keysOf(def), [...KIND_KEYS[kind].required, ...KIND_KEYS[kind].optional].sort(), kind);
  }
  for (const left of ['tune-target', 'fill-blanks']) {
    assert.ok(!defs[left], left);
  }
});

test('lists, enums, patterns and lengths are the validator\'s', () => {
  assert.deepEqual(schema.properties.topic.enum, [...TOPICS]);
  assert.deepEqual(defs.language.enum, [...LANGUAGES]);
  assert.deepEqual(defs['order-steps'].properties.layout.enum, [...LAYOUTS]);
  assert.equal(defs.id.pattern, ID_PATTERN.source);
  assert.equal(schema.properties.slug.pattern, SLUG_PATTERN.source);
  assert.equal(schema.properties.license.const, 'CC-BY-4.0');
  assert.equal(schema.properties.schema.const, 1);
  const range = (s) => [s.minItems, s.maxItems];
  assert.deepEqual(range(schema.properties.items), [ITEMS_MIN, ITEMS_MAX]);
  assert.deepEqual(range(defs['order-steps'].properties.steps), LIMITS.steps);
  assert.deepEqual(range(defs['order-steps'].properties.extra), LIMITS.extra);
  assert.deepEqual(range(defs['sort-bins'].properties.bins), LIMITS.bins);
  assert.deepEqual(range(defs['sort-bins'].properties.items), LIMITS.items);
  assert.deepEqual(range(defs['match-pairs'].properties.left), LIMITS.left);
  assert.deepEqual(range(defs['match-pairs'].properties.right), [LIMITS.left[0], LIMITS.left[1] + RIGHT_EXTRA]);
  assert.deepEqual(range(defs['click-the-line'].properties.lines), LIMITS.lines);
  assert.deepEqual(range(defs['click-the-line'].properties.wrong), LIMITS.wrong);
  assert.deepEqual(range(defs['click-the-line'].properties.decoys), LIMITS.decoys);
  assert.deepEqual([defs.step.properties.indent.minimum, defs.step.properties.indent.maximum], LIMITS.indent);
  assert.equal(schema.properties.title.properties.id.maxLength, TITLE_MAX);
  assert.equal(schema.properties.description.properties.en.maxLength, DESCRIPTION_MAX);
  assert.equal(defs.brief.properties.id.maxLength, BRIEF_MAX);
  assert.equal(defs.string.maxLength, TEXT_MAX);
});

test('the text patterns refuse what the validator refuses', () => {
  const text = new RegExp(defs.string.pattern, 'u');
  const header = new RegExp(defs.brief.properties.id.pattern, 'u');
  const safe = new RegExp(defs.string.not.pattern, 'u');
  for (const bad of ['a\u0007', 'a\t', 'a\u202e', 'a\u2028', 'a\u0085', 'a\u200b', 'a\u00ad', 'a\ufeff', 'a\u{E0041}', 'a\ue000']) {
    assert.ok(!text.test(bad), JSON.stringify(bad));
    assert.ok(!header.test(bad), JSON.stringify(bad));
  }
  for (const fine of ['\u{1F468}\u200d\u{1F469}\u200d\u{1F467}', 'می\u200cخواهم', 'a\u0378']) {
    assert.ok(text.test(fine), JSON.stringify(fine));
    assert.ok(header.test(fine), JSON.stringify(fine));
  }
  for (const code of ['<p>', 'a > b', '`x`', 'a\\n']) {
    assert.ok(text.test(code), code);
    assert.ok(!header.test(code), code);
  }
  for (const bad of ['https://x', 'www.x', 'WWW.x', 'a@b.co', '0812345678', '0812 3456 7890', '+62-812-3456-7890', 'wa.me/1', 'ke t.me/x', 'chat.whatsapp.com/x', 'discord.gg/x', 'discord.com/invite/x']) {
    assert.ok(safe.test(bad), bad);
  }
  for (const fine of ['logo@2x.png', 'foto@3X.JPEG', 'git.merge()', 'halo.txt', '@types/node', '123456789', '192.0.2.1', '2026-12-18', 'Teh Hijau 🍵']) {
    assert.ok(!safe.test(fine), fine);
  }
});

test('every passing and accepted fixture conforms to the schema', () => {
  for (const group of ['valid', 'accepted']) {
    for (const name of readdirSync(dir(group))) {
      const { pack, errors } = validatePackBytes(readFileSync(`${dir(`${group}/${name}`)}/pack.json`), { folder: name });
      assert.deepEqual(errors, []);
      assert.ok(conforms(pack, schema), name);
    }
  }
});

// The failing fixtures whose rule needs more than one value to see (the
// folder, other ids, other lists), a word list, or the raw file: the schema
// lets them through and tools/validate.mjs catches them.
const validatorOnly = new Set([
  'json-duplicate-key', 'json-float', 'slug-folder', 'item-id-duplicate', 'spec-id-duplicate', 'text-word',
  'order-same-twice', 'order-same-ref', 'sort-bin-ref', 'sort-bin-empty', 'sort-sample',
  'match-right-count', 'match-pair-ref', 'match-pair-right-twice', 'match-pair-missing',
  'click-line-range', 'click-wrong-twice', 'click-decoy-wrong',
  'spec-id-across-lists', 'order-same-apart', 'order-same-all', 'click-all-wrong', 'click-decoy-twice',
  // a schema pattern cannot normalise to NFKC or drop the joiners first
  'text-fullwidth-url', 'text-joiner-host',
]);

test('the schema refuses every failing fixture except those only the validator can judge', () => {
  for (const name of readdirSync(dir('invalid'))) {
    const text = readFileSync(`${dir(`invalid/${name}`)}/pack.json`, 'utf8');
    if (name.startsWith('json-')) {
      assert.ok(validatorOnly.has(name), name);
      continue;
    }
    assert.equal(conforms(JSON.parse(text), schema), validatorOnly.has(name), name);
  }
});
