// A strict JSON reader for theme and pack files.
//
// JSON.parse is not enough here:
// - it keeps the last of two equal keys, so a reviewer could read one value in
//   the diff while the app uses another;
// - it reads 1.0 as 1, while PHP keeps it a float and writes it back as 1.0,
//   so the content hash would differ between this repo and the API;
// - it accepts lone UTF-16 surrogates (\ud800), which PHP refuses.
// This reader refuses all three, plus a byte order mark and deep nesting.

/** The theme limit, and the default. A pack passes its own (64 KiB, MODS-PLAN section 11). */
export const MAX_BYTES = 16 * 1024;
const MAX_DEPTH = 16;

export class JsonError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * Decode bytes as strict UTF-8 and parse them.
 * @param {Uint8Array} bytes
 * @param {{ maxBytes?: number }} [options]
 */
export function parseJsonBytes(bytes, { maxBytes = MAX_BYTES } = {}) {
  if (bytes.length > maxBytes) {
    throw new JsonError('FILE_TOO_LARGE', `the file is ${bytes.length} bytes, the limit is ${maxBytes}`);
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new JsonError('JSON_ENCODING', 'the file is not valid UTF-8');
  }
  return parseJson(text);
}

/** @param {string} text */
export function parseJson(text) {
  if (text.charCodeAt(0) === 0xfeff) {
    throw new JsonError('JSON_PARSE', 'the file starts with a byte order mark');
  }
  let i = 0;

  const fail = (message) => {
    throw new JsonError('JSON_PARSE', `${message} at offset ${i}`);
  };

  const skipSpace = () => {
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        i++;
      } else {
        break;
      }
    }
  };

  const readString = () => {
    // text[i] is the opening quote
    i++;
    let out = '';
    while (true) {
      if (i >= text.length) {
        fail('unterminated string');
      }
      const code = text.charCodeAt(i);
      if (code === 0x22) {
        i++;
        break;
      }
      if (code < 0x20) {
        fail('raw control character in a string');
      }
      if (code === 0x5c) {
        const e = text[i + 1];
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e in simple) {
          out += simple[e];
          i += 2;
          continue;
        }
        if (e === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            fail('bad \\u escape');
          }
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
          continue;
        }
        fail('bad escape');
      }
      out += text[i];
      i++;
    }
    if (!out.isWellFormed()) {
      fail('lone UTF-16 surrogate in a string');
    }
    return out;
  };

  const readNumber = () => {
    const m = /^-?(?:0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(i));
    if (!m) {
      fail('bad number');
    }
    if (m[1] !== undefined || m[2] !== undefined) {
      throw new JsonError('JSON_NUMBER', `numbers must be written as plain integers, found ${m[0]} at offset ${i}`);
    }
    const n = Number(m[0]);
    if (!Number.isSafeInteger(n)) {
      throw new JsonError('JSON_NUMBER', `number out of range at offset ${i}`);
    }
    i += m[0].length;
    return n;
  };

  const readValue = (depth) => {
    if (depth > MAX_DEPTH) {
      fail('nested too deep');
    }
    skipSpace();
    const c = text[i];
    if (c === '{') {
      i++;
      const obj = {};
      const seen = new Set();
      skipSpace();
      if (text[i] === '}') {
        i++;
        return obj;
      }
      while (true) {
        skipSpace();
        if (text[i] !== '"') {
          fail('expected a key');
        }
        const keyAt = i;
        const key = readString();
        if (seen.has(key)) {
          throw new JsonError('JSON_DUPLICATE_KEY', `key ${JSON.stringify(key.slice(0, 60))} appears twice in one object (offset ${keyAt})`);
        }
        seen.add(key);
        skipSpace();
        if (text[i] !== ':') {
          fail('expected ":"');
        }
        i++;
        const value = readValue(depth + 1);
        // defineProperty, so a key named __proto__ stays a plain key
        Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
        skipSpace();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === '}') {
          i++;
          return obj;
        }
        fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++;
      const arr = [];
      skipSpace();
      if (text[i] === ']') {
        i++;
        return arr;
      }
      while (true) {
        arr.push(readValue(depth + 1));
        skipSpace();
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === ']') {
          i++;
          return arr;
        }
        fail('expected "," or "]"');
      }
    }
    if (c === '"') {
      return readString();
    }
    if (c === '-' || (c >= '0' && c <= '9')) {
      return readNumber();
    }
    for (const [word, value] of [['true', true], ['false', false], ['null', null]]) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return value;
      }
    }
    fail('unexpected character');
  };

  const value = readValue(0);
  skipSpace();
  if (i !== text.length) {
    fail('text after the value');
  }
  return value;
}
