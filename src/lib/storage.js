// chrome.storage.sync access layer. Pure helpers (hostnameFromUrl, normalizeStore,
// normalizeSiteEntry, and the immutable update functions) are unit-tested; the
// get/commit wrappers isolate the single point that touches chrome.*.

import { defaultSettings, clamp, BRIGHTNESS, CONTRAST } from './theme.js';
import { api } from './browser.js';

const STORE_KEY = 'store';

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extract the hostname used as a per-site key. Returns '' for invalid/non-web URLs.
 * @param {string} url
 * @returns {string}
 */
export function hostnameFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname;
  } catch {
    return '';
  }
}

/**
 * Normalize one site entry: enabled is coerced to boolean; brightness/contrast
 * are clamped when present and omitted when absent (keeps stored entries small).
 * @param {unknown} entry
 * @returns {{enabled: boolean, brightness?: number, contrast?: number}}
 */
export function normalizeSiteEntry(entry) {
  const e = isPlainObject(entry) ? entry : {};
  const out = { enabled: Boolean(e.enabled) };
  if (e.brightness !== undefined) {
    out.brightness = clamp(e.brightness, BRIGHTNESS.MIN, BRIGHTNESS.MAX, BRIGHTNESS.DEFAULT);
  }
  if (e.contrast !== undefined) {
    out.contrast = clamp(e.contrast, CONTRAST.MIN, CONTRAST.MAX, CONTRAST.DEFAULT);
  }
  return out;
}

/**
 * Normalize an arbitrary stored value into a well-formed store. Arrays and
 * malformed/null site entries are rejected. Pure; returns a new object.
 * @param {unknown} raw
 * @returns {{defaults: object, sites: Record<string, object>}}
 */
export function normalizeStore(raw) {
  const obj = isPlainObject(raw) ? raw : {};
  const rawSites = isPlainObject(obj.sites) ? obj.sites : {};
  const sites = {};
  for (const host of Object.keys(rawSites)) {
    if (isPlainObject(rawSites[host])) {
      sites[host] = rawSites[host];
    }
  }
  return {
    defaults: { ...defaultSettings(), ...(isPlainObject(obj.defaults) ? obj.defaults : {}) },
    sites,
  };
}

/**
 * Return a NEW store with the given hostname's settings patched (shallow merge),
 * with the resulting entry normalized/clamped. Empty hostnames are ignored.
 * Never mutates `store`.
 * @param {object} store
 * @param {string} hostname
 * @param {object} patch
 * @returns {object}
 */
export function setSiteSettings(store, hostname, patch) {
  const base = normalizeStore(store);
  if (!hostname) return base;
  const prev = base.sites[hostname] || {};
  const entry = normalizeSiteEntry({ ...prev, ...patch });
  return { ...base, sites: { ...base.sites, [hostname]: entry } };
}

/**
 * Return a NEW store with the given hostname removed. Never mutates `store`.
 * @param {object} store
 * @param {string} hostname
 * @returns {object}
 */
export function removeSite(store, hostname) {
  const base = normalizeStore(store);
  const sites = { ...base.sites };
  delete sites[hostname];
  return { ...base, sites };
}

// ---- chrome.storage.sync wrappers (the only impure part) --------------------

/**
 * Load and normalize the store from chrome.storage.sync.
 * @returns {Promise<object>}
 */
export async function getStore() {
  const data = await api().storage.sync.get(STORE_KEY);
  return normalizeStore(data[STORE_KEY]);
}

/**
 * Persist a store to chrome.storage.sync. Rejects (e.g. QUOTA_BYTES_PER_ITEM)
 * are propagated to the caller, which is responsible for surfacing them.
 * @param {object} store
 * @returns {Promise<void>}
 */
export async function commitStore(store) {
  await api().storage.sync.set({ [STORE_KEY]: normalizeStore(store) });
}

export { STORE_KEY };
