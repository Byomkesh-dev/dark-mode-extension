// Pure, dependency-free logic for resolving per-site dark-mode settings and
// building a DarkReader theme object. No chrome.* or DOM access here so it is
// fully unit-testable.

export const BRIGHTNESS = Object.freeze({ MIN: 50, MAX: 150, DEFAULT: 100 });
export const CONTRAST = Object.freeze({ MIN: 50, MAX: 150, DEFAULT: 100 });

/**
 * Clamp a number into [min, max]. Only real numbers and non-empty numeric
 * strings are accepted; everything else (null, '', true, objects, NaN,
 * Infinity) falls back to `fallback` rather than being coerced.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
export function clamp(value, min, max, fallback = min) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string' && value.trim() !== '') {
    n = Number(value);
  } else {
    return fallback;
  }
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/**
 * Clamp brightness/contrast to their safe ranges. Single source of truth so
 * callers never double-define the bounds.
 * @param {{brightness?: unknown, contrast?: unknown}} [settings]
 * @returns {{brightness: number, contrast: number}}
 */
export function normalizeLevels(settings = {}) {
  return {
    brightness: clamp(settings.brightness, BRIGHTNESS.MIN, BRIGHTNESS.MAX, BRIGHTNESS.DEFAULT),
    contrast: clamp(settings.contrast, CONTRAST.MIN, CONTRAST.MAX, CONTRAST.DEFAULT),
  };
}

/**
 * Build the theme object passed to DarkReader.enable(). sepia is always 0 for a
 * neutral dark theme.
 * @param {{brightness?: number, contrast?: number}} [settings]
 * @returns {{brightness: number, contrast: number, sepia: number}}
 */
export function buildTheme(settings = {}) {
  return { ...normalizeLevels(settings), sepia: 0 };
}

/**
 * Default settings used when a store has no `defaults` block.
 * @returns {{brightness: number, contrast: number}}
 */
export function defaultSettings() {
  return { brightness: BRIGHTNESS.DEFAULT, contrast: CONTRAST.DEFAULT };
}

/**
 * Resolve the effective settings for a hostname by merging the per-site entry
 * over the store defaults. A missing or disabled entry resolves to enabled=false.
 * Returns a NEW object and never mutates its inputs (immutability).
 * `Object.hasOwn` is used so inherited keys like "constructor" can't match.
 * @param {string} hostname
 * @param {{defaults?: object, sites?: Record<string, object>}} [store]
 * @returns {{enabled: boolean, brightness: number, contrast: number}}
 */
export function resolveSiteSettings(hostname, store = {}) {
  const defaults = { ...defaultSettings(), ...(store.defaults || {}) };
  const site = store.sites && Object.hasOwn(store.sites, hostname) ? store.sites[hostname] : null;
  const merged = { ...defaults, ...(site || {}) };
  return {
    enabled: Boolean(site && site.enabled),
    ...normalizeLevels(merged),
  };
}
