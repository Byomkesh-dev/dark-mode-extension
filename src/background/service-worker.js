// Background script. In Chrome this is loaded as an MV3 service worker; in
// Firefox as an MV3 event-page script (background.scripts). It uses no
// service-worker-only APIs, so the same bundle works for both.
//
// It drives the toolbar badge from content-script reports. Defaults are supplied
// by normalizeStore() at read time, so there is no install seeding here (which
// avoids duplicating lib constants/logic).

import browserPolyfill from 'webextension-polyfill';
import { api } from '../lib/browser.js';

globalThis.browser ??= browserPolyfill;

const BADGE_COLOR = '#1a73e8';

api().runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'badge') return;
  const tabId = sender.tab && sender.tab.id;
  if (tabId == null) return;
  // Only the top frame drives the tab badge (child frames report too).
  if (sender.frameId) return;

  api().action.setBadgeText({ tabId, text: msg.enabled ? 'ON' : '' }).catch(() => {});
  api().action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR }).catch(() => {});
});
