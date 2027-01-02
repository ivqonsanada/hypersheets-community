// Validate an insight.json against schema 1.
// An insight is a recipe, never code: it names one of the metrics Hyper Sheets
// computes itself, how to group it, over how many days, and how to draw it.
// Returns a list of errors, each { code, path, message }; an empty list means valid.
// The codes are stable: the tests, the CI output, the docs and the API's
// InsightManifest rely on them.
//
// Codes:
//   FILE_TOO_LARGE, JSON_ENCODING, JSON_PARSE, JSON_DUPLICATE_KEY, JSON_NUMBER  (reading the file, 8 KiB)
//   TYPE            a value has the wrong JSON type
//   KEY_UNKNOWN     a key the schema does not allow
//   KEY_MISSING     a required key is absent
//   SCHEMA_VERSION  `schema` is not 1
//   SLUG_FORMAT, SLUG_FOLDER, AUTHOR_LOGIN, LICENSE  as for packs
//   TEXT_LENGTH, TEXT_CHAR, TEXT_URL, TEXT_EMAIL, TEXT_DIGITS, TEXT_INVITE, TEXT_WORD  as for packs (title 40, description 200)
//   METRIC          metric is not one of METRICS
//   GROUP_BY        group_by is not one of GROUPS
//   WINDOW          window_days is not one of WINDOWS
//   CHART           chart is not one of CHARTS, or is `line` without group_by `week`

import { parseJsonBytes, JsonError } from './json-strict.mjs';
import { LICENSE_ID, LOGIN_PATTERN, SLUG_MAX, SLUG_MIN, SLUG_PATTERN } from './theme.mjs';
import { TEXT_CONTROL, TEXT_MARKUP, TEXT_WORD, codePoint, contactFindings, contactMessage } from './text.mjs';

export const INSIGHT_MAX_BYTES = 8 * 1024;
export const ROOT_KEYS = Object.freeze(['schema', 'slug', 'title', 'description', 'author', 'license', 'metric', 'group_by', 'window_days', 'chart']);
export const METRICS = Object.freeze(['runs', 'active_students', 'fail_rate', 'pass_share', 'tries_to_pass']);
export const GROUPS = Object.freeze(['exercise', 'category', 'week']);
export const WINDOWS = Object.freeze([7, 14, 28, 84]);
export const CHARTS = Object.freeze(['bar', 'line']);
export const TITLE_MAX = 40;
export const DESCRIPTION_MAX = 200;

export const INSIGHT_ERROR_CODES = Object.freeze([
  'FILE_TOO_LARGE', 'JSON_ENCODING', 'JSON_PARSE', 'JSON_DUPLICATE_KEY', 'JSON_NUMBER',
  'TYPE', 'KEY_UNKNOWN', 'KEY_MISSING', 'SCHEMA_VERSION',
  'SLUG_FORMAT', 'SLUG_FOLDER', 'AUTHOR_LOGIN', 'LICENSE',
  'TEXT_LENGTH', 'TEXT_CHAR', 'TEXT_URL', 'TEXT_EMAIL', 'TEXT_DIGITS', 'TEXT_INVITE', 'TEXT_WORD',
  'METRIC', 'GROUP_BY', 'WINDOW', 'CHART',
]);

const show = (v) => JSON.stringify(typeof v === 'string' && v.length > 60 ? `${v.slice(0, 60)}...` : v);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const keyName = (key) => (/^[A-Za-z0-9_-]{1,40}$/.test(key) ? key : show(key));
const join = (path, key) => (path ? `${path}.${keyName(key)}` : keyName(key));

/**
 * @param {unknown} insight a parsed insight.json
 * @param {{ folder?: string }} [options] the folder the file sits in; when given, the slug must equal it
 */
export function validateInsight(insight, options = {}) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });

  if (!isObject(insight)) {
    add('TYPE', '', `the file must hold an object, found ${typeName(insight)}`);
    return errors;
  }

  const exactKeys = (obj, path, keys) => {
    for (const key of Object.keys(obj)) {
      if (!keys.includes(key)) {
        add('KEY_UNKNOWN', join(path, key), `unknown key ${show(key)}`);
      }
    }
    for (const key of keys) {
      if (!Object.hasOwn(obj, key)) {
        add('KEY_MISSING', join(path, key), `missing key "${key}"`);
      }
    }
  };
  /** The value at a key when it is there and has the type; a wrong type is an error. */
  const typed = (obj, key, type, path = key) => {
    if (!Object.hasOwn(obj, key)) {
      return undefined;
    }
    const ok = type === 'object' ? isObject(obj[key]) : typeof obj[key] === type;
    if (!ok) {
      add('TYPE', path, `${path} must be ${type === 'object' ? 'an object' : `a ${type}`}, found ${typeName(obj[key])}`);
      return undefined;
    }
    return obj[key];
  };

  exactKeys(insight, '', ROOT_KEYS);

  const schema = typed(insight, 'schema', 'number');
  if (schema !== undefined && schema !== 1) {
    add('SCHEMA_VERSION', 'schema', `schema must be the number 1, found ${show(schema)}`);
  }

  const slug = typed(insight, 'slug', 'string');
  if (slug !== undefined) {
    if (!SLUG_PATTERN.test(slug) || slug.length < SLUG_MIN || slug.length > SLUG_MAX) {
      add('SLUG_FORMAT', 'slug', `slug ${show(slug)} must be lowercase letters and digits joined by single hyphens, ${SLUG_MIN} to ${SLUG_MAX} characters`);
    } else if (options.folder !== undefined && slug !== options.folder) {
      add('SLUG_FOLDER', 'slug', `slug ${show(slug)} must equal its folder name ${show(options.folder)}`);
    }
  }

  for (const [field, max] of [['title', TITLE_MAX], ['description', DESCRIPTION_MAX]]) {
    const pair = typed(insight, field, 'object');
    if (pair === undefined) {
      continue;
    }
    exactKeys(pair, field, ['id', 'en']);
    for (const lang of ['id', 'en']) {
      const path = `${field}.${lang}`;
      const text = typed(pair, lang, 'string', path);
      if (text === undefined) {
        continue;
      }
      const length = Array.from(text).length;
      if (length < 1 || length > max) {
        add('TEXT_LENGTH', path, `${path} must be 1 to ${max} characters, found ${length}`);
      }
      const markup = TEXT_MARKUP.exec(text);
      if (markup) {
        add('TEXT_CHAR', path, `${path} holds ${show(markup[0])}; < > \` and \\ are not allowed in a title or description`);
      }
      const word = lang === 'id' ? TEXT_WORD.exec(text) : null;
      if (word) {
        add('TEXT_WORD', path, `${path} uses ${show(word[0])}; learner Indonesian writes "enggak" and "ingin"`);
      }
    }
  }

  const author = typed(insight, 'author', 'object');
  if (author !== undefined) {
    exactKeys(author, 'author', ['github']);
    const login = typed(author, 'github', 'string', 'author.github');
    if (login !== undefined && !LOGIN_PATTERN.test(login)) {
      add('AUTHOR_LOGIN', 'author.github', `${show(login)} is not a GitHub login`);
    }
  }

  const license = typed(insight, 'license', 'string');
  if (license !== undefined && license !== LICENSE_ID) {
    add('LICENSE', 'license', `license must be exactly "${LICENSE_ID}", found ${show(license)}`);
  }

  for (const [field, type, allowed, code] of [
    ['metric', 'string', METRICS, 'METRIC'],
    ['group_by', 'string', GROUPS, 'GROUP_BY'],
    ['window_days', 'number', WINDOWS, 'WINDOW'],
    ['chart', 'string', CHARTS, 'CHART'],
  ]) {
    const value = typed(insight, field, type);
    if (value !== undefined && !allowed.includes(value)) {
      add(code, field, `${field} must be one of ${allowed.join(', ')}, found ${show(value)}`);
    }
  }
  if (insight.chart === 'line' && GROUPS.includes(insight.group_by) && insight.group_by !== 'week') {
    add('CHART', 'chart', 'a line needs group_by "week"; exercises and categories have no order to join');
  }

  const walk = (value, path) => {
    if (typeof value === 'string') {
      const control = TEXT_CONTROL.exec(value);
      if (control) {
        add('TEXT_CHAR', path, `${path || 'the file'} holds a refused character (${codePoint(control[0])}); control, invisible (format), private-use and line separator characters are not allowed`);
      }
      for (const finding of contactFindings(value)) {
        add(finding.code, path, contactMessage(finding, path, show));
      }
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path}[${i}]`));
    } else if (isObject(value)) {
      for (const key of Object.keys(value)) {
        walk(value[key], join(path, key));
      }
    }
  };
  walk(insight, '');

  return errors;
}

/**
 * Read and validate insight bytes.
 * @param {Uint8Array} bytes
 * @param {{ folder?: string }} [options]
 * @returns {{ insight: unknown, errors: Array<{code: string, path: string, message: string}> }}
 */
export function validateInsightBytes(bytes, options = {}) {
  let insight;
  try {
    insight = parseJsonBytes(bytes, { maxBytes: INSIGHT_MAX_BYTES });
  } catch (err) {
    if (err instanceof JsonError) {
      return { insight: undefined, errors: [{ code: err.code, path: '', message: err.message }] };
    }
    throw err;
  }
  return { insight, errors: validateInsight(insight, options) };
}
