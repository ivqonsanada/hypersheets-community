// The text rules themes and packs share (MODS-PLAN sections 10, 11, 11.1 and
// the 10.1 and 11.2 amendments). The API's ThemeManifest and PackManifest and
// the app's client check mirror these patterns, so the three give the same verdicts.
//
// - TEXT_CONTROL runs on the string as it is. It refuses the C0 and C1 controls
//   and DEL, the line and paragraph separators, every format character
//   (\p{Cf}: the zero-width space, the soft hyphen, tag characters, the byte
//   order mark and the bidirectional controls) and private-use characters
//   (\p{Co}). Two format characters are allowed: the zero-width non-joiner and
//   joiner (U+200C, U+200D), which Persian and Indic writing and joined emoji
//   need. Unassigned code points (\p{Cn}) are not refused: each engine's
//   Unicode version differs, so the three checkers would disagree.
// - TEXT_URL, TEXT_EMAIL, TEXT_DIGITS and TEXT_INVITE run on a copy that is
//   NFKC-normalised and then has U+200C and U+200D removed, so full-width
//   "ｈｔｔｐｓ：／／" reads as "https://" and "wa\u200d.me" as "wa.me". The stored
//   text is never changed.
// - TEXT_WORD runs on the string as it is, on Indonesian strings only.

export const TEXT_CONTROL = /(?![\u200c\u200d])[\u0000-\u001f\u007f-\u009f\u2028\u2029\p{Cf}\p{Co}]/u;
/** The allowed joiners, removed from the copy the link, email, digit and invite patterns read. */
export const JOINERS = /[\u200c\u200d]/gu;

/** The copy the link, email, digit and invite patterns read: NFKC, then without U+200C and U+200D. */
export const matchCopy = (value) => value.normalize('NFKC').replace(JOINERS, '');
export const TEXT_MARKUP = /[<>`\\]/;
export const TEXT_URL = /:\/\/|www\./i;
export const TEXT_EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// A match whose last part is one of these (any letter case) is a file name, not an address.
export const EMAIL_NOT_EXTENSIONS = Object.freeze(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif', 'ico', 'js', 'mjs', 'ts', 'css', 'html', 'json', 'md', 'txt', 'pdf', 'zip']);
// 10 or more digits, next to each other or joined only by spaces, . - + ( ):
// "0812 3456 7890" and "+62-812-3456-7890" are phone numbers; "192.0.2.1" is not.
export const TEXT_DIGITS = /\p{Nd}(?:[ .()+-]*\p{Nd}){9,}/u;
// A host counts only as a whole name: "t.me" is refused, "git.merge" is not.
export const TEXT_INVITE = /(?<![\p{L}\p{N}_-])(?:chat\.whatsapp\.com|wa\.me|t\.me|discord\.gg|discord\.com\/invite)(?![\p{L}\p{N}_-])/iu;
// As whole words: "enggak" holds "gak" but is the right word, so it passes.
export const TEXT_WORD = /(?<![\p{L}\p{N}_])(?:gak|nggak|pengin)(?![\p{L}\p{N}_])/iu;

/** True when the string holds an email address: a TEXT_EMAIL match whose last part is not a file extension. */
export function hasEmail(value) {
  for (const [match] of value.matchAll(TEXT_EMAIL)) {
    const last = match.slice(match.lastIndexOf('.') + 1).toLowerCase();
    if (!EMAIL_NOT_EXTENSIONS.includes(last)) {
      return true;
    }
  }
  return false;
}

export const codePoint = (s) => `U+${s.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * The link, email, digit and invite findings for one string, matched on its
 * matchCopy. Each finding is { code, found? }, in this fixed order.
 * @param {string} value
 * @returns {Array<{ code: 'TEXT_URL' | 'TEXT_EMAIL' | 'TEXT_DIGITS' | 'TEXT_INVITE', found?: string }>}
 */
export function contactFindings(value) {
  const nfkc = matchCopy(value);
  const found = [];
  if (TEXT_URL.test(nfkc)) {
    found.push({ code: 'TEXT_URL' });
  }
  if (hasEmail(nfkc)) {
    found.push({ code: 'TEXT_EMAIL' });
  }
  if (TEXT_DIGITS.test(nfkc)) {
    found.push({ code: 'TEXT_DIGITS' });
  }
  const invite = TEXT_INVITE.exec(nfkc);
  if (invite) {
    found.push({ code: 'TEXT_INVITE', found: invite[0] });
  }
  return found;
}

/** The message for each contactFindings code, given the path and a quoting function. */
export function contactMessage(finding, path, show) {
  switch (finding.code) {
    case 'TEXT_URL':
      return `${path} must not hold a link ("://" or "www.")`;
    case 'TEXT_EMAIL':
      return `${path} must not hold an email address`;
    case 'TEXT_DIGITS':
      return `${path} must not hold a run of 10 or more digits (spaces, dots, dashes, plus signs and brackets between them count as one run)`;
    default:
      return `${path} names a chat invite host (${show(finding.found)})`;
  }
}
