// What Hyper Sheets shows for an insight recipe, worked out here so a recipe
// can be tried on a made-up class. The server does its own counting; this
// follows the same rules:
//
// - Only members with role `member` who are not hidden, and only the runs each
//   of them made since joining the class.
// - Weeks run Monday to Monday in Jakarta, this week included. Exercises and
//   categories look back window_days from now.
// - A group resting on fewer than MIN_STUDENTS students has no value. For
//   exercises and categories it is only counted in hidden_groups; a week stays
//   in the chart as a gap.
// - The highest MAX_GROUPS exercises or categories are shown. Values are
//   rounded to one decimal.

export const MIN_STUDENTS = 10;
export const MAX_GROUPS = 10;

const DAY = 86_400_000;
const JAKARTA = 7 * 3_600_000;

const UNITS = { runs: 'runs', active_students: 'students', fail_rate: 'percent', pass_share: 'percent', tries_to_pass: 'runs' };

/** One decimal, half away from zero; the nudge undoes what binary fractions take off a half. */
const round = (value) => Math.round((value + Number.EPSILON * Math.max(1, value) * 4) * 10) / 10;

/** The value of one group of runs and how many students it rests on, or null without any. */
function measure(metric, runs) {
  if (runs.length === 0) {
    return null;
  }
  const users = (list) => new Set(list.map((r) => r.user_id)).size;
  const passed = runs.filter((r) => r.passed);
  switch (metric) {
    case 'runs':
      return { value: runs.length, students: users(runs) };
    case 'active_students':
      return { value: users(runs), students: users(runs) };
    case 'fail_rate':
      return { value: (100 * (runs.length - passed.length)) / runs.length, students: users(runs) };
    case 'pass_share':
      return { value: (100 * users(passed)) / users(runs), students: users(runs) };
    case 'tries_to_pass': {
      // For each student and exercise passed: the runs up to and with the first pass.
      const first = new Map();
      for (const r of passed) {
        const key = `${r.user_id}:${r.exercise_id}`;
        first.set(key, Math.min(first.get(key) ?? Infinity, r.time));
      }
      if (first.size === 0) {
        return null;
      }
      const tries = runs.filter((r) => r.time <= (first.get(`${r.user_id}:${r.exercise_id}`) ?? -Infinity));
      return { value: tries.length / first.size, students: users(passed) };
    }
    default:
      throw new RangeError(`unknown metric ${metric}`);
  }
}

/**
 * @param {{ metric: string, group_by: string, window_days: number }} recipe a valid insight
 * @param {ReturnType<import('./sample-class.mjs').sampleClass>} classroom
 */
export function computeInsight(recipe, classroom) {
  const { metric, group_by: groupBy, window_days: days } = recipe;
  const now = Date.parse(classroom.now);
  const joined = new Map(classroom.members.filter((m) => m.role === 'member' && !m.hidden).map((m) => [m.id, Date.parse(m.joined_at)]));
  const exercises = new Map(classroom.exercises.map((e) => [e.id, e]));
  const runs = classroom.runs
    .map((r) => ({ ...r, time: Date.parse(r.ran_at) }))
    .filter((r) => joined.has(r.user_id) && r.time >= joined.get(r.user_id) && exercises.has(r.exercise_id));
  const answer = (rows, hidden) => ({ unit: UNITS[metric], rows, hidden_groups: hidden, min_students: MIN_STUDENTS });

  if (groupBy === 'week') {
    const local = now + JAKARTA;
    const weekday = (new Date(local).getUTCDay() + 6) % 7;
    const thisMonday = Math.floor(local / DAY) * DAY - weekday * DAY;
    const weeks = days / 7;
    let hidden = 0;
    const rows = [];
    for (let i = weeks - 1; i >= 0; i -= 1) {
      const monday = thisMonday - i * 7 * DAY;
      const from = monday - JAKARTA;
      const found = measure(metric, runs.filter((r) => r.time >= from && r.time < from + 7 * DAY));
      const shown = found !== null && found.students >= MIN_STUDENTS;
      hidden += shown ? 0 : 1;
      rows.push({ week: new Date(monday).toISOString().slice(0, 10), value: shown ? round(found.value) : null });
    }
    return answer(rows, hidden);
  }

  const groups = new Map();
  for (const r of runs.filter((run) => run.time >= now - days * DAY)) {
    const exercise = exercises.get(r.exercise_id);
    const key = groupBy === 'category' ? exercise.lesson.category : exercise.id;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const found = [...groups].map(([key, list]) => ({ key, ...measure(metric, list) })).filter((g) => g.value !== undefined);
  const shown = found.filter((g) => g.students >= MIN_STUDENTS).map((g) => ({ key: g.key, value: round(g.value) }));
  shown.sort((a, b) => b.value - a.value || (a.key < b.key ? -1 : 1));
  const rows = shown.slice(0, MAX_GROUPS).map(({ key, value }) => {
    if (groupBy === 'category') {
      return { category: key, value };
    }
    const { order, lesson } = exercises.get(key);
    return { exercise_id: key, order, lesson, value };
  });
  return answer(rows, found.length - shown.length);
}
