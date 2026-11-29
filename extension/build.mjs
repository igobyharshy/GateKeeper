// Builds the extension for Chrome (and Edge) and Firefox from one source:
// dist/chrome, dist/firefox, then dist/gatekeeper-chrome.zip and dist/gatekeeper-firefox.xpi.
import { build } from 'esbuild'
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const buildNo = process.env.BUILD_NUMBER || pkg.version.split('.')[0]
const version = `${pkg.version.split('.')[0]}.${process.env.GITHUB_RUN_NUMBER || 0}`

const common = {
  name: 'Gatekeeper',
  short_name: 'Gatekeeper',
  description: 'Screen time, stats and site blocking across your phone, PC and browsers.',
  version,
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  action: { default_popup: 'popup.html', default_title: 'Gatekeeper', default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' } },
  permissions: ['tabs', 'storage', 'alarms', 'idle', 'webNavigation'],
  host_permissions: ['<all_urls>'],
  content_scripts: [{ matches: ['http://*/*', 'https://*/*'], js: ['content.js'], run_at: 'document_idle' }],
}

const manifests = {
  chrome: {
    manifest_version: 3,
    ...common,
    version_name: `Build ${buildNo}`,
    minimum_chrome_version: '120',
    background: { service_worker: 'background.js' },
  },
  firefox: {
    manifest_version: 3,
    ...common,
    background: { scripts: ['background.js'] },
    browser_specific_settings: {
      gecko: {
        id: 'gatekeeper@igobyharshy',
        strict_min_version: '128.0',
        data_collection_permissions: { required: ['browsingActivity', 'websiteActivity', 'websiteContent'] },
      },
    },
  },
}

rmSync('dist', { recursive: true, force: true })
for (const [target, manifest] of Object.entries(manifests)) {
  const out = `dist/${target}`
  mkdirSync(out, { recursive: true })
  await build({
    entryPoints: ['src/background.ts', 'src/content.ts', 'src/popup.ts', 'src/block.ts'],
    bundle: true,
    format: 'iife',
    target: target === 'firefox' ? 'firefox128' : 'chrome120',
    outdir: out,
    minify: false,
    legalComments: 'none',
    logLevel: 'warning',
  })
  for (const f of ['popup.html', 'block.html']) cpSync(`src/${f}`, `${out}/${f}`)
  // One stylesheet: the dashboard's tokens, 12 colour themes and base components, plus the extension's own.
  const css = ['../web/src/styles/tokens.css', '../web/src/styles/themes.css', '../web/src/styles/base.css', 'src/ui.css'].map((f) => readFileSync(f, 'utf8')).join('\n')
  writeFileSync(`${out}/styles.css`, css)
  cpSync('icons', `${out}/icons`, { recursive: true })
  cpSync('fonts', `${out}/fonts`, { recursive: true })
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2))
  const file = target === 'firefox' ? 'gatekeeper-firefox.xpi' : 'gatekeeper-chrome.zip'
  execFileSync('zip', ['-qr', `../${file}`, '.'], { cwd: out })
  console.log(`built ${file} (${version})`)
}
