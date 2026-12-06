// Bundles main.ts (and the shared dashboard code it uses) into index.ts, the file Supabase deploys.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url))
await build({ entryPoints: [here + 'main.ts'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', outfile: here + 'index.ts',
  banner: { js: '// @ts-nocheck\n// Generated from main.ts by build.mjs; edit main.ts.' } })
