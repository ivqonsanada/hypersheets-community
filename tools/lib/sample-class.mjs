// A made-up class for trying insight recipes. Nobody in it is real: a seeded
// generator writes every run, so the class is the same on every computer and
// every day, and no number in it says anything about real learners.
//
// It holds what the server holds about exercise runs, and the cases a recipe
// meets in a real class: exercises few students reached, a quiet exam week,
// students who joined late, a teacher who tried the exercises too, and a
// hidden member. Times are ISO-8601 in UTC; the class lives in Jakarta (UTC+7).

/** "Now" in the made-up class: Wednesday 16 December 2026, 15:00 in Jakarta. */
export const SAMPLE_NOW = '2026-12-16T08:00:00.000Z';
export const SAMPLE_STUDENTS = 30;
export const STUDENTS_MIN = 1;
export const STUDENTS_MAX = 200;

const DAY = 86_400_000;
const WEEKS = 14;
const EXAM_WEEK = 7;

/** Lessons in teaching order; `hard` is how hard each exercise is, 0 to 1. */
const LESSONS = [
  { slug: 'kerangka-html', category: 'html', title: { id: 'Kerangka halaman', en: 'Page skeleton' }, hard: [0.05, 0.2] },
  { slug: 'tautan-gambar', category: 'html', title: { id: 'Tautan dan gambar', en: 'Links and images' }, hard: [0.15, 0.3] },
  { slug: 'formulir', category: 'html', title: { id: 'Formulir', en: 'Forms' }, hard: [0.35, 0.5] },
  { slug: 'selektor', category: 'css', title: { id: 'Selektor', en: 'Selectors' }, hard: [0.25, 0.55] },
  { slug: 'model-kotak', category: 'css', title: { id: 'Model kotak', en: 'The box model' }, hard: [0.4, 0.6] },
  { slug: 'flexbox', category: 'css', title: { id: 'Flexbox', en: 'Flexbox' }, hard: [0.45, 0.85] },
  { slug: 'variabel', category: 'javascript', title: { id: 'Variabel', en: 'Variables' }, hard: [0.2, 0.35] },
  { slug: 'perulangan', category: 'javascript', title: { id: 'Perulangan', en: 'Loops' }, hard: [0.6, 0.9] },
  { slug: 'fungsi', category: 'javascript', title: { id: 'Fungsi', en: 'Functions' }, hard: [0.55, 0.8] },
];

/** mulberry32: whole-number arithmetic only, so every machine draws the same numbers. */
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * @param {{ students?: number, seed?: number }} [options]
 * @returns {{
 *   now: string,
 *   members: Array<{ id: number, name: string, role: 'member' | 'owner', hidden: boolean, joined_at: string }>,
 *   exercises: Array<{ id: number, order: number, lesson: { slug: string, category: string, title: { id: string, en: string } } }>,
 *   runs: Array<{ user_id: number, exercise_id: number, ran_at: string, passed: boolean }>,
 * }}
 */
export function sampleClass({ students = SAMPLE_STUDENTS, seed = 1 } = {}) {
  if (!Number.isInteger(students) || students < STUDENTS_MIN || students > STUDENTS_MAX) {
    throw new RangeError(`students must be a whole number from ${STUDENTS_MIN} to ${STUDENTS_MAX}`);
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('seed must be a whole number from 0 to 4294967295');
  }
  const random = randomFrom(seed);
  const now = Date.parse(SAMPLE_NOW);
  // Monday of this week in Jakarta is two days back; the first week starts at 00:00 there.
  const firstMonday = now - 2 * DAY - 15 * 3_600_000 - (WEEKS - 1) * 7 * DAY;

  let id = 0;
  const exercises = LESSONS.flatMap((lesson) => lesson.hard.map((hard, i) => {
    id += 1;
    return { id, order: i + 1, hard, lesson: { slug: lesson.slug, category: lesson.category, title: lesson.title } };
  }));

  const members = [];
  const runs = [];
  const add = (name, role, hidden) => {
    const member = { id: members.length + 1, name, role, hidden };
    // One in ten joins four weeks in, after trying exercises alone: those runs are not the class's.
    const late = role === 'member' && !hidden && member.id % 10 === 0;
    member.joined_at = new Date(firstMonday + (late ? 4 * 7 * DAY : 0)).toISOString();
    members.push(member);

    const skill = random();
    const pace = 0.45 + random() * 0.5;
    let next = 0;
    for (let week = 0; week < WEEKS; week += 1) {
      const shows = random() < (week === EXAM_WEEK ? 0.15 : pace);
      const today = Math.floor(random() * (week === WEEKS - 1 ? 2 : 6));
      let at = firstMonday + (week * 7 + today) * DAY + (8 + Math.floor(random() * 12)) * 3_600_000;
      const count = 1 + Math.floor(random() * 2.4);
      if (!shows) {
        continue;
      }
      for (let n = 0; n < count && next < exercises.length; n += 1) {
        const exercise = exercises[next];
        const chance = Math.min(0.95, Math.max(0.1, 0.55 + skill * 0.4 - exercise.hard * 0.55));
        const patience = 2 + Math.floor(random() * 6);
        let passed = false;
        for (let run = 0; run < patience && !passed; run += 1) {
          passed = random() < chance;
          at += 60_000 + Math.floor(random() * 420_000);
          runs.push({ user_id: member.id, exercise_id: exercise.id, ran_at: new Date(at).toISOString(), passed });
        }
        // Who gives up mostly comes back to it; some move on.
        if (passed || random() < 0.4) {
          next += 1;
        }
      }
    }
  };
  for (let n = 1; n <= students; n += 1) {
    add(`murid-${String(n).padStart(2, '0')}`, 'member', false);
  }
  add('pengajar', 'owner', false);
  add('murid-tersembunyi', 'member', true);

  return { now: SAMPLE_NOW, members, exercises: exercises.map(({ hard, ...exercise }) => exercise), runs };
}
