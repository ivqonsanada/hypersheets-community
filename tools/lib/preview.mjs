// Draws a computed insight (compute.mjs) two ways: as text for the terminal,
// and as one HTML page that looks roughly like the card in Hyper Sheets. The
// page holds no script and loads nothing, and everything from the recipe is
// escaped. Both say that the class is made up.

const WORDS = {
  id: {
    sample: (n) => `Kelas buatan dengan ${n} murid. Angkanya bukan dari murid sungguhan.`,
    by: (login, days) => `Oleh @${login}, ${days} hari terakhir.`,
    exercise: (n) => `Latihan ${n}`,
    week: (day) => `pekan ${day}`,
    few: (min) => `kurang dari ${min} murid`,
    hidden: (n, min) => `${n} lainnya enggak ditampilkan, karena dikerjakan kurang dari ${min} murid.`,
    none: (min) => `Belum ada angka. Grafiknya muncul setelah minimal ${min} murid ikut mengerjakan.`,
    unit: { percent: 'persen', students: 'murid', runs: 'percobaan' },
  },
  en: {
    sample: (n) => `A made-up class of ${n} students. The numbers are not from real students.`,
    by: (login, days) => `By @${login}, last ${days} days.`,
    exercise: (n) => `Exercise ${n}`,
    week: (day) => `week of ${day}`,
    few: (min) => `fewer than ${min} students`,
    hidden: (n, min) => `${n} more not shown, because fewer than ${min} students did them.`,
    none: (min) => `No numbers yet. The chart appears once at least ${min} students have taken part.`,
    unit: { percent: 'percent', students: 'students', runs: 'runs' },
  },
};

export const LANGS = Object.freeze(Object.keys(WORDS));

const CATEGORIES = { html: 'HTML', css: 'CSS', javascript: 'JavaScript' };
const MONTHS = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

/** What both drawings need: the rows with their names and values in words, and how long each bar is (0 to 1). */
function view(recipe, result, students, lang) {
  const w = WORDS[lang];
  const values = result.rows.map((r) => r.value).filter((v) => v !== null);
  const top = result.unit === 'percent' ? 100 : Math.max(1, ...values);
  const number = (v) => `${lang === 'id' ? String(v).replace('.', ',') : v}${result.unit === 'percent' ? '%' : ''}`;
  const day = (ymd) => `${Number(ymd.slice(8))} ${MONTHS[lang][Number(ymd.slice(5, 7)) - 1]}`;
  return {
    title: recipe.title[lang],
    description: recipe.description[lang],
    by: w.by(recipe.author.github, recipe.window_days),
    sample: w.sample(students),
    unit: w.unit[result.unit],
    empty: values.length === 0 ? w.none(result.min_students) : null,
    hidden: recipe.group_by !== 'week' && result.hidden_groups > 0 && values.length > 0 ? w.hidden(result.hidden_groups, result.min_students) : null,
    rows: result.rows.map((r) => ({
      name: r.week ? w.week(day(r.week)) : r.category ? CATEGORIES[r.category] ?? r.category : `${r.lesson.title[lang]}, ${w.exercise(r.order)}`,
      value: r.value === null ? w.few(result.min_students) : number(r.value),
      size: r.value === null ? null : r.value / top,
    })),
  };
}

const BAR = 30;

export function previewText(recipe, result, { students, lang = 'id' }) {
  const v = view(recipe, result, students, lang);
  const wide = Math.max(0, ...v.rows.map((r) => Array.from(r.name).length));
  const lines = v.empty ? [v.empty] : v.rows.map((r) => {
    const bar = r.size === null ? '' : '#'.repeat(Math.round(r.size * BAR));
    return `${r.name}${' '.repeat(wide - Array.from(r.name).length)}  ${bar.padEnd(BAR, '.')}  ${r.value}`;
  });
  return [v.title, v.description, v.by, '', `(${v.unit})`, ...lines, ...(v.hidden ? [v.hidden] : []), '', v.sample].join('\n');
}

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
:root{color-scheme:light dark;--ground:#fdf9f3;--card:#fffefb;--line:#e4dcd0;--ink:#171f36;--soft:#5b6377;--track:#d8cdbd}
@media (prefers-color-scheme:dark){:root{--ground:#0c1322;--card:#192335;--line:#2f3b4f;--ink:#f4f0e6;--soft:#a2abbc;--track:#3c485e}}
body{margin:0;padding:24px 16px;background:var(--ground);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:640px;margin:auto}
article{padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
h1{margin:0;font-size:18px}
p{margin:4px 0;overflow-wrap:anywhere}
small,.sample{color:var(--soft);font-size:13.5px}
.sample{margin:0 0 12px}
ol{display:grid;gap:12px;margin:16px 0 8px;padding:0;list-style:none}
li{display:grid;grid-template-columns:1fr auto;gap:4px 16px}
li i{grid-column:1/-1;height:6px;border-radius:3px;background:var(--track);overflow:hidden}
li i::before{content:"";display:block;width:var(--v);height:100%;background:var(--soft)}
svg{display:block;width:100%;height:140px;margin-top:16px;border-bottom:1px solid var(--line);overflow:visible}
path{fill:none;stroke:var(--soft);stroke-width:2;vector-effect:non-scaling-stroke}
`;

/** The weeks as one line, broken where a week has no value. The list under it holds the numbers. */
function line(rows) {
  const x = (i) => (((i + 0.5) / rows.length) * 100).toFixed(2);
  const y = (size) => (100 - size * 100).toFixed(2);
  // A week with a gap on both sides is a short dash, or it would not show.
  const d = rows.map((r, i) => {
    if (r.size === null) {
      return '';
    }
    const before = i > 0 && rows[i - 1].size !== null;
    const after = i < rows.length - 1 && rows[i + 1].size !== null;
    return `${before ? 'L' : 'M'}${x(i)} ${y(r.size)}${before || after ? '' : 'h1'}`;
  }).join('');
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

export function previewHtml(recipe, result, { students, lang = 'id' }) {
  const v = view(recipe, result, students, lang);
  const rows = v.rows.map((r) => `<li><span>${escape(r.name)}</span><b>${escape(r.value)}</b>${recipe.chart === 'line' || r.size === null ? '' : `<i style="--v:${(r.size * 100).toFixed(1)}%"></i>`}</li>`).join('\n');
  const chart = v.empty ? `<p>${escape(v.empty)}</p>` : `${recipe.chart === 'line' ? line(v.rows) : ''}<ol>\n${rows}\n</ol>`;
  return `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escape(v.title)}</title>
<style>${STYLE}</style>
<main>
<p class="sample">${escape(v.sample)}</p>
<article>
<h1>${escape(v.title)}</h1>
<p>${escape(v.description)}</p>
<small>${escape(v.by)}</small>
${chart}
${v.hidden ? `<small>${escape(v.hidden)}</small>` : ''}
</article>
</main>
</html>
`;
}
