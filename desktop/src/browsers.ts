/**
 * Gatekeeper in this computer's browsers, locked there by browser policy (the way schools and companies do it):
 * the browser installs the extension itself, keeps it updated, and offers no way to turn it off or remove it.
 *
 * - Chrome, Brave and Edge install it from their store (on a home PC they force-install only from there), and
 *   update it from there. Chrome and Brave share the Chrome Web Store copy; Edge has its own.
 * - Firefox installs the copy that ships inside this app (resources/extensions), and installs it again whenever
 *   that file changes, so it updates with the app. Release Firefox installs it only once Mozilla has signed it.
 * - Private windows: Firefox runs it there. Chrome and Edge can't be told to; instead their private windows stay
 *   closed until you allow Gatekeeper in them (chrome://extensions › Details › Allow in Incognito).
 *
 * Policies live under HKEY_LOCAL_MACHINE, so locking and unlocking ask Windows for administrator rights
 * (one prompt each). Reading them doesn't. Nothing here touches other extensions or other policies:
 * lists and Firefox's ExtensionSettings are merged, and only Gatekeeper's own entries are taken out.
 * This file has no Electron in it, so the tests run anywhere; main.ts runs the scripts.
 */
import { execFile } from 'node:child_process'

/** The store ids, once the extension is listed. Empty: that browser can't be locked yet. */
export const STORE_IDS = { chrome: '', edge: '' }
export const FIREFOX_ID = 'gatekeeper@igobyharshy'

const CWS_UPDATE = 'https://clients2.google.com/service/update2/crx'
const EDGE_UPDATE = 'https://edge.microsoft.com/extensionwebstorebase/v1/crx'

export type BrowserKey = 'chrome' | 'edge' | 'brave' | 'firefox'

interface Chromium { key: BrowserKey; name: string; exe: string; policy: string; store: 'chrome' | 'edge'; update: string; privateList: string }
interface Gecko { key: 'firefox'; name: string; exe: string; policy: string }
type Browser = Chromium | Gecko

const POL = 'SOFTWARE\\Policies\\'
export const BROWSERS: Browser[] = [
  { key: 'chrome', name: 'Chrome', exe: 'chrome.exe', policy: POL + 'Google\\Chrome', store: 'chrome', update: CWS_UPDATE, privateList: 'MandatoryExtensionsForIncognitoNavigation' },
  { key: 'edge', name: 'Edge', exe: 'msedge.exe', policy: POL + 'Microsoft\\Edge', store: 'edge', update: EDGE_UPDATE, privateList: 'MandatoryExtensionsForInPrivateNavigation' },
  { key: 'brave', name: 'Brave', exe: 'brave.exe', policy: POL + 'BraveSoftware\\Brave', store: 'chrome', update: CWS_UPDATE, privateList: 'MandatoryExtensionsForIncognitoNavigation' },
  { key: 'firefox', name: 'Firefox', exe: 'firefox.exe', policy: POL + 'Mozilla\\Firefox' },
]

const isGecko = (b: Browser): b is Gecko => b.key === 'firefox'

/** Where each browser stands: not on this computer, can't be locked yet, locked, or not locked. */
export type BrowserState = 'missing' | 'unavailable' | 'locked' | 'open'
export interface BrowserStatus { key: BrowserKey; name: string; state: BrowserState }

export interface Ids { chrome: string; edge: string; firefoxXpi: string | null }

const idFor = (b: Browser, ids: Ids) => (isGecko(b) ? (ids.firefoxXpi ? FIREFOX_ID : '') : ids[b.store])

// ---- reading (reg.exe, no administrator rights) -----------------------------------------------

export interface RegValue { name: string; type: string; data: string }

/** The values in `reg query <key>`'s output (not its subkeys). */
export function parseRegQuery(out: string): RegValue[] {
  const vals: RegValue[] = []
  for (const line of out.split(/\r?\n/)) {
    const m = /^ {4}(.+?) {4}(REG_[A-Z_]+)(?: {4}(.*))?$/.exec(line)
    if (m) vals.push({ name: m[1], type: m[2], data: m[3] ?? '' })
  }
  return vals
}

/** Is [id] in a policy list (ExtensionInstallForcelist entries are "id;update url")? */
export const listHas = (vals: RegValue[], id: string) => vals.some((v) => v.data === id || v.data.startsWith(id + ';'))

/** Is [id] force-installed in Firefox's ExtensionSettings (REG_MULTI_SZ shows its lines joined by \0)? */
export function firefoxHas(vals: RegValue[], id: string): boolean {
  const v = vals.find((x) => x.name === 'ExtensionSettings')
  if (!v) return false
  try {
    const all = JSON.parse(v.data.split('\\0').join('\n'))
    return all?.[id]?.installation_mode === 'force_installed'
  } catch {
    return false
  }
}

type Run = (args: string[]) => Promise<{ ok: boolean; out: string }>
const reg: Run = (args) => new Promise((resolve) => {
  execFile('reg.exe', args, { windowsHide: true, encoding: 'utf8' }, (err, out) => resolve({ ok: !err, out: String(out ?? '') }))
})

async function installed(b: Browser, run: Run): Promise<boolean> {
  for (const hive of ['HKLM', 'HKCU']) {
    if ((await run(['query', `${hive}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${b.exe}`, '/ve'])).ok) return true
  }
  return false
}

/** Each browser on this computer and whether Gatekeeper is locked in it. */
export async function browserStatus(ids: Ids, run: Run = reg): Promise<BrowserStatus[]> {
  return Promise.all(BROWSERS.map(async (b): Promise<BrowserStatus> => {
    const base = { key: b.key, name: b.name }
    if (!(await installed(b, run))) return { ...base, state: 'missing' }
    const id = idFor(b, ids)
    if (!id) return { ...base, state: 'unavailable' }
    if (isGecko(b)) return { ...base, state: firefoxHas(parseRegQuery((await run(['query', `HKLM\\${b.policy}`, '/v', 'ExtensionSettings'])).out), id) ? 'locked' : 'open' }
    const list = parseRegQuery((await run(['query', `HKLM\\${b.policy}\\ExtensionInstallForcelist`])).out)
    return { ...base, state: listHas(list, id) ? 'locked' : 'open' }
  }))
}

// ---- writing (a PowerShell script run with administrator rights) ------------------------------

const q = (s: string) => `'${s.replace(/'/g, "''")}'`

/** The helpers both scripts use: lists are kept numbered 1..n with no gaps (Chromium stops reading at a gap). */
const HELPERS = String.raw`
$ErrorActionPreference = 'Stop'
function Set-List($key, $id, $entry) {
  $kept = @()
  if (Test-Path $key) {
    $item = Get-Item $key
    $names = @($item.GetValueNames() | Where-Object { $_ -match '^\d+$' } | Sort-Object { [int]$_ })
    foreach ($n in $names) { $v = [string]$item.GetValue($n); if (-not ($v -eq $id -or $v.StartsWith("$id;"))) { $kept += $v } }
    foreach ($n in $names) { Remove-ItemProperty -Path $key -Name $n }
  }
  if ($entry) { $kept += $entry }
  if ($kept.Count -eq 0) { if (Test-Path $key) { if (@((Get-Item $key).GetValueNames()).Count -eq 0) { Remove-Item -Path $key } }; return }
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  for ($i = 0; $i -lt $kept.Count; $i++) { New-ItemProperty -Path $key -Name ([string]($i + 1)) -Value $kept[$i] -PropertyType String -Force | Out-Null }
}
function Set-Firefox($key, $id, $json) {
  $all = New-Object PSObject
  if (Test-Path $key) {
    $raw = (Get-ItemProperty -Path $key -Name ExtensionSettings -ErrorAction SilentlyContinue).ExtensionSettings
    $text = (@($raw) -join [char]10).Trim()
    if ($text) { $all = $text | ConvertFrom-Json }
  }
  $all.PSObject.Properties.Remove($id)
  if ($json) { $all | Add-Member -NotePropertyName $id -NotePropertyValue ($json | ConvertFrom-Json) }
  if (@($all.PSObject.Properties).Count -eq 0) {
    if (Test-Path $key) { Remove-ItemProperty -Path $key -Name ExtensionSettings -ErrorAction SilentlyContinue }
    return
  }
  if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
  New-ItemProperty -Path $key -Name ExtensionSettings -Value @(($all | ConvertTo-Json -Depth 20 -Compress)) -PropertyType MultiString -Force | Out-Null
}
`

/** C:\\Users\\A B\\x.xpi → file:///C:/Users/A%20B/x.xpi (a Windows path, wherever this runs). */
export const fileUrl = (path: string) =>
  'file:///' + path.replace(/\\/g, '/').split('/').map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg))).join('/')

/** What Firefox is told: install the app's own copy, everywhere, private windows too. */
export function firefoxEntry(xpi: string) {
  return { installation_mode: 'force_installed', install_url: fileUrl(xpi), private_browsing: true, default_area: 'navbar' }
}

/** Locks Gatekeeper in every browser it can be locked in ([lock] true), or takes it out of all of them. */
export function policyScript(lock: boolean, ids: Ids): string {
  const lines = [HELPERS]
  for (const b of BROWSERS) {
    if (isGecko(b)) {
      const entry = lock && ids.firefoxXpi ? q(JSON.stringify(firefoxEntry(ids.firefoxXpi))) : "''"
      lines.push(`Set-Firefox ${q(`HKLM:\\${b.policy}`)} ${q(FIREFOX_ID)} ${entry}`)
      continue
    }
    const id = ids[b.store]
    if (!id) continue
    lines.push(`Set-List ${q(`HKLM:\\${b.policy}\\ExtensionInstallForcelist`)} ${q(id)} ${lock ? q(`${id};${b.update}`) : "''"}`)
    lines.push(`Set-List ${q(`HKLM:\\${b.policy}\\${b.privateList}`)} ${q(id)} ${lock ? q(id) : "''"}`)
  }
  lines.push('exit 0')
  return lines.join('\r\n')
}

/**
 * Runs a script as administrator: Windows asks first. Resolves 'done', 'declined' (No on Windows' prompt)
 * or 'failed'. The script is a file because Start-Process -Verb RunAs can't pass one through a pipe.
 */
export function runElevated(scriptPath: string): Promise<'done' | 'declined' | 'failed'> {
  const inner = `-NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`
  const outer = `try { $p = Start-Process -FilePath powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList ${q(inner)}; exit $p.ExitCode } catch { exit 1223 }`
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', outer], { windowsHide: true }, (err) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0
      resolve(code === 0 ? 'done' : code === 1223 ? 'declined' : 'failed')
    })
  })
}
