import { describe, test, expect } from 'vitest';
import {
  clamp,
  buildTheme,
  defaultSettings,
  resolveSiteSettings,
  BRIGHTNESS,
  CONTRAST,
} from '../src/lib/theme.js';

describe('clamp', () => {
  test('returns the value when within range', () => {
    expect(clamp(100, 50, 150)).toBe(100);
  });

  test('clamps below the minimum', () => {
    expect(clamp(10, 50, 150)).toBe(50);
  });

  test('clamps above the maximum', () => {
    expect(clamp(999, 50, 150)).toBe(150);
  });

  test('coerces numeric strings', () => {
    expect(clamp('120', 50, 150)).toBe(120);
  });

  test('falls back for non-numeric input', () => {
    expect(clamp('abc', 50, 150, 100)).toBe(100);
    expect(clamp(undefined, 50, 150, 77)).toBe(77);
    expect(clamp(NaN, 50, 150, 88)).toBe(88);
  });

  test('falls back (not coerce) for null, empty string and booleans', () => {
    expect(clamp(null, 50, 150, 100)).toBe(100); // not Number(null)===0 -> 50
    expect(clamp('', 50, 150, 100)).toBe(100); // not Number('')===0 -> 50
    expect(clamp('   ', 50, 150, 100)).toBe(100); // whitespace-only
    expect(clamp(true, 50, 150, 100)).toBe(100); // not Number(true)===1 -> 50
    expect(clamp(Infinity, 50, 150, 100)).toBe(100);
  });
});

describe('buildTheme', () => {
  test('passes through valid brightness/contrast and forces sepia 0', () => {
    expect(buildTheme({ brightness: 110, contrast: 90 })).toEqual({
      brightness: 110,
      contrast: 90,
      sepia: 0,
    });
  });

  test('clamps out-of-range values', () => {
    expect(buildTheme({ brightness: 10, contrast: 500 })).toEqual({
      brightness: BRIGHTNESS.MIN,
      contrast: CONTRAST.MAX,
      sepia: 0,
    });
  });

  test('uses defaults when called with no settings', () => {
    expect(buildTheme()).toEqual({
      brightness: BRIGHTNESS.DEFAULT,
      contrast: CONTRAST.DEFAULT,
      sepia: 0,
    });
  });
});

describe('defaultSettings', () => {
  test('returns the configured defaults', () => {
    expect(defaultSettings()).toEqual({
      brightness: BRIGHTNESS.DEFAULT,
      contrast: CONTRAST.DEFAULT,
    });
  });
});

describe('resolveSiteSettings', () => {
  test('disabled when hostname is unknown', () => {
    expect(resolveSiteSettings('example.com', { sites: {} })).toEqual({
      enabled: false,
      brightness: 100,
      contrast: 100,
    });
  });

  test('enabled when the site entry has enabled:true', () => {
    const store = { sites: { 'example.com': { enabled: true, brightness: 120, contrast: 95 } } };
    expect(resolveSiteSettings('example.com', store)).toEqual({
      enabled: true,
      brightness: 120,
      contrast: 95,
    });
  });

  test('site values override store defaults', () => {
    const store = {
      defaults: { brightness: 80, contrast: 80 },
      sites: { 'a.com': { enabled: true, brightness: 130 } },
    };
    const resolved = resolveSiteSettings('a.com', store);
    expect(resolved.brightness).toBe(130); // from site
    expect(resolved.contrast).toBe(80); // from defaults
  });

  test('entry present but enabled false resolves to disabled', () => {
    const store = { sites: { 'a.com': { enabled: false, brightness: 120 } } };
    expect(resolveSiteSettings('a.com', store).enabled).toBe(false);
  });

  test('clamps persisted out-of-range values', () => {
    const store = { sites: { 'a.com': { enabled: true, brightness: 9999, contrast: -5 } } };
    const resolved = resolveSiteSettings('a.com', store);
    expect(resolved.brightness).toBe(BRIGHTNESS.MAX);
    expect(resolved.contrast).toBe(CONTRAST.MIN);
  });

  test('does not mutate the input store', () => {
    const store = { defaults: { brightness: 90 }, sites: { 'a.com': { enabled: true } } };
    const snapshot = JSON.stringify(store);
    resolveSiteSettings('a.com', store);
    expect(JSON.stringify(store)).toBe(snapshot);
  });

  test('works with an empty/absent store', () => {
    expect(resolveSiteSettings('a.com')).toEqual({
      enabled: false,
      brightness: 100,
      contrast: 100,
    });
  });

  test('inherited prototype keys do not count as site entries', () => {
    // "constructor" is inherited on a plain object; hasOwn must reject it.
    expect(resolveSiteSettings('constructor', { sites: {} }).enabled).toBe(false);
    expect(resolveSiteSettings('toString', { sites: {} }).enabled).toBe(false);
  });
});
