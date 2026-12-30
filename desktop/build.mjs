// Bundles the Electron main process and preload. koffi stays external (native, unpacked from asar).
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'

const test = process.argv.includes('--test')
const common = { bundle: true, platform: 'node', target: 'node22', format: 'cjs', logLevel: 'warning', legalComments: 'none' }

if (test) {
  await build({ ...common, entryPoints: ['test/tracker.test.ts'], outfile: 'dist/tracker.test.cjs' })
  await build({ ...common, format: 'esm', entryPoints: ['test/browsers.test.ts'], outfile: 'dist/browsers.test.mjs' })
  await build({ ...common, entryPoints: ['test/identity.test.ts'], outfile: 'dist/identity.test.cjs' })
  await build({ ...common, entryPoints: ['test/smoke.ts'], outfile: 'dist/smoke.cjs', external: ['koffi'] })
} else {
  await build({ ...common, entryPoints: ['src/main.ts'], outfile: 'dist/main.cjs', external: ['electron', 'koffi', 'electron-updater'] })
  await build({ ...common, entryPoints: ['src/preload.ts'], outfile: 'dist/preload.cjs', external: ['electron'] })
  // The block window and the pause: their own page script and preload, and the dashboard's M3 tokens and components at a computer's sizes.
  await build({ ...common, entryPoints: ['src/windows/preload.ts'], outfile: 'dist/window-preload.cjs', external: ['electron'] })
  await build({ bundle: true, platform: 'browser', format: 'iife', target: 'chrome130', logLevel: 'warning', legalComments: 'none', entryPoints: ['src/windows/window.ts'], outfile: 'dist/window.js' })
  mkdirSync('dist', { recursive: true })
  const css = ['../web/src/styles/tokens.css', '../web/src/styles/themes.css', '../web/src/styles/base.css', '../web/src/styles/pc-tokens.css', '../web/src/styles/pc-small.css', 'src/windows/window.css'].map((f) => readFileSync(f, 'utf8')).join('\n')
  writeFileSync('dist/window.css', css)
  // The Playful style's font (SIL OFL, with its licence) and the scalloped badge, beside window.css.
  mkdirSync('dist/fonts', { recursive: true })
  for (const f of ['bricolage-grotesque.woff2', 'bricolage-grotesque-OFL.txt']) copyFileSync(`../web/src/assets/fonts/${f}`, `dist/fonts/${f}`)
  copyFileSync('../web/src/assets/scallop.svg', 'dist/scallop.svg')
  console.log('built dist/main.cjs, dist/preload.cjs, dist/window.js, dist/window.css')
}
