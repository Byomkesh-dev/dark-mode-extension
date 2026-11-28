import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  hostnameFromUrl,
  normalizeStore,
  normalizeSiteEntry,
  setSiteSettings,
  removeSite,
  getStore,
  commitStore,
  STORE_KEY,
} from '../src/lib/storage.js';

describe('hostnameFromUrl', () => {
  test('extracts hostname from http/https URLs', () => {
    expect(hostnameFromUrl('https://news.ycombinator.com/item?id=1')).toBe('news.ycombinator.com');
    expect(hostnameFromUrl('http://example.com')).toBe('example.com');
  });

  test('returns empty string for non-web schemes', () => {
    expect(hostnameFromUrl('chrome://extensions')).toBe('');
    expect(hostnameFromUrl('file:///home/kali/x.html')).toBe('');
    expect(hostnameFromUrl('about:blank')).toBe('');
  });

  test('returns empty string for invalid input', () => {
    expect(hostnameFromUrl('not a url')).toBe('');
    expect(hostnameFromUrl('')).toBe('');
    expect(hostnameFromUrl(undefined)).toBe('');
  });
});

describe('normalizeStore', () => {
  test('fills defaults and empty sites for empty input', () => {
    expect(normalizeStore(undefined)).toEqual({
      defaults: { brightness: 100, contrast: 100 },
      sites: {},
    });
  });

  test('preserves existing sites and merges defaults', () => {
    const result = normalizeStore({ defaults: { brightness: 80 }, sites: { 'a.com': { enabled: true } } });
    expect(result.defaults).toEqual({ brightness: 80, contrast: 100 });
    expect(result.sites).toEqual({ 'a.com': { enabled: true } });
  });

  test('ignores malformed defaults/sites', () => {
    const result = normalizeStore({ defaults: 'nope', sites: 42 });
    expect(result.defaults).toEqual({ brightness: 100, contrast: 100 });
    expect(result.sites).toEqual({});
  });

  test('rejects arrays for the store, defaults and sites', () => {
    expect(normalizeStore([1, 2, 3])).toEqual({ defaults: { brightness: 100, contrast: 100 }, sites: {} });
    const result = normalizeStore({ defaults: [1], sites: ['x'] });
    expect(result.defaults).toEqual({ brightness: 100, contrast: 100 });
    expect(result.sites).toEqual({});
  });

  test('drops null and non-object site entries', () => {
    const result = normalizeStore({ sites: { 'a.com': null, 'b.com': 5, 'c.com': { enabled: true } } });
    expect(result.sites).toEqual({ 'c.com': { enabled: true } });
  });
});

describe('normalizeSiteEntry', () => {
  test('coerces enabled and omits absent levels', () => {
    expect(normalizeSiteEntry({ enabled: 1 })).toEqual({ enabled: true });
    expect(normalizeSiteEntry({})).toEqual({ enabled: false });
  });

  test('clamps present levels', () => {
    expect(normalizeSiteEntry({ enabled: true, brightness: 9999, contrast: -1 })).toEqual({
      enabled: true,
      brightness: 150,
      contrast: 50,
    });
  });

  test('returns disabled for non-object input', () => {
    expect(normalizeSiteEntry(null)).toEqual({ enabled: false });
    expect(normalizeSiteEntry([1])).toEqual({ enabled: false });
  });
});

describe('setSiteSettings', () => {
  test('adds a new site entry without mutating input', () => {
    const store = normalizeStore(undefined);
    const snapshot = JSON.stringify(store);
    const next = setSiteSettings(store, 'a.com', { enabled: true, brightness: 120 });
    expect(next.sites['a.com']).toEqual({ enabled: true, brightness: 120 });
    expect(JSON.stringify(store)).toBe(snapshot); // original untouched
    expect(next).not.toBe(store);
  });

  test('shallow-merges a patch over an existing entry', () => {
    const store = { sites: { 'a.com': { enabled: true, brightness: 120, contrast: 90 } } };
    const next = setSiteSettings(store, 'a.com', { brightness: 130 });
    expect(next.sites['a.com']).toEqual({ enabled: true, brightness: 130, contrast: 90 });
  });

  test('clamps out-of-range values written through the patch', () => {
    const next = setSiteSettings(normalizeStore(undefined), 'a.com', { enabled: true, brightness: 9999 });
    expect(next.sites['a.com']).toEqual({ enabled: true, brightness: 150 });
  });

  test('ignores an empty hostname (never writes a "" key)', () => {
    const next = setSiteSettings(normalizeStore(undefined), '', { enabled: true });
    expect(next.sites).toEqual({});
    expect(Object.keys(next.sites)).not.toContain('');
  });
});

describe('removeSite', () => {
  test('removes an entry without mutating input', () => {
    const store = { sites: { 'a.com': { enabled: true }, 'b.com': { enabled: true } } };
    const snapshot = JSON.stringify(store);
    const next = removeSite(store, 'a.com');
    expect(next.sites).toEqual({ 'b.com': { enabled: true } });
    expect(JSON.stringify(store)).toBe(snapshot);
  });

  test('is a no-op when the entry is absent', () => {
    const store = { sites: { 'b.com': { enabled: true } } };
    const next = removeSite(store, 'missing.com');
    expect(next.sites).toEqual({ 'b.com': { enabled: true } });
  });
});

describe('getStore / commitStore (chrome.storage.sync wrappers)', () => {
  beforeEach(() => {
    const backing = {};
    global.chrome = {
      storage: {
        sync: {
          get: vi.fn(async (key) => (key in backing ? { [key]: backing[key] } : {})),
          set: vi.fn(async (obj) => Object.assign(backing, obj)),
        },
      },
    };
  });

  afterEach(() => {
    delete global.chrome;
  });

  test('getStore returns a normalized store even when empty', async () => {
    const store = await getStore();
    expect(store).toEqual({ defaults: { brightness: 100, contrast: 100 }, sites: {} });
    expect(chrome.storage.sync.get).toHaveBeenCalledWith(STORE_KEY);
  });

  test('commitStore writes the normalized payload and round-trips', async () => {
    const toSave = setSiteSettings(normalizeStore(undefined), 'a.com', { enabled: true, brightness: 120 });
    await commitStore(toSave);
    expect(chrome.storage.sync.set).toHaveBeenCalledWith({
      [STORE_KEY]: { defaults: { brightness: 100, contrast: 100 }, sites: { 'a.com': { enabled: true, brightness: 120 } } },
    });
    const loaded = await getStore();
    expect(loaded.sites['a.com']).toEqual({ enabled: true, brightness: 120 });
  });

  test('commitStore rejection propagates to the caller (quota handling)', async () => {
    chrome.storage.sync.set = vi.fn(async () => { throw new Error('QUOTA_BYTES_PER_ITEM quota exceeded'); });
    await expect(commitStore(normalizeStore(undefined))).rejects.toThrow(/quota/i);
  });
});
