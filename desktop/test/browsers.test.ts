// Gatekeeper in the browsers (src/browsers.ts): reading reg.exe's output and the script that locks and unlocks.
// On Windows (CI) it also runs the scripts for real against HKEY_LOCAL_MACHINE, with made-up store ids,
// and checks that other extensions' entries and other policies are left as they were.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FIREFOX_ID, browserStatus, fileUrl, firefoxHas, listHas, parseRegQuery, policyScript } from '../src/browsers'

const out = [
  '',
  'HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Google\\Chrome\\ExtensionInstallForcelist',
  '    1    REG_SZ    other;https://example.com/u',
  '    2    REG_SZ    aaaa;https://clients2.google.com/service/update2/crx',
  '',
].join('\r\n')
const vals = parseRegQuery(out)
assert.equal(vals.length, 2)
assert.deepEqual(vals[1], { name: '2', type: 'REG_SZ', data: 'aaaa;https://clients2.google.com/service/update2/crx' })
assert.ok(listHas(vals, 'aaaa'))
assert.ok(!listHas(vals, 'aaa'))

const ff = parseRegQuery(`    ExtensionSettings    REG_MULTI_SZ    {"${FIREFOX_ID}":{"installation_mode":"force_installed"}}\\0`)
assert.ok(firefoxHas(ff, FIREFOX_ID))
assert.ok(!firefoxHas(parseRegQuery('    ExtensionSettings    REG_MULTI_SZ    {"x":{}}'), FIREFOX_ID))

assert.equal(fileUrl('C:\\Users\\A B\\AppData\\Local\\Programs\\Gatekeeper\\resources\\extensions\\gatekeeper-firefox.xpi'),
  'file:///C:/Users/A%20B/AppData/Local/Programs/Gatekeeper/resources/extensions/gatekeeper-firefox.xpi')

// Without store ids only Firefox is touched; quotes in a path can't break out of the script's strings.
const noStore = policyScript(true, { chrome: '', edge: '', firefoxXpi: "C:\\it's\\g.xpi" })
assert.ok(!noStore.includes('ExtensionInstallForcelist'))
assert.ok(noStore.includes("it''s"))
const both = policyScript(true, { chrome: 'aaaa', edge: 'bbbb', firefoxXpi: null })
assert.ok(both.includes("'aaaa;https://clients2.google.com/service/update2/crx'"))
assert.ok(both.includes('Microsoft\\Edge\\MandatoryExtensionsForInPrivateNavigation'))
assert.ok(both.includes(`Set-Firefox 'HKLM:\\SOFTWARE\\Policies\\Mozilla\\Firefox' '${FIREFOX_ID}' ''`), 'no xpi: Firefox is taken out, not locked')
console.log('browser tests passed')

if (process.platform === 'win32') {
  const reg = (...a: string[]) => execFileSync('reg.exe', a, { encoding: 'utf8' })
  const ps = (script: string) => {
    const f = join(mkdtempSync(join(tmpdir(), 'gk-')), 's.ps1')
    writeFileSync(f, script)
    execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio: 'inherit' })
  }
  const CH = 'HKLM\\SOFTWARE\\Policies\\Google\\Chrome'
  const FF = 'HKLM\\SOFTWARE\\Policies\\Mozilla\\Firefox'
  // Someone else's policies, there before Gatekeeper.
  reg('add', `${CH}\\ExtensionInstallForcelist`, '/v', '1', '/t', 'REG_SZ', '/d', 'other;https://example.com/u', '/f')
  reg('add', FF, '/v', 'ExtensionSettings', '/t', 'REG_MULTI_SZ', '/d', '{"other@x":{"installation_mode":"allowed"}}', '/f')
  const ids = { chrome: 'aaaa', edge: 'bbbb', firefoxXpi: 'C:\\Program Files\\Gatekeeper\\gatekeeper-firefox.xpi' }

  ps(policyScript(true, ids))
  ps(policyScript(true, ids)) // twice: still one entry each
  const list = parseRegQuery(reg('query', `${CH}\\ExtensionInstallForcelist`))
  assert.deepEqual(list.map((v) => [v.name, v.data]), [['1', 'other;https://example.com/u'], ['2', 'aaaa;https://clients2.google.com/service/update2/crx']])
  const ffv = parseRegQuery(reg('query', FF, '/v', 'ExtensionSettings'))
  assert.ok(firefoxHas(ffv, FIREFOX_ID))
  assert.ok(ffv[0].data.includes('other@x'))
  assert.ok(ffv[0].data.includes('"private_browsing":true'))
  const st = await browserStatus(ids)
  console.log('status after lock:', JSON.stringify(st))
  for (const b of st) assert.ok(b.state === 'locked' || b.state === 'missing', `${b.name}: ${b.state}`)

  ps(policyScript(false, ids))
  assert.deepEqual(parseRegQuery(reg('query', `${CH}\\ExtensionInstallForcelist`)).map((v) => v.data), ['other;https://example.com/u'])
  const after = parseRegQuery(reg('query', FF, '/v', 'ExtensionSettings'))
  assert.ok(!firefoxHas(after, FIREFOX_ID) && after[0].data.includes('other@x'))
  for (const b of await browserStatus(ids)) assert.ok(b.state === 'open' || b.state === 'missing', `${b.name}: ${b.state}`)
  // Leave the runner as it was.
  reg('delete', CH, '/f')
  reg('delete', FF, '/f')
  console.log('browser policy tests passed on Windows')
}
