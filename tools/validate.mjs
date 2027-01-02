#!/usr/bin/env node
// Validate theme, pack and insight files:
//   node tools/validate.mjs themes/<slug>/theme.json packs/<slug>/pack.json insights/<slug>/insight.json [...]
// The file name picks the check (theme.json, pack.json or insight.json), and the folder a
// file sits in must equal its slug. Prints the slug and content hash of each
// valid file, or each error with its code. Exit code 1 on any error.

import { lstatSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { validateThemeBytes } from './lib/theme.mjs';
import { validatePackBytes } from './lib/pack.mjs';
import { validateInsightBytes } from './lib/insight.mjs';
import { contentHash } from './lib/canonical.mjs';

const CHECKS = {
  'theme.json': (bytes, folder) => {
    const { theme, errors } = validateThemeBytes(bytes, { folder });
    return { value: theme, errors };
  },
  'pack.json': (bytes, folder) => {
    const { pack, errors } = validatePackBytes(bytes, { folder });
    return { value: pack, errors };
  },
  'insight.json': (bytes, folder) => {
    const { insight, errors } = validateInsightBytes(bytes, { folder });
    return { value: insight, errors };
  },
};

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node tools/validate.mjs <themes/slug/theme.json | packs/slug/pack.json | insights/slug/insight.json> [...]');
  process.exit(2);
}

let failed = false;
for (const file of files) {
  const check = CHECKS[basename(file)];
  if (!check) {
    failed = true;
    console.error(`FAIL ${file}\n  FILE_NAME: the file must be named theme.json, pack.json or insight.json`);
    continue;
  }
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) {
    failed = true;
    console.error(`FAIL ${file}\n  NOT_A_FILE: missing, a folder or a symbolic link`);
    continue;
  }
  const folder = basename(dirname(resolve(file)));
  const { value, errors } = check(readFileSync(file), folder);
  if (errors.length > 0) {
    failed = true;
    console.error(`FAIL ${file}`);
    for (const e of errors) {
      console.error(`  ${e.code}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
    }
    continue;
  }
  console.log(`ok   ${value.slug} ${contentHash(value)}  ${file}`);
}
process.exit(failed ? 1 : 0);
