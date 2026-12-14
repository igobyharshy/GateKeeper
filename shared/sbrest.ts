/**
 * Tiny Supabase client (auth + PostgREST over fetch) for places where supabase-js is a poor fit:
 * the extension's service worker and the Windows tracker. No dependencies.
 */
export const SUPABASE_URL = 'https://banaxfhwzjdjxojnxhnk.supabase.co'
/** Publishable key: safe to ship in apps; row level security protects the data. */
export const SUPABASE_KEY = 'sb_publishable_SQXlmZdMSareDGNtzzsObg_fQpYAnk-'
export const WEB_APP_URL = 'https://gatekeeper-ten-mocha.vercel.app'

export interface Session {
  access_token: string
  refresh_token: string
  /** seconds since epoch */
  expires_at: number
  user: { id: string; email?: string }
}

export class SbError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<any> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (init.token) headers.Authorization = `Bearer ${init.token}`
  // Never hang: the extension runs everything through one queue, so a stuck request would stall blocking.
  const res = await fetch(SUPABASE_URL + path, { ...init, headers, signal: AbortSignal.timeout(20_000) })
  const text = await res.text()
  const body = text ? JSON.parse(text) : null
  if (!res.ok) {
    const msg = body?.msg || body?.error_description || body?.message || body?.error || `HTTP ${res.status}`
    throw new SbError(msg, res.status)
  }
  return body
}

function toSession(b: any): Session {
  return {
    access_token: b.access_token,
    refresh_token: b.refresh_token,
    expires_at: b.expires_at ?? Math.floor(Date.now() / 1000) + (b.expires_in ?? 3600),
    user: { id: b.user?.id, email: b.user?.email },
  }
}

export async function signIn(email: string, password: string): Promise<Session> {
  return toSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }))
}

export async function refresh(refreshToken: string): Promise<Session> {
  return toSession(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }) }))
}

/** Returns a session that's valid for at least a minute, refreshing if needed. */
export async function fresh(s: Session): Promise<Session> {
  if (s.expires_at - 60 > Date.now() / 1000) return s
  return refresh(s.refresh_token)
}

export async function select<T = any>(token: string, table: string, query = 'select=*'): Promise<T[]> {
  return call(`/rest/v1/${table}?${query}`, { token })
}

/** Insert or merge rows by primary key (safe to resend). */
export async function upsert(token: string, table: string, rows: object[]): Promise<void> {
  if (rows.length === 0) return
  await call(`/rest/v1/${table}`, {
    method: 'POST',
    token,
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  })
}

export async function patch(token: string, table: string, filter: string, values: object): Promise<void> {
  await call(`/rest/v1/${table}?${filter}`, { method: 'PATCH', token, headers: { Prefer: 'return=minimal' }, body: JSON.stringify(values) })
}

/** Calls a database function (POST /rest/v1/rpc/[fn]) as the signed-in user. */
export async function rpc<T = any>(token: string, fn: string, args: object = {}): Promise<T> {
  return call(`/rest/v1/rpc/${fn}`, { method: 'POST', token, body: JSON.stringify(args) })
}

export function uuid(): string {
  return crypto.randomUUID()
}
