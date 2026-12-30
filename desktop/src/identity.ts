/**
 * Which app an exe really is, whatever its file is called (Build 38). Renaming Photoshop.exe to
 * notes.exe used to get it past a block, because blocks and usage go by the exe's file name. Now
 * every exe is recognised by things a rename doesn't touch, in this order:
 *
 * 1. Its fingerprint (size + a hash of its start and end). Every exe Gatekeeper sees is remembered
 *    under the name it was first seen with, so a renamed copy, anywhere, is the same app again.
 * 2. Its built-in identity from the version info: the original file name, internal name,
 *    description (what Task Manager shows), product and company. Only when that's specific: engine
 *    and runtime values that many programs share ("UnityPlayer", "Electron", "Java") never count.
 * 3. For an exe with no usable version info (many games), its folder: a new exe in a game's own
 *    folder also answers to the names of the exes already known there. Broad folders (Program
 *    Files, Downloads, the Steam library…) never count.
 *
 * The result is the name to use everywhere (`app`, the name it was first seen with, so usage and
 * saved blocks keep their keys) and other names it answers to (`aka`: its original file name, and
 * for 3. the folder's other exes), which App rules and quick blocks also match. Pure logic: the file
 * reads are passed in, so it runs in tests anywhere.
 */

export interface VersionInfo {
  originalFilename?: string
  internalName?: string
  fileDescription?: string
  productName?: string
  companyName?: string
}

export interface ExeFile {
  /** Full path, as Windows gives it. */
  path: string
  /** Size in bytes (part of the fingerprint). */
  size: number
  /** Version info, or null when it has none. */
  ver: VersionInfo | null
  /** The fingerprint, read only when needed (it reads the file). Null when it can't be read. */
  fingerprint: () => string | null
}

export interface Identity {
  app: string
  aka: string[]
}

/** What's remembered between runs (identities.json). */
export interface IdentityTable {
  /** fingerprint -> name first seen */
  byPrint: Record<string, string>
  /** built-in identity -> name first seen */
  byVer: Record<string, string>
  /** folder (lower case) -> names of exes there that have no usable version info */
  byDir: Record<string, string[]>
}

export const emptyTable = (): IdentityTable => ({ byPrint: {}, byVer: {}, byDir: {} })

const MAX_ENTRIES = 3000

/** Values many unrelated programs share: an engine, a runtime, a host, a placeholder. */
const GENERIC = new Set([
  'unity', 'unityplayer', 'unity player', 'unity technologies', 'unity technologies aps', 'unreal', 'unreal engine', 'ue4', 'ue5', 'ue4game', 'ue5game',
  'ue4game-win64-shipping', 'godot', 'godot engine', 'game', 'launcher', 'application', 'app', 'program', 'setup', 'installer', 'main',
  'electron', 'nw', 'nw.js', 'cef', 'chromium', 'java', 'javaw', 'java(tm) platform se binary', 'openjdk platform binary', 'python', 'pythonw',
  'node', 'node.js', 'dotnet', '.net host', 'apphost', 'mono', 'love', 'renpy', 'gamemaker', 'yoyo games', 'rpg maker', 'game.exe', 'nwjs',
  'windows host process', 'application frame host', 'host process for windows services', 'windows command processor', 'console window host',
  'microsoft® windows® operating system', 'microsoft windows operating system', 'microsoft corporation',
])

function clean(v: string | undefined): string {
  return (v ?? '').replace(/\0/g, '').trim().toLowerCase()
}

const bare = (v: string) => v.replace(/\.(exe|dll|bin)$/i, '')

/** True when a version-info value says nothing about which program this is. */
export function generic(v: string | undefined): boolean {
  const s = clean(v)
  return s.length < 3 || GENERIC.has(s) || GENERIC.has(bare(s)) || /^(ue[45]|unreal)/.test(s) || /^version\s*\d|^\d[\d.\s,]*$/.test(s)
}

/** The exe name a version info says it was built as ("photoshop.exe"), if that's specific. */
export function originalName(ver: VersionInfo | null): string | null {
  for (const v of [ver?.originalFilename, ver?.internalName]) {
    const s = clean(v)
    if (!s || generic(s)) continue
    const name = /\.[a-z0-9]{2,4}$/.test(s) ? s : `${s}.exe`
    if (name.endsWith('.exe') && !/[\\/]/.test(name)) return name
  }
  return null
}

/** The built-in identity, when the version info names this program specifically; else null. */
export function versionKey(ver: VersionInfo | null): string | null {
  if (!ver || !originalName(ver)) return null
  const parts = [ver.originalFilename, ver.internalName, ver.fileDescription, ver.productName, ver.companyName].map(clean)
  return parts.join('|')
}

export function exeName(path: string): string {
  return (path.split(/[\\/]/).pop() ?? path).toLowerCase()
}

export function folderOf(path: string): string {
  const parts = path.replace(/\//g, '\\').split('\\')
  parts.pop()
  return parts.join('\\').toLowerCase()
}

/** Folders too broad to stand for one app. */
const BROAD = new Set(['program files', 'program files (x86)', 'programdata', 'windows', 'system32', 'syswow64', 'users', 'desktop', 'downloads',
  'documents', 'appdata', 'local', 'roaming', 'locallow', 'programs', 'temp', 'tmp', 'common', 'steamapps', 'steam', 'steamlibrary', 'epic games',
  'games', 'onedrive', 'public', 'pictures', 'videos', 'music', 'bin', 'apps', 'tools', 'portable', 'gog games', 'xboxgames', 'windowsapps'])

export function broadFolder(dir: string): boolean {
  const parts = dir.toLowerCase().split('\\').filter(Boolean)
  if (parts.length <= 1) return true // a drive root
  if (parts[1] === 'windows') return true
  // C:\Users\name itself
  if (parts.length === 3 && parts[1] === 'users') return true
  return BROAD.has(parts[parts.length - 1])
}

function remember(map: Record<string, string>, key: string, name: string): boolean {
  if (map[key]) return false
  const keys = Object.keys(map)
  if (keys.length >= MAX_ENTRIES) delete map[keys[0]]
  map[key] = name
  return true
}

export class Identities {
  table: IdentityTable
  /** True when the table changed since the last save. */
  dirty = false

  constructor(table?: Partial<IdentityTable> | null) {
    this.table = { ...emptyTable(), ...(table ?? {}) }
  }

  resolve(f: ExeFile): Identity {
    const name = exeName(f.path)
    const t = this.table
    const orig = originalName(f.ver)
    const key = versionKey(f.ver)
    const print = f.fingerprint()
    const dir = folderOf(f.path)
    const aka = new Set<string>()
    if (orig && orig !== name) aka.add(orig)

    // 1. The same file, renamed or copied.
    let app = print ? t.byPrint[print] : undefined
    // 2. The same program (another build of it), by its built-in identity.
    if (!app && key) app = t.byVer[key]
    if (!app) {
      app = name
      // 3. No usable version info: a new exe in a game's own folder also answers to the ones known there.
      if (!key && !broadFolder(dir)) for (const n of t.byDir[dir] ?? []) if (n !== name) aka.add(n)
    }

    // Learn it, under the name it was first seen with.
    if (print && remember(t.byPrint, print, app)) this.dirty = true
    if (key && remember(t.byVer, key, app)) this.dirty = true
    if (!key && !broadFolder(dir) && app === name) {
      const known = t.byDir[dir] ?? []
      if (!known.includes(name) && known.length < 20) {
        if (!t.byDir[dir] && Object.keys(t.byDir).length >= MAX_ENTRIES) delete t.byDir[Object.keys(t.byDir)[0]]
        t.byDir[dir] = [...known, name]
        this.dirty = true
      }
    }
    if (app !== name) aka.add(name)
    aka.delete(app)
    return { app, aka: [...aka] }
  }
}

/**
 * The version info's strings, from a raw version resource (as GetFileVersionInfoW returns it).
 * Parsing it here avoids pointer juggling with VerQueryValueW.
 */
export function versionStrings(block: Buffer): VersionInfo | null {
  const read = (k: string) => versionString(block, k) ?? undefined
  const ver: VersionInfo = {
    originalFilename: read('OriginalFilename'),
    internalName: read('InternalName'),
    fileDescription: read('FileDescription'),
    productName: read('ProductName'),
    companyName: read('CompanyName'),
  }
  return Object.values(ver).some(Boolean) ? ver : null
}

export function versionString(block: Buffer, name: string): string | null {
  const key = Buffer.from(`${name}\0`, 'utf16le')
  const at = block.indexOf(key)
  if (at < 6) return null
  const words = block.readUInt16LE(at - 4) // wValueLength, in characters
  let v = at + key.length
  v = (v + 3) & ~3 // values are 32-bit aligned
  if (words <= 1 || v >= block.length) return null
  const s = block
    .toString('utf16le', v, Math.min(block.length, v + (words - 1) * 2))
    .replace(/\0.*$/s, '')
    .trim()
  return s || null
}
