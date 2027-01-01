import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARTS, GROUPS, INSIGHT_MAX_BYTES, METRICS, ROOT_KEYS, WINDOWS, validateInsight, validateInsightBytes } from '../tools/lib/insight.mjs';
import { classify } from '../tools/ci.mjs';

const good = JSON.parse(readFileSync(new URL('../examples/insights/latihan-paling-sulit/insight.json', import.meta.url), 'utf8'));
const codes = (change) => validateInsight({ ...good, ...change }, { folder: good.slug }).map((e) => e.code);

test('each broken rule gives its own code', () => {
  for (const [change, want] of [
    [{}, []],
    [{ schema: 2 }, ['SCHEMA_VERSION']],
    [{ slug: 'lain' }, ['SLUG_FOLDER']],
    [{ slug: 'A b' }, ['SLUG_FORMAT']],
    [{ author: { github: '-x' } }, ['AUTHOR_LOGIN']],
    [{ license: 'MIT' }, ['LICENSE']],
    [{ metric: 'chat_messages' }, ['METRIC']],
    [{ metric: ['runs'] }, ['TYPE']],
    [{ group_by: 'student' }, ['GROUP_BY']],
    [{ window_days: 365 }, ['WINDOW']],
    [{ chart: 'pie' }, ['CHART']],
    [{ chart: 'line' }, ['CHART']],
    [{ chart: 'line', group_by: 'week' }, []],
    [{ title: { id: 'Kenapa gak lulus', en: 'Why' } }, ['TEXT_WORD']],
    [{ title: { id: '', en: 'x'.repeat(41) } }, ['TEXT_LENGTH', 'TEXT_LENGTH']],
    [{ description: { id: 'Lihat <b>ini</b>', en: 'See wa.me' } }, ['TEXT_CHAR', 'TEXT_INVITE']],
  ]) {
    assert.deepEqual(codes(change), want, JSON.stringify(change));
  }
});

test('nothing beside the recipe is accepted: no query, no code, no extra reach', () => {
  for (const key of ['sql', 'script', 'filter', 'students', 'url', '__proto__x']) {
    assert.deepEqual(codes({ [key]: 'x' }), ['KEY_UNKNOWN'], key);
  }
  const { metric, ...without } = good;
  assert.ok(metric);
  assert.deepEqual(validateInsight(without).map((e) => e.code), ['KEY_MISSING']);
});

test('bytes: duplicate keys, floats and a file over the limit are refused', () => {
  const text = JSON.stringify(good);
  const read = (s) => validateInsightBytes(new TextEncoder().encode(s), { folder: good.slug }).errors.map((e) => e.code);
  assert.deepEqual(read(text), []);
  assert.deepEqual(read(text.replace('{', '{"metric":"runs",')), ['JSON_DUPLICATE_KEY']);
  assert.deepEqual(read(text.replace('"window_days":28', '"window_days":28.0')), ['JSON_NUMBER']);
  assert.deepEqual(read(text + ' '.repeat(INSIGHT_MAX_BYTES)), ['FILE_TOO_LARGE']);
});

test('the editor schema names the same keys and choices as the checker', () => {
  const schema = JSON.parse(readFileSync(new URL('../schemas/insight.schema.json', import.meta.url), 'utf8'));
  assert.deepEqual(schema.required, [...ROOT_KEYS]);
  assert.deepEqual(Object.keys(schema.properties), [...ROOT_KEYS]);
  for (const [key, list] of [['metric', METRICS], ['group_by', GROUPS], ['window_days', WINDOWS], ['chart', CHARTS]]) {
    assert.deepEqual(schema.properties[key].enum, [...list], key);
  }
});

test('CI sorts an insight folder like a theme or a pack', () => {
  assert.deepEqual(classify('insights/contoh/insight.json'), { kind: 'insight', folder: 'contoh' });
  assert.deepEqual(classify('insights/contoh/run.js'), { kind: 'insight-extra', folder: 'contoh' });
  assert.equal(classify('insights/LICENSE.md').kind, 'owner');
});
