#!/usr/bin/env node
// Try an insight recipe on a made-up class, with no account and no real data:
//   node tools/preview.mjs insights/<slug>/insight.json
//   node tools/preview.mjs insights/<slug>/insight.json --html preview.html
// Checks the file first, as validate.mjs does, then counts the way the server
// does (lib/compute.mjs) and prints the chart.
//
//   --lang id|en       the language of the preview (id)
//   --students <n>     how many students the made-up class has (30)
//   --seed <n>         another made-up class of the same size (1)
//   --html <file>      also write the chart as a page to open in a browser
//   --json             print the numbers as the server answers them, not the chart
//
// Exit code 1 when the recipe is refused, 2 when the command is wrong.

import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { computeInsight } from './lib/compute.mjs';
import { validateInsightBytes } from './lib/insight.mjs';
import { LANGS, previewHtml, previewText } from './lib/preview.mjs';
import { SAMPLE_STUDENTS, sampleClass } from './lib/sample-class.mjs';

const USAGE = 'usage: node tools/preview.mjs <insights/slug/insight.json> [--lang id|en] [--students n] [--seed n] [--html file.html] [--json]';

function wrong(message) {
  console.error(`${message}\n${USAGE}`);
  process.exit(2);
}

let args;
let files;
try {
  ({ values: args, positionals: files } = parseArgs({
    allowPositionals: true,
    options: {
      lang: { type: 'string', default: 'id' },
      students: { type: 'string', default: String(SAMPLE_STUDENTS) },
      seed: { type: 'string', default: '1' },
      html: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  }));
} catch (e) {
  wrong(e.message);
}
const [file] = files;
if (files.length !== 1) {
  wrong('give one insight.json');
}
if (!LANGS.includes(args.lang)) {
  wrong(`--lang must be ${LANGS.join(' or ')}`);
}
// The page is never written over a file of another kind, such as the recipe itself.
if (args.html !== undefined && !/\.html$/i.test(args.html)) {
  wrong('--html needs a file name that ends in .html');
}
if (basename(file) !== 'insight.json' || !lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
  wrong(`${file} is not an insight.json`);
}

const { insight, errors } = validateInsightBytes(readFileSync(file), { folder: basename(dirname(resolve(file))) });
if (errors.length > 0) {
  console.error(`FAIL ${file}`);
  for (const e of errors) {
    console.error(`  ${e.code}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
  }
  process.exit(1);
}

const whole = (text) => (/^\d+$/.test(text) ? Number(text) : NaN);
let classroom;
try {
  classroom = sampleClass({ students: whole(args.students), seed: whole(args.seed) });
} catch (e) {
  wrong(e.message);
}
const result = computeInsight(insight, classroom);
const options = { students: whole(args.students), lang: args.lang };

console.log(args.json ? JSON.stringify(result, null, 2) : previewText(insight, result, options));
if (args.html !== undefined) {
  writeFileSync(args.html, previewHtml(insight, result, options));
  console.error(`wrote ${args.html}`);
}
