// Writes app/src/main/assets/adult.json from shared/adult.ts, so the phone blocks the same sites
// as the extension. Run after changing the lists: node tools/adult/phone-asset.mjs
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../', import.meta.url))
const out = await build({ stdin: { contents: "import { phoneAdultLists } from './shared/adult'; console.log(JSON.stringify(phoneAdultLists()))", resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', write: false, format: 'esm' })
const code = out.outputFiles[0].text
const lists = await import('data:text/javascript;base64,' + Buffer.from(code.replace('console.log(', 'export default (')).toString('base64'))
writeFileSync(root + 'app/src/main/assets/adult.json', lists.default + '\n')
const l = JSON.parse(lists.default)
console.log('domains', l.domains.length, 'terms', l.hostTerms.length, 'strong', l.strong.length)
