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
  content_scripts: [
    { matches: ['http://*/*', 'https://*/*'], js: ['content.js'], run_at: 'document_idle' },
    // Hide distractions: before YouTube/Instagram/Reddit paint, also in embedded YouTube players.
    {
      matches: [
        'https://www.youtube.com/*', 'https://m.youtube.com/*', 'https://www.youtube-nocookie.com/*', 'https://www.instagram.com/*',
        'https://www.reddit.com/*', 'https://reddit.com/*', 'https://sh.reddit.com/*',
        'https://x.com/*', 'https://mobile.x.com/*', 'https://twitter.com/*', 'https://mobile.twitter.com/*',
      ],
      css: ['declutter.css'],
      js: ['declutter.js'],
      run_at: 'document_start',
      all_frames: true,
    },
  ],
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
        // 140 is the first Firefox that reads data_collection_permissions (AMO warns below it).
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['browsingActivity', 'websiteActivity', 'websiteContent'] },
      },
      // Firefox for Android takes the same add-on (it must be signed by Mozilla to install there);
      // 142 is the first that reads data_collection_permissions.
      gecko_android: { strict_min_version: '142.0' },
    },
  },
}

rmSync('dist', { recursive: true, force: true })

// declutter.css comes from the rules in src/declutter-rules.ts.
await build({ entryPoints: ['src/declutter-rules.ts'], bundle: true, format: 'esm', platform: 'node', outfile: 'dist/.rules.mjs', logLevel: 'warning' })
const declutterCss = (await import(new URL('./dist/.rules.mjs', import.meta.url).href)).buildCss()
rmSync('dist/.rules.mjs')
for (const [target, manifest] of Object.entries(manifests)) {
  const out = `dist/${target}`
  mkdirSync(out, { recursive: true })
  await build({
    entryPoints: ['src/background.ts', 'src/content.ts', 'src/declutter.ts', 'src/popup.ts', 'src/block.ts'],
    bundle: true,
    format: 'iife',
    target: target === 'firefox' ? 'firefox140' : 'chrome120',
    outdir: out,
    minify: false,
    legalComments: 'none',
    logLevel: 'warning',
  })
  for (const f of ['popup.html', 'block.html']) cpSync(`src/${f}`, `${out}/${f}`)
  // One stylesheet: the dashboard's tokens, 12 colour themes and base components, plus the extension's own.
  const css = ['../web/src/styles/tokens.css', '../web/src/styles/themes.css', '../web/src/styles/base.css', 'src/ui.css'].map((f) => readFileSync(f, 'utf8')).join('\n')
  writeFileSync(`${out}/styles.css`, css)
  writeFileSync(`${out}/declutter.css`, declutterCss)
  cpSync('icons', `${out}/icons`, { recursive: true })
  cpSync('fonts', `${out}/fonts`, { recursive: true })
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2))
  const file = target === 'firefox' ? 'gatekeeper-firefox.xpi' : 'gatekeeper-chrome.zip'
  execFileSync('zip', ['-qr', `../${file}`, '.'], { cwd: out })
  console.log(`built ${file} (${version})`)
}

// The source package addons.mozilla.org asks for (the add-on is bundled), with build steps in SOURCE.md.
const source = [
  'extension/SOURCE.md', 'extension/build.mjs', 'extension/package.json', 'extension/package-lock.json', 'extension/tsconfig.json',
  'extension/src', 'extension/test', 'extension/icons', 'extension/fonts', 'shared',
  'web/src/styles/tokens.css', 'web/src/styles/themes.css', 'web/src/styles/base.css',
]
execFileSync('zip', ['-qr', 'extension/dist/gatekeeper-source.zip', ...source, '-x', '*/node_modules/*'], { cwd: '..' })
console.log('built gatekeeper-source.zip')
