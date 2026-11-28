// Cross-browser WebExtension API accessor.
//
// Resolved LAZILY (at call time, not import time) so this module can be imported
// by unit tests in a plain Node context without pulling in webextension-polyfill
// or requiring a `browser`/`chrome` global to exist yet.
//
// At runtime each entry point (content/popup/background) imports
// webextension-polyfill and assigns `globalThis.browser`, so this returns the
// promise-based `browser` namespace in both Firefox (native) and Chrome (polyfill
// wrapping `chrome`). The `?? globalThis.chrome` fallback only matters in tests,
// which inject a `chrome` mock.
export const api = () => globalThis.browser ?? globalThis.chrome;
