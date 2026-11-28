// Content script entry. Bundled with darkreader by esbuild into dist/content.js.
// Runs at document_start in every frame. Reads the per-site setting and applies
// the DarkReader adaptive theme, then re-applies whenever storage changes so the
// popup updates the live page instantly.

import browserPolyfill from 'webextension-polyfill';
import * as DarkReader from 'darkreader';
import { buildTheme, resolveSiteSettings } from '../lib/theme.js';
import { getStore } from '../lib/storage.js';
import { api } from '../lib/browser.js';

// Expose the promise-based API as `browser` (native in Firefox, polyfilled in
// Chrome). Must run before any api() call below.
globalThis.browser ??= browserPolyfill;

// Same-origin and CORS-enabled stylesheets are recolored directly. Cross-origin
// sheets without CORS headers can't be read from a content script (the page's
// CORS applies) and DarkReader falls back gracefully. We deliberately do NOT
// proxy fetches through the service worker — that would be an SSRF-style open
// proxy driven by page-controlled stylesheet URLs.
DarkReader.setFetchMethod(window.fetch.bind(window));

// With all_frames:true each frame themes itself by ITS OWN hostname: a
// cross-origin iframe follows its own site's setting, not the top tab's. This is
// intentional and documented as a known limitation in the README.
const hostname = location.hostname;

let applied = false; // whether DarkReader.enable() is currently active
let applySeq = 0; // monotonic guard so a slow init can't clobber a newer change

function apply(settings) {
  if (settings.enabled) {
    DarkReader.enable(buildTheme(settings));
    applied = true;
  } else if (applied) {
    DarkReader.disable();
    applied = false;
  }
  reportBadge(settings.enabled);
}

// Tell the service worker whether this tab's dark mode is on, so it can set the
// toolbar badge. Uses runtime messaging (sender.tab.id) — no tabs permission.
function reportBadge(enabled) {
  try {
    const p = api().runtime.sendMessage({ type: 'badge', enabled: Boolean(enabled) });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // Extension context invalidated or worker asleep; safe to ignore.
  }
}

function applyFromStore(store, seq) {
  if (seq < applySeq) return; // a newer apply already ran
  applySeq = seq;
  apply(resolveSiteSettings(hostname, store));
}

// Re-apply live when settings change (popup writes -> storage -> here).
api().storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !changes.store) return;
  try {
    applyFromStore(changes.store.newValue || {}, Date.now());
  } catch (err) {
    console.warn('[adaptive-dark-mode] change apply failed:', err);
  }
});

async function init() {
  const seq = Date.now();
  try {
    const store = await getStore();
    applyFromStore(store, seq);
  } catch (err) {
    // Never throw into the page; just log for debugging.
    console.warn('[adaptive-dark-mode] init failed:', err);
  }
}

init();
