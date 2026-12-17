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
]);

/** Show a ratio cut (never rounded up) to two decimals, so 4.497 reads 4.49 and not 4.50. */
export function showRatio(ratio) {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}
