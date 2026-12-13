# Gatekeeper extension: source code and build steps

This is the source of the Gatekeeper browser extension. The files in the add-on are built from
it with [esbuild](https://esbuild.github.io/): TypeScript is compiled and bundled, but **not
minified**. No other tools or generated code are involved.

## What's in this package

- `extension/src/`: the extension's own code (background, content scripts, popup, block page).
- `extension/build.mjs`: the build script. It also writes `manifest.json`.
- `extension/icons/`, `extension/fonts/`: images and the Roboto font, copied as they are.
- `shared/`: code shared with the Gatekeeper dashboard (rules, profiles, the adult-site list).
- `web/src/styles/tokens.css`, `themes.css`, `base.css`: the dashboard's styles, joined into the
  extension's `styles.css`.

## Build

Needs Node.js 22 (or newer), npm, and the `zip` command (Linux or macOS).

```bash
cd extension
npm ci
GITHUB_RUN_NUMBER=<n> npm run build
```

`<n>` is the last number of the add-on's version: for version `23.41` use `GITHUB_RUN_NUMBER=41`.
It only sets the version in `manifest.json`.

The Firefox add-on is then in `extension/dist/firefox/` (and zipped as
`extension/dist/gatekeeper-firefox.xpi`).
