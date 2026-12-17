// Validate a pack.json against schema 1 (MODS-PLAN section 11).
// Returns a list of errors, each { code, path, message }; an empty list means valid.
// The codes are stable: the tests, the CI output, the docs, the API's
// PackManifest and the app's client check rely on them.
//
// Codes:
//   FILE_TOO_LARGE, JSON_ENCODING, JSON_PARSE, JSON_DUPLICATE_KEY, JSON_NUMBER  (reading the file, 64 KiB)
//   TYPE            a value has the wrong JSON type
//   KEY_UNKNOWN     a key the schema does not allow (inside a spec: a key its kind does not list)
//   KEY_MISSING     a required key is absent
//   SCHEMA_VERSION  `schema` is not 1
//   SLUG_FORMAT     slug fails ^[a-z0-9]+(-[a-z0-9]+)*$ or is not 3 to 40 characters
//   SLUG_FOLDER     slug differs from the folder name
//   AUTHOR_LOGIN    author.github is not a GitHub login
//   LICENSE         license is not exactly CC-BY-4.0
//   TOPIC           topic is not one of TOPICS
//   ITEM_COUNT      items holds fewer than 3 or more than 30 entries
//   ID_FORMAT       an item id or an id inside a spec fails ^[a-z0-9][a-z0-9-]{0,31}$
//   ID_DUPLICATE    an id appears twice in one spec, across all its id lists (steps with extra,
//                   bins with items, left with right), or twice among the items
//   TEXT_LENGTH     a text is too short or too long (title 40, description 200, brief 400, any other 300)
//   TEXT_CHAR       any string holds a control, direction or line separator character;
//                   or a title, description or brief holds < > ` or \
//   TEXT_URL        any string holds "://" or "www."
//   TEXT_EMAIL      any string holds an email address (one whose last part is a file
//                   extension in EMAIL_NOT_EXTENSIONS is not one: logo@2x.png passes)
//   TEXT_DIGITS     any string holds a run of 10 or more digits
//   TEXT_INVITE     any string names a chat invite host (chat.whatsapp.com, wa.me, t.me, discord.gg, discord.com/invite)
//   TEXT_WORD       an Indonesian string holds gak, nggak or pengin as a word
//   SPEC_KIND       spec.kind is not one of the four kinds
//   SPEC_LANGUAGE   spec.language is not one of LANGUAGES
//   SPEC_LAYOUT     order-steps layout is not list or inline
//   SPEC_COUNT      a list inside a spec has the wrong number of entries (click-the-line:
//                   also as many wrong lines as lines)
//   SPEC_RANGE      a number inside a spec is out of range (indent, sample, a line index)
//   SPEC_REF        a reference names an id that is not there (same, bin, pairs)
//   SPEC_SAME       an order-steps `same` group has fewer than 2 ids, an id sits in two groups,
//                   its steps are not next to each other in `steps`, or one group holds every
//                   step and there is no extra
//   SPEC_SHUFFLE    order-steps sets shuffle to false (the steps would show already in order)
//   SPEC_BIN_EMPTY  a sort-bins bin holds no item
//   SPEC_PAIR       match-pairs: a left card without exactly one pair, or a right card used twice
//   SPEC_LINE       click-the-line: a wrong line named twice, a decoy on a wrong line, or a
//                   decoy line named twice
//
// Text rules, written once here for the API and the app to mirror:
// - Every string anywhere in the file is checked with TEXT_CONTROL, TEXT_URL,
//   TEXT_EMAIL, TEXT_DIGITS and TEXT_INVITE.
// - title, description and brief also refuse TEXT_MARKUP; code fields
//   (step text, lines and the rest) may hold < > ` \, since the boards escape them.
// - TEXT_WORD is checked on the `id` side of every { id, en } text, and on
//   bare-string texts, which the Indonesian page shows as they are.
// - Lengths count characters (code points), not UTF-16 units or bytes.
// - Section 11.1 (2026-12-18) added the rules the app's validatePuzzle() holds,
//   so the three checkers agree: ids across a spec's lists, shuffle false,
//   same groups next to each other and not all-in-one, fewer wrong lines than
//   lines, decoys once, and file names that look like email addresses.

import { parseJsonBytes, JsonError } from './json-strict.mjs';
import { LICENSE_ID, LOGIN_PATTERN, SLUG_MAX, SLUG_MIN, SLUG_PATTERN, TEXT_URL } from './theme.mjs';

export const PACK_MAX_BYTES = 64 * 1024;

export const ROOT_KEYS = Object.freeze(['schema', 'slug', 'title', 'description', 'author', 'license', 'topic', 'items']);
export const ITEM_KEYS = Object.freeze(['id', 'brief', 'spec']);
export const TOPICS = Object.freeze(['html', 'css', 'javascript', 'python', 'sql', 'git', 'terminal', 'umum']);
export const LANGUAGES = Object.freeze(['html', 'css', 'javascript', 'python', 'sql', 'bash', 'json']);
export const LAYOUTS = Object.freeze(['list', 'inline']);
export const KINDS = Object.freeze(['order-steps', 'sort-bins', 'match-pairs', 'click-the-line']);
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;

export const TITLE_MAX = 40;
export const DESCRIPTION_MAX = 200;
export const BRIEF_MAX = 400;
export const TEXT_MAX = 300;
export const ITEMS_MIN = 3;
export const ITEMS_MAX = 30;

const COMMON_KEYS = ['intro', 'shuffle'];

/** The keys each kind allows inside `spec`, beside `kind` itself. */
export const KIND_KEYS = Object.freeze({
  'order-steps': { required: ['kind', 'steps'], optional: [...COMMON_KEYS, 'layout', 'language', 'same', 'extra'] },
  'sort-bins': { required: ['kind', 'bins', 'items'], optional: [...COMMON_KEYS, 'sample'] },
  'match-pairs': { required: ['kind', 'left', 'right', 'pairs'], optional: [...COMMON_KEYS] },
  'click-the-line': { required: ['kind', 'lines', 'wrong'], optional: [...COMMON_KEYS, 'language', 'decoys', 'tell_count'] },
});

/** The keys of the entries in each list inside a spec. */
export const ENTRY_KEYS = Object.freeze({
  step: { required: ['id', 'text'], optional: ['why', 'indent'] },
  bin: { required: ['id', 'label'], optional: ['hint'] },
  sortItem: { required: ['id', 'text', 'bin'], optional: ['why'] },
  card: { required: ['id', 'text'], optional: [] },
  pair: { required: ['left', 'right'], optional: ['why'] },
  wrong: { required: ['line'], optional: ['why'] },
  decoy: { required: ['line', 'why'], optional: [] },
});

/** [min, max] entries per list, and the indent range. `right` is from left's count to left's count + RIGHT_EXTRA. */
export const LIMITS = Object.freeze({
  steps: [3, 10],
  extra: [0, 5],
  indent: [0, 8],
  bins: [2, 5],
  items: [4, 24],
  left: [2, 8],
  lines: [3, 40],
  wrong: [1, 5],
  decoys: [0, 5],
});
export const RIGHT_EXTRA = 3;

// Refused in every string: C0 and C1 controls and DEL, the Unicode line and
// paragraph separators, and the bidirectional controls. The theme's set minus
// < > ` \, which only title, description and brief refuse.
export const TEXT_CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
export const TEXT_MARKUP = /[<>`\\]/;
export const TEXT_EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// A match whose last part is one of these (any letter case) is a file name, not an address.
export const EMAIL_NOT_EXTENSIONS = Object.freeze(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif', 'ico', 'js', 'mjs', 'ts', 'css', 'html', 'json', 'md', 'txt', 'pdf', 'zip']);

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
export const TEXT_DIGITS = /\p{Nd}{10,}/u;
// A host counts only as a whole name: "t.me" is refused, "git.merge" is not.
export const TEXT_INVITE = /(?<![\p{L}\p{N}_-])(?:chat\.whatsapp\.com|wa\.me|t\.me|discord\.gg|discord\.com\/invite)(?![\p{L}\p{N}_-])/iu;
// As whole words: "enggak" holds "gak" but is the right word, so it passes.
export const TEXT_WORD = /(?<![\p{L}\p{N}_])(?:gak|nggak|pengin)(?![\p{L}\p{N}_])/iu;

export const PACK_ERROR_CODES = Object.freeze([
  'FILE_TOO_LARGE', 'JSON_ENCODING', 'JSON_PARSE', 'JSON_DUPLICATE_KEY', 'JSON_NUMBER',
  'TYPE', 'KEY_UNKNOWN', 'KEY_MISSING', 'SCHEMA_VERSION',
  'SLUG_FORMAT', 'SLUG_FOLDER', 'AUTHOR_LOGIN', 'LICENSE', 'TOPIC', 'ITEM_COUNT',
  'ID_FORMAT', 'ID_DUPLICATE',
  'TEXT_LENGTH', 'TEXT_CHAR', 'TEXT_URL', 'TEXT_EMAIL', 'TEXT_DIGITS', 'TEXT_INVITE', 'TEXT_WORD',
  'SPEC_KIND', 'SPEC_LANGUAGE', 'SPEC_LAYOUT', 'SPEC_COUNT', 'SPEC_RANGE', 'SPEC_REF', 'SPEC_SAME', 'SPEC_SHUFFLE', 'SPEC_BIN_EMPTY', 'SPEC_PAIR', 'SPEC_LINE',
]);

// Values from the file are quoted and cut short in messages, so a newline or a
// very long string cannot spill into CI logs as a line of its own.
const show = (v) => JSON.stringify(typeof v === 'string' && v.length > 60 ? `${v.slice(0, 60)}...` : v);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const keyName = (key) => (/^[A-Za-z0-9_-]{1,40}$/.test(key) ? key : show(key));
const join = (path, key) => (path ? `${path}.${keyName(key)}` : keyName(key));
const codePoint = (s) => `U+${s.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * @param {unknown} pack a parsed pack.json
 * @param {{ folder?: string }} [options] the folder the file sits in; when given, the slug must equal it
 */
export function validatePack(pack, options = {}) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });

  if (!isObject(pack)) {
    add('TYPE', '', `the file must hold an object, found ${typeName(pack)}`);
    return errors;
  }

  const exactKeys = (obj, path, allowed, required) => {
    for (const key of Object.keys(obj)) {
      if (!allowed.includes(key)) {
        add('KEY_UNKNOWN', join(path, key), `unknown key ${show(key)}`);
      }
    }
    for (const key of required) {
      if (!Object.hasOwn(obj, key)) {
        add('KEY_MISSING', join(path, key), `missing key "${key}"`);
      }
    }
  };

  const expect = (ok, wanted, value, path) => {
    if (!ok) {
      add('TYPE', path, `${path} must be ${wanted}, found ${typeName(value)}`);
    }
    return ok;
  };
  const expectObject = (value, path) => expect(isObject(value), 'an object', value, path);
  const expectString = (value, path) => expect(typeof value === 'string', 'a string', value, path);
  const expectArray = (value, path) => expect(Array.isArray(value), 'an array', value, path);
  const expectBoolean = (value, path) => expect(typeof value === 'boolean', 'true or false', value, path);
  const expectInteger = (value, path) => expect(typeof value === 'number', 'an integer', value, path);

  const checkLength = (value, path, max) => {
    const length = Array.from(value).length;
    if (length < 1 || length > max) {
      add('TEXT_LENGTH', path, `${path} must be 1 to ${max} characters, found ${length}`);
    }
  };
  const checkWord = (value, path) => {
    const m = TEXT_WORD.exec(value);
    if (m) {
      add('TEXT_WORD', path, `${path} uses ${show(m[0])}; learner Indonesian writes "enggak" and "ingin"`);
    }
  };

  /**
   * A learner-facing text. `header` texts (title, description, brief) must be
   * { id, en } and refuse < > ` \; any other text may be a bare string too.
   */
  const checkText = (value, path, { max = TEXT_MAX, header = false } = {}) => {
    if (typeof value === 'string' && !header) {
      checkLength(value, path, max);
      checkWord(value, path);
      return;
    }
    if (!isObject(value)) {
      add('TYPE', path, `${path} must be ${header ? 'an object with id and en' : 'a string or an object with id and en'}, found ${typeName(value)}`);
      return;
    }
    exactKeys(value, path, ['id', 'en'], ['id', 'en']);
    for (const lang of ['id', 'en']) {
      const p = `${path}.${lang}`;
      if (!Object.hasOwn(value, lang) || !expectString(value[lang], p)) {
        continue;
      }
      checkLength(value[lang], p, max);
      if (header) {
        const m = TEXT_MARKUP.exec(value[lang]);
        if (m) {
          add('TEXT_CHAR', p, `${p} holds ${show(m[0])}; < > \` and \\ are not allowed in a title, description or brief`);
        }
      }
      if (lang === 'id') {
        checkWord(value[lang], p);
      }
    }
  };

  /** An id, checked for format and, when a set is given, for being unique in it. Returns the id when it is a string. */
  const checkId = (value, path, seen) => {
    if (!expectString(value, path)) {
      return undefined;
    }
    if (!ID_PATTERN.test(value)) {
      add('ID_FORMAT', path, `${show(value)} must be lowercase letters, digits and hyphens, starting with a letter or digit, at most 32 characters`);
    } else if (seen) {
      if (seen.has(value)) {
        add('ID_DUPLICATE', path, `id ${show(value)} appears twice`);
      }
      seen.add(value);
    }
    return value;
  };

  /** A list inside a spec: an array, with its count checked. Returns the array, or null when it is not one. */
  const checkList = (value, path, [min, max], what = `${min} to ${max} entries`) => {
    if (!expectArray(value, path)) {
      return null;
    }
    if (value.length < min || value.length > max) {
      add('SPEC_COUNT', path, `${path} must hold ${what}, found ${value.length}`);
    }
    return value;
  };

  /** Each entry of a list: an object with exactly its keys. Calls `each` for the good ones. */
  const checkEntries = (list, path, keys, each) => {
    list.forEach((entry, i) => {
      const p = `${path}[${i}]`;
      if (!expectObject(entry, p)) {
        return;
      }
      exactKeys(entry, p, [...keys.required, ...keys.optional], keys.required);
      each(entry, p);
    });
  };

  const optional = (obj, key) => Object.hasOwn(obj, key);

  // ── the header ──

  exactKeys(pack, '', ROOT_KEYS, ROOT_KEYS);

  if (optional(pack, 'schema') && pack.schema !== 1) {
    add(typeof pack.schema === 'number' ? 'SCHEMA_VERSION' : 'TYPE', 'schema', `schema must be the number 1, found ${show(pack.schema)}`);
  }

  if (optional(pack, 'slug') && expectString(pack.slug, 'slug')) {
    const length = Array.from(pack.slug).length;
    if (!SLUG_PATTERN.test(pack.slug) || length < SLUG_MIN || length > SLUG_MAX) {
      add('SLUG_FORMAT', 'slug', `slug ${show(pack.slug)} must be lowercase letters and digits joined by single hyphens, ${SLUG_MIN} to ${SLUG_MAX} characters`);
    } else if (options.folder !== undefined && pack.slug !== options.folder) {
      add('SLUG_FOLDER', 'slug', `slug ${show(pack.slug)} must equal its folder name ${show(options.folder)}`);
    }
  }

  if (optional(pack, 'title')) {
    checkText(pack.title, 'title', { max: TITLE_MAX, header: true });
  }
  if (optional(pack, 'description')) {
    checkText(pack.description, 'description', { max: DESCRIPTION_MAX, header: true });
  }

  if (optional(pack, 'author') && expectObject(pack.author, 'author')) {
    exactKeys(pack.author, 'author', ['github'], ['github']);
    if (optional(pack.author, 'github') && expectString(pack.author.github, 'author.github') && !LOGIN_PATTERN.test(pack.author.github)) {
      add('AUTHOR_LOGIN', 'author.github', `${show(pack.author.github)} is not a GitHub login`);
    }
  }

  if (optional(pack, 'license') && expectString(pack.license, 'license') && pack.license !== LICENSE_ID) {
    add('LICENSE', 'license', `license must be exactly "${LICENSE_ID}", found ${show(pack.license)}`);
  }

  if (optional(pack, 'topic') && expectString(pack.topic, 'topic') && !TOPICS.includes(pack.topic)) {
    add('TOPIC', 'topic', `topic must be one of ${TOPICS.join(', ')}, found ${show(pack.topic)}`);
  }

  // ── the items ──

  if (optional(pack, 'items') && expectArray(pack.items, 'items')) {
    if (pack.items.length < ITEMS_MIN || pack.items.length > ITEMS_MAX) {
      add('ITEM_COUNT', 'items', `items must hold ${ITEMS_MIN} to ${ITEMS_MAX} entries, found ${pack.items.length}`);
    }
    const itemIds = new Set();
    pack.items.forEach((item, i) => {
      const path = `items[${i}]`;
      if (!expectObject(item, path)) {
        return;
      }
      exactKeys(item, path, ITEM_KEYS, ITEM_KEYS);
      if (optional(item, 'id')) {
        checkId(item.id, `${path}.id`, itemIds);
      }
      if (optional(item, 'brief')) {
        checkText(item.brief, `${path}.brief`, { max: BRIEF_MAX, header: true });
      }
      if (optional(item, 'spec')) {
        checkSpec(item.spec, `${path}.spec`);
      }
    });
  }

  function checkSpec(spec, path) {
    if (!expectObject(spec, path)) {
      return;
    }
    if (!optional(spec, 'kind')) {
      add('KEY_MISSING', `${path}.kind`, 'missing key "kind"');
      return;
    }
    if (!expectString(spec.kind, `${path}.kind`)) {
      return;
    }
    if (!KINDS.includes(spec.kind)) {
      add('SPEC_KIND', `${path}.kind`, `kind must be one of ${KINDS.join(', ')}, found ${show(spec.kind)}`);
      return;
    }
    const keys = KIND_KEYS[spec.kind];
    exactKeys(spec, path, [...keys.required, ...keys.optional], keys.required);

    if (optional(spec, 'intro')) {
      checkText(spec.intro, `${path}.intro`);
    }
    if (optional(spec, 'shuffle')) {
      expectBoolean(spec.shuffle, `${path}.shuffle`);
    }
    if (keys.optional.includes('language') && optional(spec, 'language') && expectString(spec.language, `${path}.language`) && !LANGUAGES.includes(spec.language)) {
      add('SPEC_LANGUAGE', `${path}.language`, `language must be one of ${LANGUAGES.join(', ')}, found ${show(spec.language)}`);
    }

    if (spec.kind === 'order-steps') {
      checkOrderSteps(spec, path);
    } else if (spec.kind === 'sort-bins') {
      checkSortBins(spec, path);
    } else if (spec.kind === 'match-pairs') {
      checkMatchPairs(spec, path);
    } else {
      checkClickTheLine(spec, path);
    }
  }

  function checkOrderSteps(spec, path) {
    if (spec.shuffle === false) {
      add('SPEC_SHUFFLE', `${path}.shuffle`, 'shuffle cannot be false in order-steps: the steps would show already in order');
    }
    if (optional(spec, 'layout') && expectString(spec.layout, `${path}.layout`) && !LAYOUTS.includes(spec.layout)) {
      add('SPEC_LAYOUT', `${path}.layout`, `layout must be list or inline, found ${show(spec.layout)}`);
    }
    const ids = new Set();
    const stepIds = new Set();
    const step = (list, listPath, record) => {
      checkEntries(list, listPath, ENTRY_KEYS.step, (entry, p) => {
        if (optional(entry, 'id')) {
          const id = checkId(entry.id, `${p}.id`, ids);
          if (record && id !== undefined) {
            stepIds.add(id);
          }
        }
        if (optional(entry, 'text')) {
          checkText(entry.text, `${p}.text`);
        }
        if (optional(entry, 'why')) {
          checkText(entry.why, `${p}.why`);
        }
        if (optional(entry, 'indent') && expectInteger(entry.indent, `${p}.indent`)) {
          const [min, max] = LIMITS.indent;
          if (!Number.isInteger(entry.indent) || entry.indent < min || entry.indent > max) {
            add('SPEC_RANGE', `${p}.indent`, `indent must be an integer from ${min} to ${max}, found ${show(entry.indent)}`);
          }
        }
      });
    };
    const steps = optional(spec, 'steps') ? checkList(spec.steps, `${path}.steps`, LIMITS.steps) : null;
    if (steps) {
      step(steps, `${path}.steps`, true);
    }
    const extra = optional(spec, 'extra') ? checkList(spec.extra, `${path}.extra`, LIMITS.extra) : null;
    if (extra) {
      step(extra, `${path}.extra`, false);
    }

    if (optional(spec, 'same') && expectArray(spec.same, `${path}.same`)) {
      const grouped = new Set();
      const position = new Map();
      if (steps) {
        steps.forEach((entry, i) => {
          if (isObject(entry) && typeof entry.id === 'string' && !position.has(entry.id)) {
            position.set(entry.id, i);
          }
        });
      }
      const hasExtra = Array.isArray(spec.extra) && spec.extra.length > 0;
      spec.same.forEach((group, g) => {
        const gp = `${path}.same[${g}]`;
        if (!expectArray(group, gp)) {
          return;
        }
        if (group.length < 2) {
          add('SPEC_SAME', gp, `a same group must hold 2 or more step ids, found ${group.length}`);
        }
        const members = [...new Set(group.filter((id) => typeof id === 'string' && stepIds.has(id)))];
        if (steps && members.length >= 2) {
          const at = members.map((id) => position.get(id));
          if (Math.max(...at) - Math.min(...at) + 1 !== members.length) {
            add('SPEC_SAME', gp, 'the steps of a same group must sit next to each other in steps');
          }
          if (members.length === stepIds.size && !hasExtra) {
            add('SPEC_SAME', gp, 'one same group holds every step and there is no extra, so any order would pass');
          }
        }
        group.forEach((id, k) => {
          const p = `${gp}[${k}]`;
          if (!expectString(id, p)) {
            return;
          }
          if (steps && !stepIds.has(id)) {
            add('SPEC_REF', p, `${show(id)} is not the id of a step in steps`);
          } else if (grouped.has(id)) {
            add('SPEC_SAME', p, `step ${show(id)} is in a same group already`);
          }
          grouped.add(id);
        });
      });
    }
  }

  function checkSortBins(spec, path) {
    const binIds = new Set();
    const used = new Set();
    const bins = optional(spec, 'bins') ? checkList(spec.bins, `${path}.bins`, LIMITS.bins) : null;
    if (bins) {
      checkEntries(bins, `${path}.bins`, ENTRY_KEYS.bin, (entry, p) => {
        if (optional(entry, 'id')) {
          checkId(entry.id, `${p}.id`, binIds);
        }
        if (optional(entry, 'label')) {
          checkText(entry.label, `${p}.label`);
        }
        if (optional(entry, 'hint')) {
          checkText(entry.hint, `${p}.hint`);
        }
      });
    }
    const items = optional(spec, 'items') ? checkList(spec.items, `${path}.items`, LIMITS.items) : null;
    if (items) {
      const itemIds = new Set(binIds);
      checkEntries(items, `${path}.items`, ENTRY_KEYS.sortItem, (entry, p) => {
        if (optional(entry, 'id')) {
          checkId(entry.id, `${p}.id`, itemIds);
        }
        if (optional(entry, 'text')) {
          checkText(entry.text, `${p}.text`);
        }
        if (optional(entry, 'why')) {
          checkText(entry.why, `${p}.why`);
        }
        if (optional(entry, 'bin') && expectString(entry.bin, `${p}.bin`)) {
          if (bins && !binIds.has(entry.bin)) {
            add('SPEC_REF', `${p}.bin`, `${show(entry.bin)} is not the id of a bin`);
          }
          used.add(entry.bin);
        }
      });
    }
    if (bins && items) {
      bins.forEach((bin, i) => {
        if (isObject(bin) && typeof bin.id === 'string' && ID_PATTERN.test(bin.id) && !used.has(bin.id)) {
          add('SPEC_BIN_EMPTY', `${path}.bins[${i}]`, `bin ${show(bin.id)} holds no item; every bin needs at least one`);
        }
      });
    }
    if (optional(spec, 'sample') && expectInteger(spec.sample, `${path}.sample`)) {
      const min = bins ? bins.length : 0;
      const max = items ? items.length : Infinity;
      if (!Number.isInteger(spec.sample) || spec.sample < min || spec.sample > max) {
        add('SPEC_RANGE', `${path}.sample`, `sample must be an integer from the number of bins (${min}) to the number of items (${max}), found ${show(spec.sample)}`);
      }
    }
  }

  function checkMatchPairs(spec, path) {
    const leftIds = new Set();
    const rightIds = new Set();
    const allIds = new Set();
    const cards = (list, listPath, seen) => {
      checkEntries(list, listPath, ENTRY_KEYS.card, (entry, p) => {
        if (optional(entry, 'id')) {
          const id = checkId(entry.id, `${p}.id`, allIds);
          if (id !== undefined && ID_PATTERN.test(id)) {
            seen.add(id);
          }
        }
        if (optional(entry, 'text')) {
          checkText(entry.text, `${p}.text`);
        }
      });
    };
    const left = optional(spec, 'left') ? checkList(spec.left, `${path}.left`, LIMITS.left) : null;
    if (left) {
      cards(left, `${path}.left`, leftIds);
    }
    let right = null;
    if (optional(spec, 'right')) {
      right = left
        ? checkList(spec.right, `${path}.right`, [left.length, left.length + RIGHT_EXTRA], `from left's count (${left.length}) to ${left.length + RIGHT_EXTRA} cards`)
        : (expectArray(spec.right, `${path}.right`) ? spec.right : null);
      if (right) {
        cards(right, `${path}.right`, rightIds);
      }
    }
    if (optional(spec, 'pairs') && expectArray(spec.pairs, `${path}.pairs`)) {
      const pairedLeft = new Set();
      const pairedRight = new Set();
      checkEntries(spec.pairs, `${path}.pairs`, ENTRY_KEYS.pair, (entry, p) => {
        if (optional(entry, 'left') && expectString(entry.left, `${p}.left`)) {
          if (left && !leftIds.has(entry.left)) {
            add('SPEC_REF', `${p}.left`, `${show(entry.left)} is not the id of a left card`);
          } else if (pairedLeft.has(entry.left)) {
            add('SPEC_PAIR', `${p}.left`, `left card ${show(entry.left)} has a pair already; each left card has exactly one`);
          }
          pairedLeft.add(entry.left);
        }
        if (optional(entry, 'right') && expectString(entry.right, `${p}.right`)) {
          if (right && !rightIds.has(entry.right)) {
            add('SPEC_REF', `${p}.right`, `${show(entry.right)} is not the id of a right card`);
          } else if (pairedRight.has(entry.right)) {
            add('SPEC_PAIR', `${p}.right`, `right card ${show(entry.right)} is used twice`);
          }
          pairedRight.add(entry.right);
        }
        if (optional(entry, 'why')) {
          checkText(entry.why, `${p}.why`);
        }
      });
      if (left) {
        for (const id of leftIds) {
          if (!pairedLeft.has(id)) {
            add('SPEC_PAIR', `${path}.pairs`, `left card ${show(id)} has no pair; each left card has exactly one`);
          }
        }
      }
    }
  }

  function checkClickTheLine(spec, path) {
    const lines = optional(spec, 'lines') ? checkList(spec.lines, `${path}.lines`, LIMITS.lines) : null;
    if (lines) {
      lines.forEach((line, i) => checkText(line, `${path}.lines[${i}]`));
    }
    const inRange = (value, p) => {
      if (!expectInteger(value, p)) {
        return false;
      }
      const max = lines ? lines.length - 1 : Infinity;
      if (!Number.isInteger(value) || value < 0 || value > max) {
        add('SPEC_RANGE', p, `line must be a 0-based index from 0 to ${max}, found ${show(value)}`);
        return false;
      }
      return true;
    };
    const wrongLines = new Set();
    const wrong = optional(spec, 'wrong') ? checkList(spec.wrong, `${path}.wrong`, LIMITS.wrong) : null;
    if (wrong) {
      if (lines && wrong.length >= lines.length) {
        add('SPEC_COUNT', `${path}.wrong`, `wrong must name fewer lines than lines holds (${lines.length}), found ${wrong.length}`);
      }
      checkEntries(wrong, `${path}.wrong`, ENTRY_KEYS.wrong, (entry, p) => {
        if (optional(entry, 'line') && inRange(entry.line, `${p}.line`)) {
          if (wrongLines.has(entry.line)) {
            add('SPEC_LINE', `${p}.line`, `line ${entry.line} is named as wrong twice`);
          }
          wrongLines.add(entry.line);
        }
        if (optional(entry, 'why')) {
          checkText(entry.why, `${p}.why`);
        }
      });
    }
    const decoys = optional(spec, 'decoys') ? checkList(spec.decoys, `${path}.decoys`, LIMITS.decoys) : null;
    if (decoys) {
      const decoyLines = new Set();
      checkEntries(decoys, `${path}.decoys`, ENTRY_KEYS.decoy, (entry, p) => {
        if (optional(entry, 'line') && inRange(entry.line, `${p}.line`)) {
          if (wrongLines.has(entry.line)) {
            add('SPEC_LINE', `${p}.line`, `line ${entry.line} is a wrong line, so it cannot be a decoy`);
          } else if (decoyLines.has(entry.line)) {
            add('SPEC_LINE', `${p}.line`, `line ${entry.line} is named as a decoy twice`);
          }
          decoyLines.add(entry.line);
        }
        if (optional(entry, 'why')) {
          checkText(entry.why, `${p}.why`);
        }
      });
    }
    if (optional(spec, 'tell_count')) {
      expectBoolean(spec.tell_count, `${path}.tell_count`);
    }
  }

  // ── every string anywhere in the file ──

  const walk = (value, path) => {
    if (typeof value === 'string') {
      const control = TEXT_CONTROL.exec(value);
      if (control) {
        add('TEXT_CHAR', path, `${path || 'the file'} holds a refused character (${codePoint(control[0])}); control, direction and line separator characters are not allowed`);
      }
      if (TEXT_URL.test(value)) {
        add('TEXT_URL', path, `${path} must not hold a link ("://" or "www.")`);
      }
      if (hasEmail(value)) {
        add('TEXT_EMAIL', path, `${path} must not hold an email address`);
      }
      if (TEXT_DIGITS.test(value)) {
        add('TEXT_DIGITS', path, `${path} must not hold a run of 10 or more digits`);
      }
      const invite = TEXT_INVITE.exec(value);
      if (invite) {
        add('TEXT_INVITE', path, `${path} names a chat invite host (${show(invite[0])})`);
      }
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path}[${i}]`));
    } else if (isObject(value)) {
      for (const key of Object.keys(value)) {
        walk(value[key], join(path, key));
      }
    }
  };
  walk(pack, '');

  return errors;
}

/**
 * Read and validate pack bytes.
 * @param {Uint8Array} bytes
 * @param {{ folder?: string }} [options]
 * @returns {{ pack: unknown, errors: Array<{code: string, path: string, message: string}> }}
 */
export function validatePackBytes(bytes, options = {}) {
  let pack;
  try {
    pack = parseJsonBytes(bytes, { maxBytes: PACK_MAX_BYTES });
  } catch (err) {
    if (err instanceof JsonError) {
      return { pack: undefined, errors: [{ code: err.code, path: '', message: err.message }] };
    }
    throw err;
  }
  return { pack, errors: validatePack(pack, options) };
}
