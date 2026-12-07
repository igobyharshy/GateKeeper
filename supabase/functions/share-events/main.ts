// share-events (Build 29): one day of an owner's events for a partner, categorized with the owner's
// own rules (the same code as the dashboard) and then stripped of what the owner doesn't share.
// Raw events never reach a partner any other way (share_events is revoked; share_pack is service-only).
// Built to index.ts with: node supabase/functions/share-events/build.mjs
import { browserOfWindow, indexCategories, isPhoneBrowser, makeCategorizer } from '../../../shared/stats'
import type { Category, UsageRow } from '../../../shared/model'
import { fillPhoneMedia } from '../../../shared/overlap'

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void }

interface Scope { categories: boolean; apps: boolean; titles: boolean; addresses: boolean; devices: boolean; timeline: boolean }
interface RawEvent {
  device_id: string; source: UsageRow['source']; app: string; app_name: string | null; title: string | null; domain: string | null
  url: string | null; yt_channel: string | null; yt_category: string | null; started_at: string; duration_s: number
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

function serviceKey(): string {
  const k = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (k) return k
  try { return Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'))[0] as string } catch { return '' }
}

/** A stable stand-in for a hidden name: the same app always gets the same one, and it can't be reversed. */
async function token(key: CryptoKey, kind: string, v: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${kind}|${v.toLowerCase()}`)))
  return `${kind}-${[...sig.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const base = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const svc = serviceKey()
    const auth = req.headers.get('Authorization') ?? ''
    const who = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon || svc } })
    if (!who.ok) return json({ error: 'Sign in first' }, 401)
    const viewer = (await who.json()).id as string
    const { id, from, to } = (await req.json()) as { id: string; from: string; to: string }
    const res = await fetch(`${base}/rest/v1/rpc/share_pack`, {
      method: 'POST',
      headers: { apikey: svc, ...(svc.startsWith('ey') ? { Authorization: `Bearer ${svc}` } : {}), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_viewer: viewer, p_id: id, p_from: from, p_to: to }),
    })
    if (!res.ok) return json({ error: (await res.json().catch(() => ({})))?.message ?? 'Not shared with you' }, 403)
    const pack = (await res.json()) as { scope: Scope; uncategorized: number | null; categories: Category[]; events: RawEvent[] }
    const sc = pack.scope
    const idx = indexCategories(pack.categories.map((c) => ({ ...c, rules: c.rules ?? [] })), pack.uncategorized ?? 5)
    const cat = makeCategorizer(idx)
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${svc}|${id}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const memo = new Map<string, Promise<string>>()
    const tok = (kind: string, v: string) => { const k = `${kind}|${v}`; let t = memo.get(k); if (!t) memo.set(k, (t = token(key, kind, v))); return t }
    const out = []
    // What played in a phone's browser belongs to the site it showed (Build 35), before it's categorized.
    fillPhoneMedia(pack.events.map((e) => Object.assign(e, { s: Date.parse(e.started_at) })))
    for (const e of pack.events) {
      const c = cat({ ...e, seconds: e.duration_s } as UsageRow)
      const ev = { ...e, cat: c }
      if (!sc.apps) {
        // Browsers stay named (a site's app is its browser): the dashboard needs them to tell a browser's
        // window from the site in it, and never shows them as apps.
        if (!(e.source === 'web' || (e.source === 'window' && browserOfWindow(e.app)) || (e.source === 'app' && isPhoneBrowser(e.app)))) { ev.app = await tok('app', e.app); ev.app_name = null }
        ev.domain = e.domain ? await tok('site', e.domain) : null
      }
      if (!sc.apps || !sc.titles) { ev.title = null; ev.yt_channel = null; ev.yt_category = null }
      if (!sc.apps || !sc.addresses) ev.url = null
      out.push(ev)
    }
    return json({ scope: sc, events: out })
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500)
  }
})
