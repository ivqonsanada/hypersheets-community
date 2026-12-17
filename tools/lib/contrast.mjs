// WCAG 2 contrast (MODS-PLAN section 10, "Contrast rules").
// Relative luminance in sRGB with the 0.03928 threshold; ratios are compared
// unrounded against the floor.

/** @param {string} hex lowercase #rrggbb */
export function relativeLuminance(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const x = relativeLuminance(a);
  const y = relativeLuminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * Each row: text or mark colours (token keys, or a literal hex), the grounds
 * they sit on, and the floor. Checked for light and dark separately.
 * @type {ReadonlyArray<{ fg: string[], on: string[], floor: number }>}
 */
export const CONTRAST_RULES = Object.freeze([
  { fg: ['f1', 'f2', 'f3', 'f4', 'accent-text', 'blue'], on: ['ground', 'bg', 'surface', 'raised'], floor: 4.5 },
  { fg: ['coin', 'live', 'pass'], on: ['ground', 'bg', 'surface', 'raised'], floor: 3.5 },
  { fg: ['field-edge'], on: ['ground', 'bg', 'surface'], floor: 3.0 },
  { fg: ['#ffffff'], on: ['push-face'], floor: 3.85 },
  { fg: ['#ffffff'], on: ['blue-face'], floor: 4.5 },
  // Floors that stop a colour hiding, not AA (10.1 amendment 5, 2026-12-18).
  // The app's defaults sit just above them (light accent 2.56 on bg).
  { fg: ['accent'], on: ['ground', 'bg', 'surface', 'raised'], floor: 2.4 },
  { fg: ['coin-hi'], on: ['ground', 'bg', 'surface', 'raised'], floor: 1.8 },
  { fg: ['line-strong'], on: ['ground', 'bg', 'surface', 'raised'], floor: 1.25 },
]);

/** Show a ratio cut (never rounded up) to two decimals, so 4.497 reads 4.49 and not 4.50. */
export function showRatio(ratio) {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/**
 * Right and wrong keep their colours (10.1 amendment 6): `live` stays red and
 * `pass` stays green in both modes, so a theme cannot make a wrong answer look
 * right. A range whose `from` is above its `to` wraps through 0 degrees.
 * Both ends are inside.
 * @type {ReadonlyArray<{ token: string, name: string, from: number, to: number }>}
 */
export const HUE_RULES = Object.freeze([
  { token: 'live', name: 'red', from: 330, to: 30 },
  { token: 'pass', name: 'green', from: 90, to: 180 },
]);

/**
 * The HSL hue of a lowercase #rrggbb colour in degrees, from 0 up to (not
 * including) 360, unrounded. A grey has no hue: null.
 * @param {string} hex
 * @returns {number | null}
 */
export function hue(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) {
    return null;
  }
  let h;
  if (max === r) {
    h = ((g - b) / d) % 6;
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** True when a hue sits in [from, to], wrapping through 0 when from > to. A grey (null) never does. */
export function hueInRange(h, from, to) {
  if (h === null) {
    return false;
  }
  return from <= to ? h >= from && h <= to : h >= from || h <= to;
}
