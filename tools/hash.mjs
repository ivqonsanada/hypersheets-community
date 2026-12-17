#!/usr/bin/env node
// Print the content hash of each theme or pack file given:
//   node tools/hash.mjs path/to/theme.json path/to/pack.json ...
// It hashes what it can parse and does not validate; run tools/validate.mjs for that.
// A file named pack.json may be up to 64 KiB, any other up to the theme limit.

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseJsonBytes } from './lib/json-strict.mjs';
import { PACK_MAX_BYTES } from './lib/pack.mjs';
import { contentHash } from './lib/canonical.mjs';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node tools/hash.mjs <theme.json | pack.json> [...]');
  process.exit(2);
}
let failed = false;
for (const file of files) {
  try {
    const options = basename(file) === 'pack.json' ? { maxBytes: PACK_MAX_BYTES } : {};
    console.log(`${contentHash(parseJsonBytes(readFileSync(file), options))}  ${file}`);
  } catch (err) {
    failed = true;
    console.error(`${file}: ${err.code ?? 'ERROR'} ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
