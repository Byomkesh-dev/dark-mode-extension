// Builds loadable, per-browser extension packages into build/chrome and
// build/firefox. Each target gets bundled JS (content/popup/background with
// webextension-polyfill + darkreader inlined), copied static assets, and a
// browser-appropriate manifest.
//
// Chrome MV3 uses background.service_worker; Firefox MV3 uses an event page
// (background.scripts) + a gecko add-on id. The source code is identical.
import { build } from 'esbuild';
import { rm, mkdir, cp, writeFile } from 'node:fs/promises';

const VERSION = '1.0.1';

const base = {
  manifest_version: 3,
  name: 'Adaptive Dark Mode',
  version: VERSION,
  description: 'Adaptive dark mode for any site, with per-site memory and brightness/contrast controls.',
  permissions: ['storage', 'activeTab'],
  action: {
    default_title: 'Adaptive Dark Mode',
    default_popup: 'popup.html',
    default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  },
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  content_scripts: [
    { matches: ['http://*/*', 'https://*/*'], js: ['content.js'], run_at: 'document_start', all_frames: true },
  ],
};

const manifests = {
  chrome: {
    ...base,
    background: { service_worker: 'background.js' },
  },
  firefox: {
    ...base,
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      gecko: { id: 'adaptive-dark-mode@local', strict_min_version: '115.0' },
    },
  },
};

await rm('build', { recursive: true, force: true });

for (const [target, manifest] of Object.entries(manifests)) {
  const outdir = `build/${target}`;
  await mkdir(`${outdir}/icons`, { recursive: true });

  await build({
    entryPoints: {
      content: 'src/content/index.js',
      popup: 'src/popup/popup.js',
      background: 'src/background/service-worker.js',
    },
    bundle: true,
    format: 'iife',
    target: ['chrome110', 'firefox115'],
    outdir,
    legalComments: 'none',
    logLevel: 'info',
  });

  await cp('src/popup/popup.html', `${outdir}/popup.html`);
  await cp('src/popup/popup.css', `${outdir}/popup.css`);
  await cp('icons', `${outdir}/icons`, { recursive: true });
  await writeFile(`${outdir}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');

  console.log(`Built ${outdir}/ (manifest + content.js, popup.js, background.js, assets)`);
}
