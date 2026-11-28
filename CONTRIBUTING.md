# Contributing to Adaptive Dark Mode

Thanks for your interest in improving this extension! This guide covers how to
set up the project, make changes, and submit them.

## Prerequisites

- **Node.js 20+** (CI runs on Node 20 and 22)
- **npm** (a `package-lock.json` is committed — use `npm ci` for reproducible installs)
- Chrome or Firefox for manual testing

## Getting started

```bash
git clone https://github.com/Byomkesh-dev/dark-mode-extension.git
cd dark-mode-extension
npm ci
```

## Development workflow

Build both the Chrome (MV3) and Firefox bundles:

```bash
npm run build
```

Output lands in `build/chrome/` and `build/firefox/` (both git-ignored).

Load the unpacked extension to test by hand:

- **Chrome** — go to `chrome://extensions`, enable *Developer mode*, click
  *Load unpacked*, and select `build/chrome/`.
- **Firefox** — go to `about:debugging#/runtime/this-firefox`, click
  *Load Temporary Add-on*, and select `build/firefox/manifest.json`.

Reload the extension (and the target page) after each rebuild.

## Testing

Tests use [Vitest](https://vitest.dev/).

```bash
npm test            # run the suite once
npm run test:watch  # re-run on change
npm run coverage    # run with a coverage report
```

Please add or update tests for any behavior you change, and make sure
`npm test` passes before opening a pull request.

## Project structure

```
src/
  background/   # MV3 service worker
  content/      # content script injected into pages
  lib/          # theme logic, storage, cross-browser shim
  popup/        # popup UI (html/css/js)
tests/          # Vitest unit tests
build.mjs       # esbuild-based build for Chrome + Firefox
```

## Coding conventions

- ES modules, modern JavaScript.
- Keep functions small and focused; prefer pure, immutable helpers
  (`lib/` logic is unit-tested in isolation).
- Don't introduce remote code — the Dark Reader engine is bundled locally by
  design, and the manifest must stay free of remotely hosted scripts.

## Commit messages

This project follows [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>: <short summary>
```

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `perf`.

Example: `fix: persist per-site toggle across browser restarts`

## Pull requests

1. Fork the repo and create a branch off `main`.
2. Make your change with tests.
3. Run `npm test` and `npm run build` locally.
4. Open a PR against `main` with a clear description of what and why.
5. CI (build + tests on Node 20 and 22) must be green before merge.

## Releases

Releases are automated. Pushing a version tag builds, tests, packages the
Chrome and Firefox zips, and publishes a GitHub release:

```bash
git tag v1.2.3
git push origin v1.2.3
```

Bump the version in both `package.json` and the `VERSION` constant in
`build.mjs` before tagging.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
