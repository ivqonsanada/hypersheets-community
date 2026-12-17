// Canonical JSON and the content hash (MODS-PLAN section 10, "Content hash").
//
// Object keys sorted by Unicode code point at every level, no whitespace,
// UTF-8, `/` and non-ASCII written as they are. This is what PHP writes with
// JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE, including its one quirk:
// without JSON_UNESCAPED_LINE_TERMINATORS PHP still escapes U+2028 and U+2029,
// so this writer does too. The hash is only defined for valid themes, which
// never hold an empty object (PHP would write it as []), floats or null.

import { createHash } from 'node:crypto';

/** Compare two strings by code point, the order PHP's byte-wise sort gives for UTF-8. */
export function compareCodePoints(a, b) {
  const x = Array.from(a);
  const y = Array.from(b);
  const n = Math.min(x.length, y.length);
  for (let k = 0; k < n; k++) {
    const d = x[k].codePointAt(0) - y[k].codePointAt(0);
    if (d !== 0) {
      return d;
    }
  }
  return x.length - y.length;
}

function writeString(s) {
  return JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** @param {unknown} value */
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new TypeError('canonical JSON here holds integers only');
    }
    return String(value);
  }
  if (typeof value === 'string') {
    return writeString(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort(compareCodePoints);
    return `{${keys.map((k) => `${writeString(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  throw new TypeError(`cannot write ${typeof value} as JSON`);
}

/** sha256, lowercase hex, of the canonical JSON of a parsed theme. */
export function contentHash(value) {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');
}
