#!/usr/bin/env node
// Print the content hash of each theme file given: `node tools/hash.mjs path/to/theme.json ...`
// It hashes what it can parse and does not validate; run tools/validate.mjs for that.

import { readFileSync } from 'node:fs';
import { parseJsonBytes } from './lib/json-strict.mjs';
import { contentHash } from './lib/canonical.mjs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node tools/hash.mjs <theme.json> [...]');
  process.exit(2);
}
let failed = false;
for (const file of files) {
  try {
    console.log(`${contentHash(parseJsonBytes(readFileSync(file)))}  ${file}`);
  } catch (err) {
    failed = true;
    console.error(`${file}: ${err.code ?? 'ERROR'} ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
