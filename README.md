# Adaptive Dark Mode (Chrome MV3)

[![CI](https://github.com/Byomkesh-dev/dark-mode-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/Byomkesh-dev/dark-mode-extension/actions/workflows/ci.yml)

A custom Chrome extension that applies **adaptive dark mode** to any website using the
[Dark Reader](https://www.npmjs.com/package/darkreader) engine (bundled locally — no remote code).
Settings are remembered **per site**, with **brightness/contrast** controls and a **managed-sites**
list.

## Features
- Adaptive/smart recolor (not a crude invert) via the Dark Reader dynamic engine.
- Per-site on/off toggle, remembered across reloads (`chrome.storage.sync`).
- Brightness and contrast sliders (50–150%) that update the live page instantly.
- Managed-sites list in the popup: see every configured site, toggle status dot, remove entries.
- Toolbar badge shows `ON` for sites where dark mode is active.

## Build
```bash
npm install
npm run build      # -> build/chrome/ and build/firefox/ (loadable packages)
npm test           # unit tests (vitest)
npm run coverage   # coverage report
```
`npm run build` bundles the content/popup/background scripts (with the Dark Reader engine and
[`webextension-polyfill`](https://github.com/mozilla/webextension-polyfill) inlined) and emits a
ready-to-load folder per browser. The same source builds both; only the manifest differs
(Chrome uses `background.service_worker`, Firefox an event page `background.scripts` + a gecko id).

## Install in Chrome / Edge (load unpacked)
1. Run `npm install && npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the **`build/chrome`** folder.
5. Open any site, click the moon icon, and flip the toggle.

## Install in Firefox (temporary add-on)
1. Run `npm install && npm run build`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select **`build/firefox/manifest.json`**.
4. Open any site, click the moon icon, and flip the toggle.

> Temporary add-ons are removed when Firefox restarts. For a permanent install, the package must
> be signed through [addons.mozilla.org](https://addons.mozilla.org/developers/) (or use Firefox
> Developer Edition / ESR with `xpinstall.signatures.required` set to `false`).

## Architecture
```
build.mjs                     esbuild build -> build/chrome/ and build/firefox/ (+ per-browser manifest)
src/lib/theme.js              pure: clamp, buildTheme, resolveSiteSettings   (unit-tested)
src/lib/storage.js            hostname parsing + immutable store updates + storage.sync wrappers
src/lib/browser.js            lazy cross-browser API accessor (browser.* via webextension-polyfill)
src/content/index.js          applies Dark Reader from stored settings; re-applies on storage change
src/background/service-worker.js  badge driver (Chrome service worker / Firefox event page)
src/popup/                    popup.html / popup.css / popup.js (toggle + sliders + site list)
build/<browser>/              generated loadable package (content.js, popup.js, background.js, assets, manifest.json)
tests/                        vitest unit tests for the pure logic (100% coverage on src/lib)
```

### Cross-browser notes
- All extension API calls go through `src/lib/browser.js`'s `api()`, which returns the promise-based
  `browser` namespace — native in Firefox, polyfilled over `chrome` in Chrome. Each entry point sets
  `globalThis.browser` from `webextension-polyfill` before use.
- The background logic uses no service-worker-only APIs, so the identical bundle runs as a Chrome
  service worker and as a Firefox event-page script.

### Storage schema (`chrome.storage.sync`)
```js
{
  defaults: { brightness: 100, contrast: 100 },
  sites: {
    "news.ycombinator.com": { enabled: true, brightness: 100, contrast: 95 }
  }
}
```
Key = `location.hostname`. Dark mode is **per-site opt-in**: a site is off until you enable it.

## Permissions rationale
- `storage` — persist per-site settings.
- `activeTab` — read the **active** tab's URL (only when you click the extension) to scope the
  popup to the current site. No broad `tabs` ("browsing history") access.
- Content script `matches: http/https` — injects the dark-mode engine on pages. No
  `host_permissions: <all_urls>` is declared: the content script fetches stylesheets with the
  page's own CORS (cross-origin sheets without CORS headers fall back gracefully); fetches are
  **not** proxied through the service worker, to avoid an SSRF-style open proxy.

No remote code is loaded: the Dark Reader engine is bundled into `dist/content.js` at build time,
and the default MV3 CSP (`script-src 'self'`) blocks inline/remote scripts.

## Known limitations
- **Cross-origin iframes** theme themselves by their own hostname (`all_frames: true`), so a
  light embed can appear inside a dark page, or vice-versa. This mirrors how most dark-mode
  extensions behave and is intentional for v1.
- Settings live under a single `chrome.storage.sync` key (cross-device sync). Sync caps an item at
  ~8 KB, so roughly 100–130 managed sites fit; past that, saves fail and the popup shows an error.
  Switch `sites` to `chrome.storage.local` if you need far more.
