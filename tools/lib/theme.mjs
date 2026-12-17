// Validate a theme.json against schema 1 (MODS-PLAN section 10).
// Returns a list of errors, each { code, path, message }; an empty list means valid.
// The codes are stable: the tests, the CI output and the docs rely on them.
//
// Codes:
//   FILE_TOO_LARGE, JSON_ENCODING, JSON_PARSE, JSON_DUPLICATE_KEY, JSON_NUMBER  (reading the file)
//   TYPE            a value has the wrong JSON type
//   KEY_UNKNOWN     a key the schema does not allow
//   KEY_MISSING     a required key is absent
//   SCHEMA_VERSION  `schema` is not 1
//   SLUG_FORMAT     slug fails ^[a-z0-9]+(-[a-z0-9]+)*$ or is not 3 to 40 characters
//   SLUG_FOLDER     slug differs from the folder name
//   TEXT_LENGTH     a title (1 to 40) or description (1 to 140) has the wrong length
//   TEXT_CHAR       a title or description holds a refused character: a control, line
//                   separator, format (\p{Cf}: zero-width space, soft hyphen, tag, byte order
//                   mark, direction; U+200C and U+200D are allowed) or private-use (\p{Co})
//                   character, or < > ` \
//   TEXT_URL        a title or description holds "://" or "www." (matched on its NFKC form
//                   without U+200C and U+200D, as are the three codes below)
//   TEXT_EMAIL      a title or description holds an email address (logo@2x.png is a file name)
//   TEXT_DIGITS     a title or description holds 10 or more digits, next to each other or
//                   joined only by spaces, . - + ( )
//   TEXT_INVITE     a title or description names a chat invite host
//   TEXT_WORD       title.id or description.id holds gak, nggak or pengin as a word
//   AUTHOR_LOGIN    author.github is not a GitHub login
//   LICENSE         license is not exactly CC-BY-4.0
//   COLOR_FORMAT    a colour is not a lowercase #rrggbb
//   CONTRAST        a pair falls under its floor
//   COLOR_HUE       live is not red (hue 330 to 30 degrees) or pass is not green (90 to 180)
//
// The text rules are the packs' (text.mjs), by the 10.1 amendments of 2026-12-18.

import { parseJsonBytes, JsonError } from './json-strict.mjs';
import { CONTRAST_RULES, HUE_RULES, contrastRatio, hue, hueInRange, showRatio } from './contrast.mjs';
import { TEXT_CONTROL, TEXT_MARKUP, TEXT_WORD, codePoint, contactFindings, contactMessage } from './text.mjs';

export { TEXT_URL } from './text.mjs';

export const TOKEN_KEYS = Object.freeze([
  'ground', 'bg', 'surface', 'raised', 'line', 'line-strong',
  'f1', 'f2', 'f3', 'f4', 'accent', 'accent-text',
  'coin', 'coin-hi', 'live', 'pass', 'blue', 'blue-face',
  'push-face', 'push-edge', 'field-edge',
]);
export const MODES = Object.freeze(['light', 'dark']);
export const ROOT_KEYS = Object.freeze(['schema', 'slug', 'title', 'description', 'author', 'license', 'light', 'dark']);
const REQUIRED_ROOT_KEYS = ROOT_KEYS.filter((k) => k !== 'description');
const TEXT_KEYS = Object.freeze(['id', 'en']);

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_MIN = 3;
export const SLUG_MAX = 40;
export const LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
export const HEX_PATTERN = /^#[0-9a-f]{6}$/;
export const LICENSE_ID = 'CC-BY-4.0';
export const TITLE_MAX = 40;
export const DESCRIPTION_MAX = 140;

// Refused in titles and descriptions: everything TEXT_CONTROL refuses (controls,
// line separators, format and private-use characters, which can make
// "oleh @login" read as something else or hide a link), and < > ` \.
export const TEXT_REFUSED = new RegExp(`${TEXT_CONTROL.source}|${TEXT_MARKUP.source}`, 'u');

// Values from the file are quoted and cut short in messages, so a newline or a
// very long string cannot spill into CI logs as a line of its own.
const show = (v) => JSON.stringify(typeof v === 'string' && v.length > 60 ? `${v.slice(0, 60)}...` : v);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/**
 * @param {unknown} theme a parsed theme.json
 * @param {{ folder?: string }} [options] the folder the file sits in; when given, the slug must equal it
 */
export function validateTheme(theme, options = {}) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });

  if (!isObject(theme)) {
    add('TYPE', '', `the file must hold an object, found ${typeName(theme)}`);
    return errors;
  }

  const exactKeys = (obj, path, allowed, required) => {
    for (const key of Object.keys(obj)) {
      if (!allowed.includes(key)) {
        const name = /^[A-Za-z0-9_-]{1,40}$/.test(key) ? key : show(key);
        add('KEY_UNKNOWN', path ? `${path}.${name}` : name, `unknown key ${show(key)}`);
      }
    }
    for (const key of required) {
      if (!Object.hasOwn(obj, key)) {
        add('KEY_MISSING', path ? `${path}.${key}` : key, `missing key "${key}"`);
      }
    }
  };

  const expectObject = (value, path) => {
    if (!isObject(value)) {
      add('TYPE', path, `${path} must be an object, found ${typeName(value)}`);
      return false;
    }
    return true;
  };

  const expectString = (value, path) => {
    if (typeof value !== 'string') {
      add('TYPE', path, `${path} must be a string, found ${typeName(value)}`);
      return false;
    }
    return true;
  };

  exactKeys(theme, '', ROOT_KEYS, REQUIRED_ROOT_KEYS);

  if (Object.hasOwn(theme, 'schema') && theme.schema !== 1) {
    add(typeof theme.schema === 'number' ? 'SCHEMA_VERSION' : 'TYPE', 'schema', `schema must be the number 1, found ${show(theme.schema)}`);
  }

  if (Object.hasOwn(theme, 'slug') && expectString(theme.slug, 'slug')) {
    const length = Array.from(theme.slug).length;
    if (!SLUG_PATTERN.test(theme.slug) || length < SLUG_MIN || length > SLUG_MAX) {
      add('SLUG_FORMAT', 'slug', `slug ${show(theme.slug)} must be lowercase letters and digits joined by single hyphens, ${SLUG_MIN} to ${SLUG_MAX} characters`);
    } else if (options.folder !== undefined && theme.slug !== options.folder) {
      add('SLUG_FOLDER', 'slug', `slug ${show(theme.slug)} must equal its folder name ${show(options.folder)}`);
    }
  }

  for (const [field, max] of [['title', TITLE_MAX], ['description', DESCRIPTION_MAX]]) {
    if (!Object.hasOwn(theme, field) || !expectObject(theme[field], field)) {
      continue;
    }
    exactKeys(theme[field], field, TEXT_KEYS, TEXT_KEYS);
    for (const lang of TEXT_KEYS) {
      const path = `${field}.${lang}`;
      const value = theme[field][lang];
      if (!Object.hasOwn(theme[field], lang) || !expectString(value, path)) {
        continue;
      }
      const length = Array.from(value).length;
      if (length < 1 || length > max) {
        add('TEXT_LENGTH', path, `${path} must be 1 to ${max} characters, found ${length}`);
      }
      const refused = TEXT_REFUSED.exec(value);
      if (refused) {
        add('TEXT_CHAR', path, `${path} holds a refused character (${codePoint(refused[0])}); control, invisible (format) and private-use characters, < > \` and \\ are not allowed`);
      }
      for (const finding of contactFindings(value)) {
        add(finding.code, path, contactMessage(finding, path, show));
      }
      if (lang === 'id') {
        const word = TEXT_WORD.exec(value);
        if (word) {
          add('TEXT_WORD', path, `${path} uses ${show(word[0])}; learner Indonesian writes "enggak" and "ingin"`);
        }
      }
    }
  }

  if (Object.hasOwn(theme, 'author') && expectObject(theme.author, 'author')) {
    exactKeys(theme.author, 'author', ['github'], ['github']);
    if (Object.hasOwn(theme.author, 'github') && expectString(theme.author.github, 'author.github') && !LOGIN_PATTERN.test(theme.author.github)) {
      add('AUTHOR_LOGIN', 'author.github', `${show(theme.author.github)} is not a GitHub login`);
    }
  }

  if (Object.hasOwn(theme, 'license') && expectString(theme.license, 'license') && theme.license !== LICENSE_ID) {
    add('LICENSE', 'license', `license must be exactly "${LICENSE_ID}", found ${show(theme.license)}`);
  }

  for (const mode of MODES) {
    if (!Object.hasOwn(theme, mode) || !expectObject(theme[mode], mode)) {
      continue;
    }
    const tokens = theme[mode];
    exactKeys(tokens, mode, TOKEN_KEYS, TOKEN_KEYS);
    const good = new Map();
    for (const key of TOKEN_KEYS) {
      if (!Object.hasOwn(tokens, key)) {
        continue;
      }
      const path = `${mode}.${key}`;
      if (!expectString(tokens[key], path)) {
        continue;
      }
      if (HEX_PATTERN.test(tokens[key])) {
        good.set(key, tokens[key]);
      } else {
        add('COLOR_FORMAT', path, `${path} must be a lowercase #rrggbb colour, found ${show(tokens[key])}`);
      }
    }
    // Contrast only between colours that are themselves valid.
    const colour = (name) => (name.startsWith('#') ? name : good.get(name));
    for (const rule of CONTRAST_RULES) {
      for (const fg of rule.fg) {
        for (const on of rule.on) {
          const a = colour(fg);
          const b = colour(on);
          if (a === undefined || b === undefined) {
            continue;
          }
          const ratio = contrastRatio(a, b);
          if (ratio < rule.floor) {
            const label = fg.startsWith('#') ? fg : `${fg} ${a}`;
            add('CONTRAST', `${mode}.${fg.startsWith('#') ? on : fg}`, `${mode}: ${label} on ${on} ${b} is ${showRatio(ratio)}:1, needs ${rule.floor}:1`);
            Object.assign(errors[errors.length - 1], { mode, fg, on, ratio, floor: rule.floor });
          }
        }
      }
    }
    // Right and wrong keep their colours, so a wrong answer never looks right.
    for (const rule of HUE_RULES) {
      const value = good.get(rule.token);
      if (value === undefined) {
        continue;
      }
      const h = hue(value);
      if (!hueInRange(h, rule.from, rule.to)) {
        const shown = h === null ? 'grey (no hue)' : `hue ${h.toFixed(1)} degrees`;
        add('COLOR_HUE', `${mode}.${rule.token}`, `${mode}: ${rule.token} ${value} is ${shown}; ${rule.token} must stay ${rule.name}, hue ${rule.from} to ${rule.to} degrees`);
        Object.assign(errors[errors.length - 1], { mode, token: rule.token, hue: h });
      }
    }
  }

  return errors;
}

/**
 * Read and validate theme bytes.
 * @param {Uint8Array} bytes
 * @param {{ folder?: string }} [options]
 * @returns {{ theme: unknown, errors: Array<{code: string, path: string, message: string}> }}
 */
export function validateThemeBytes(bytes, options = {}) {
  let theme;
  try {
    theme = parseJsonBytes(bytes);
  } catch (err) {
    if (err instanceof JsonError) {
      return { theme: undefined, errors: [{ code: err.code, path: '', message: err.message }] };
    }
    throw err;
  }
  return { theme, errors: validateTheme(theme, options) };
}
