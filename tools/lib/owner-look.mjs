// The owner-look list (MODS-PLAN 10.1 and 11.2, amendment 7): words and names
// a person might use to move a learner to another app. Advisory only: CI lists
// them in the step summary for the owner to read, and never refuses a PR for one.
//
// Matched on the same copy the refused patterns read (NFKC, without U+200C and
// U+200D), so full-width letters are listed too.

import { matchCopy } from './text.mjs';

/** Social host names, as whole names: "m.facebook.com" is listed, "fax.com" is not. */
export const LOOK_HOST = /(?<![\p{L}\p{N}_-])(?:linktr\.ee|instagram\.com|tiktok\.com|x\.com|facebook\.com|youtube\.com|line\.me)(?![\p{L}\p{N}_-])/giu;
/** An @handle: an @ not inside a word or an address, then letters, digits, _ and inner dots. */
export const LOOK_HANDLE = /(?<![\p{L}\p{N}_.@])@[\p{L}\p{N}_](?:[\p{L}\p{N}_.]*[\p{L}\p{N}_])?/gu;
/**
 * These words, whole, in any letter case. A hyphen joins words here, so the
 * kind name "click-the-line" and an id like "wa-1" are not listed.
 */
export const LOOK_WORD = /(?<![\p{L}\p{N}_-])(?:dm|ig|wa|line|discord|telegram)(?![\p{L}\p{N}_-])/giu;

const KINDS = [['host', LOOK_HOST], ['handle', LOOK_HANDLE], ['word', LOOK_WORD]];

const keyName = (key) => (/^[A-Za-z0-9_-]{1,40}$/.test(key) ? key : JSON.stringify(key));
const join = (path, key) => (path ? `${path}.${keyName(key)}` : keyName(key));

/**
 * Every owner-look match in a parsed theme or pack, in file order.
 * @param {unknown} value
 * @returns {Array<{ path: string, kind: 'host' | 'handle' | 'word', found: string }>}
 */
export function ownerLook(value) {
  const found = [];
  const walk = (v, path) => {
    if (typeof v === 'string') {
      const nfkc = matchCopy(v);
      for (const [kind, pattern] of KINDS) {
        for (const [match] of nfkc.matchAll(pattern)) {
          found.push({ path, kind, found: match });
        }
      }
    } else if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (v !== null && typeof v === 'object') {
      for (const key of Object.keys(v)) {
        walk(v[key], join(path, key));
      }
    }
  };
  walk(value, '');
  return found;
}
