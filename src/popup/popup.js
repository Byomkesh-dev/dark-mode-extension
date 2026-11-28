// Popup controller. Reads/writes the store via the shared storage lib; the
// content script reacts to storage changes to update the live page, so writing
// settings here is all that's needed to toggle/adjust the current tab.

import browserPolyfill from 'webextension-polyfill';
import {
  hostnameFromUrl,
  getStore,
  commitStore,
  setSiteSettings,
  removeSite,
} from '../lib/storage.js';
import { resolveSiteSettings } from '../lib/theme.js';
import { api } from '../lib/browser.js';

globalThis.browser ??= browserPolyfill;

const els = {
  host: document.getElementById('host'),
  controls: document.getElementById('controls'),
  unsupported: document.getElementById('unsupported'),
  error: document.getElementById('error'),
  toggle: document.getElementById('toggle'),
  brightness: document.getElementById('brightness'),
  brightnessOut: document.getElementById('brightnessOut'),
  contrast: document.getElementById('contrast'),
  contrastOut: document.getElementById('contrastOut'),
  siteList: document.getElementById('siteList'),
  noSites: document.getElementById('noSites'),
};

let currentHost = '';

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = false;
}

function clearError() {
  els.error.hidden = true;
  els.error.textContent = '';
}

async function getActiveHostname() {
  const [tab] = await api().tabs.query({ active: true, lastFocusedWindow: true });
  return hostnameFromUrl(tab?.url || '');
}

/** Commit a new store and refresh the UI, surfacing quota/write errors. */
async function commitAndRender(nextStore) {
  try {
    await commitStore(nextStore);
    clearError();
  } catch (err) {
    showError('Could not save settings (sync storage may be full).');
    console.error('[adaptive-dark-mode] save failed:', err);
  }
  await render();
}

/** Persist a patch for the current host. No-op for non-web pages. */
async function patchCurrentSite(patch) {
  if (!currentHost) return;
  const store = await getStore();
  await commitAndRender(setSiteSettings(store, currentHost, patch));
}

function renderControls(resolved) {
  els.toggle.checked = resolved.enabled;
  els.toggle.setAttribute('aria-checked', String(resolved.enabled));
  els.brightness.value = String(resolved.brightness);
  els.contrast.value = String(resolved.contrast);
  els.brightnessOut.textContent = String(resolved.brightness);
  els.contrastOut.textContent = String(resolved.contrast);
  // Sliders only matter when enabled.
  els.brightness.disabled = !resolved.enabled;
  els.contrast.disabled = !resolved.enabled;
}

function renderSiteList(store) {
  const hosts = Object.keys(store.sites).sort();
  els.siteList.textContent = '';
  els.noSites.hidden = hosts.length > 0;

  for (const host of hosts) {
    const entry = store.sites[host];
    const li = document.createElement('li');
    li.className = 'site-item' + (entry.enabled ? ' on' : '');

    const dot = document.createElement('span');
    dot.className = 'dot';

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = host; // textContent: no HTML injection from stored keys
    name.title = host;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.addEventListener('click', async () => {
      const current = await getStore();
      await commitAndRender(removeSite(current, host));
    });

    li.append(dot, name, remove);
    els.siteList.appendChild(li);
  }
}

async function render() {
  const store = await getStore();
  if (currentHost) {
    renderControls(resolveSiteSettings(currentHost, store));
  }
  renderSiteList(store);
}

function wireEvents() {
  els.toggle.addEventListener('change', () => {
    patchCurrentSite({ enabled: els.toggle.checked });
  });

  const onSlider = (input, out, key) => {
    // Live label while dragging...
    input.addEventListener('input', () => { out.textContent = input.value; });
    // ...but persist (and update the live page) only on release/commit, to stay
    // well under the sync-storage write-rate limit.
    input.addEventListener('change', () => {
      patchCurrentSite({ [key]: Number(input.value) });
    });
  };
  onSlider(els.brightness, els.brightnessOut, 'brightness');
  onSlider(els.contrast, els.contrastOut, 'contrast');
}

async function main() {
  try {
    currentHost = await getActiveHostname();
  } catch (err) {
    currentHost = '';
    console.error('[adaptive-dark-mode] could not read active tab:', err);
  }

  if (currentHost) {
    els.host.textContent = currentHost;
    wireEvents(); // only wire controls for a real site
  } else {
    // Non-web page (chrome://, file://, etc.): hide per-site controls.
    els.controls.hidden = true;
    els.unsupported.hidden = false;
  }

  try {
    await render();
  } catch (err) {
    showError('Could not load settings.');
    console.error('[adaptive-dark-mode] render failed:', err);
  }
}

main();
