// Bundles the Electron main process and preload. koffi stays external (native, unpacked from asar).
import { build } from 'esbuild'

const test = process.argv.includes('--test')
const common = { bundle: true, platform: 'node', target: 'node22', format: 'cjs', logLevel: 'warning', legalComments: 'none' }

if (test) {
  await build({ ...common, entryPoints: ['test/tracker.test.ts'], outfile: 'dist/tracker.test.cjs' })
  await build({ ...common, entryPoints: ['test/smoke.ts'], outfile: 'dist/smoke.cjs', external: ['koffi'] })
} else {
  await build({ ...common, entryPoints: ['src/main.ts'], outfile: 'dist/main.cjs', external: ['electron', 'koffi'] })
  await build({ ...common, entryPoints: ['src/preload.ts'], outfile: 'dist/preload.cjs', external: ['electron'] })
  console.log('built dist/main.cjs, dist/preload.cjs')
}
