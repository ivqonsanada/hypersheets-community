import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeInsight } from '../tools/lib/compute.mjs';
import { previewHtml, previewText } from '../tools/lib/preview.mjs';
import { sampleClass } from '../tools/lib/sample-class.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const example = (slug) => `examples/insights/${slug}/insight.json`;
const recipeOf = (slug) => JSON.parse(readFileSync(join(root, example(slug)), 'utf8'));
const preview = (...args) => spawnSync(process.execPath, ['tools/preview.mjs', ...args], { cwd: root, encoding: 'utf8' });

const NOW = '2026-12-16T08:00:00.000Z';
/** `count` students who each ran the exercises given as [exercise, when, passed]. */
function classOf(count, runs, members = []) {
  const students = Array.from({ length: count }, (_, i) => ({ id: i + 1, role: 'member', hidden: false, joined_at: '2026-01-01T00:00:00.000Z' }));
  return {
    now: NOW,
    members: [...students, ...members],
    exercises: [1, 2].map((id) => ({ id, order: id, lesson: { slug: 'a', category: id === 1 ? 'html' : 'css', title: { id: 'A', en: 'A' } } })),
    runs: students.flatMap(({ id }) => runs.map(([exercise, at, passed]) => ({ user_id: id, exercise_id: exercise, ran_at: at, passed }))),
  };
}
const recipe = (metric, group_by = 'exercise', window_days = 28) => ({ metric, group_by, window_days });
const values = (r, c) => computeInsight(r, c).rows.map((row) => row.value);

test('the made-up class is the same on every computer', () => {
  const hash = createHash('sha256').update(JSON.stringify(sampleClass())).digest('hex');
  assert.equal(hash, '0f9b003134a1691e505c0a0e31f9f36840eb02de2a063bcceda38755d3c5c772');
  assert.notDeepEqual(sampleClass({ seed: 2 }).runs, sampleClass().runs);
});

test('the made-up class has a gap week, hidden exercises, a late student, and no run from the future', () => {
  const c = sampleClass();
  assert.equal(computeInsight(recipe('active_students', 'week', 84), c).rows.filter((r) => r.value === null).length, 1);
  assert.ok(computeInsight(recipe('fail_rate'), c).hidden_groups > 0);
  assert.ok(new Set(c.members.map((m) => m.joined_at)).size > 1);
  for (const options of [{}, { students: 200, seed: 7 }]) {
    assert.ok(sampleClass(options).runs.every((r) => r.ran_at <= NOW));
  }
});

test('each metric counts what it says', () => {
  const c = classOf(10, [[1, '2026-12-15T01:00:00.000Z', false], [1, '2026-12-15T02:00:00.000Z', false], [1, '2026-12-15T03:00:00.000Z', true], [1, '2026-12-15T04:00:00.000Z', false]]);
  assert.deepEqual(values(recipe('runs'), c), [40]);
  assert.deepEqual(values(recipe('active_students'), c), [10]);
  assert.deepEqual(values(recipe('fail_rate'), c), [75]);
  assert.deepEqual(values(recipe('pass_share'), c), [100]);
  assert.deepEqual(values(recipe('tries_to_pass'), c), [3]);
});

test('a group of nine students is hidden, and only counted', () => {
  const nine = computeInsight(recipe('runs'), classOf(9, [[1, '2026-12-15T01:00:00.000Z', true]]));
  assert.deepEqual([nine.rows, nine.hidden_groups], [[], 1]);
});

test('a teacher, a hidden member and runs from before joining do not count', () => {
  const at = '2026-12-15T01:00:00.000Z';
  const c = classOf(10, [[1, at, true]], [
    { id: 90, role: 'owner', hidden: false, joined_at: '2026-01-01T00:00:00.000Z' },
    { id: 91, role: 'member', hidden: true, joined_at: '2026-01-01T00:00:00.000Z' },
    { id: 92, role: 'member', hidden: false, joined_at: '2026-12-16T00:00:00.000Z' },
  ]);
  c.runs.push(...[90, 91, 92].map((id) => ({ user_id: id, exercise_id: 1, ran_at: at, passed: true })));
  assert.deepEqual(values(recipe('runs'), c), [10]);
});

test('a week starts on Monday at midnight in Jakarta, and a week too quiet is a gap', () => {
  const sunday = '2026-12-13T16:59:59.000Z';
  const monday = '2026-12-13T17:00:00.000Z';
  const rows = computeInsight(recipe('runs', 'week', 14), classOf(10, [[1, sunday, true], [1, monday, true], [2, monday, true]])).rows;
  assert.deepEqual(rows, [{ week: '2026-12-07', value: 10 }, { week: '2026-12-14', value: 20 }]);
  assert.deepEqual(values(recipe('runs', 'week', 14), classOf(10, [[1, monday, true]])), [null, 10]);
});

test('the preview prints every example in both languages and says the class is made up', () => {
  for (const slug of ['latihan-paling-sulit', 'murid-aktif-mingguan', 'percobaan-per-topik', 'berhasil-per-latihan', 'ritme-latihan']) {
    const r = recipeOf(slug);
    const result = computeInsight(r, sampleClass());
    assert.ok(result.rows.length > 1, slug);
    assert.match(previewText(r, result, { students: 30 }), /Kelas buatan dengan 30 murid/);
    assert.match(previewText(r, result, { students: 30, lang: 'en' }), /A made-up class of 30 students/);
  }
});

test('the page escapes the recipe, holds no script and loads nothing', () => {
  const r = recipeOf('latihan-paling-sulit');
  const html = previewHtml({ ...r, title: { id: '<img src=x onerror=alert(1)>', en: 'x' } }, computeInsight(r, sampleClass()), { students: 30 });
  assert.doesNotMatch(html, /<img|<script|https?:/);
  assert.match(html, /default-src 'none'/);
});

test('the command previews a recipe, writes the page, and refuses what it should', () => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  try {
    const page = join(dir, 'p.html');
    const ok = preview(example('murid-aktif-mingguan'), '--html', page, '--json');
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(JSON.parse(ok.stdout).unit, 'students');
    assert.match(readFileSync(page, 'utf8'), /^<!doctype html>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const file = example('latihan-paling-sulit');
  for (const args of [[], ['package.json'], [file, '--html', file], [file, '--students', '0'], [file, '--seed', 'x'], [file, '--lang', 'fr']]) {
    assert.equal(preview(...args).status, 2, args.join(' '));
  }
});
