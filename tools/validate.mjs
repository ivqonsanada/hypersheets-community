#!/usr/bin/env node
// Validate theme files: `node tools/validate.mjs themes/<slug>/theme.json [...]`
// The folder a file sits in must equal its slug. Prints the slug and content
// hash of each valid theme, or each error with its code. Exit code 1 on any error.

import { lstatSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { validateThemeBytes } from './lib/theme.mjs';
import { contentHash } from './lib/canonical.mjs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node tools/validate.mjs <themes/slug/theme.json> [...]');
  process.exit(2);
}

let failed = false;
for (const file of files) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) {
    failed = true;
    console.error(`FAIL ${file}\n  NOT_A_FILE: missing, a folder or a symbolic link`);
    continue;
  }
  const folder = basename(dirname(resolve(file)));
  const { theme, errors } = validateThemeBytes(readFileSync(file), { folder });
  if (errors.length > 0) {
    failed = true;
    console.error(`FAIL ${file}`);
    for (const e of errors) {
      console.error(`  ${e.code}${e.path ? ` ${e.path}` : ''}: ${e.message}`);
    }
    continue;
  }
  console.log(`ok   ${theme.slug} ${contentHash(theme)}  ${file}`);
}
process.exit(failed ? 1 : 0);
