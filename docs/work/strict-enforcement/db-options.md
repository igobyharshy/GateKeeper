# Should the database know a phone is locked? (options, nothing applied)

Checked read-only against the project on this date. Today:

- `strict_locked_for(uid)` reads only `settings.strict` (computers and browsers). It has no idea a phone is locked.
- `strict_guard` triggers: `block_sets` (any update that is not "only added rules" while locked; deletes), `categories` (all writes), `phone_profiles`, `settings` (strict itself, and `distractions` turned off), `devices` (delete only).
- Not guarded: sign out, `settings.tracking`, `settings.protection` (the pause), device rename.
- A phone only reports itself in `devices.meta.strict` (`on`, `locked`, `method`, `unlockedUntil`), every sync (about 10 min) and 2 s after a Strict change while the app is open.

The catch: a database guard needs to know **which device is writing**. A Supabase session is the same account on the PC and in the phone's WebView, so "the phone is locked" cannot simply mean "refuse every write for the account" (that is option 1 below, which breaks your rule 2).

## Option 0: do nothing in the database (what this branch ships)
The web app and the phone's sync enforce it. Cost: a person with the phone's own session (or a script using it) can still write straight to the database. The phone itself still holds its blocks (C), so the damage is limited to what other devices then see.

## Option 1: account-wide, "any locked phone locks the account"
```sql
-- additive; NOT applied
alter table public.devices add column if not exists strict_locked_until timestamptz;
create or replace function public.strict_locked_for(uid uuid) returns boolean ... -- existing body, then:
--   or exists (select 1 from public.devices d where d.user_id = uid and d.kind = 'android'
--              and d.strict_locked_until > now())
```
The phone refreshes `strict_locked_until` (for example now() + 20 min) in `device_report` while locked; it expires by itself if the phone stops reporting. Every guard then refuses writes from every device, including a PC with Strict Mode off.
- For: closes the gap completely and simply.
- Against: contradicts your rule 2 (a free PC could no longer change anything while a phone is locked), and a phone that is lost or dead locks the account for the expiry window.

## Option 2: per-device, the writer says who it is
```sql
-- additive; NOT applied
create table if not exists public.device_locks (
  device_id uuid primary key references public.devices(id) on delete cascade,
  user_id uuid not null,
  locked_until timestamptz not null
);
alter table public.device_locks enable row level security; -- owner can read; only device_report (security definer) writes

create or replace function public.strict_blocked_here(uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.strict_blocked(uid) or exists (
    select 1 from public.device_locks l
    where l.user_id = uid
      and l.device_id::text = (current_setting('request.headers', true)::json ->> 'x-gatekeeper-device')
      and l.locked_until > now())
$$;
-- strict_guard_* then call strict_blocked_here instead of strict_blocked.
```
The web app inside the phone sets `x-gatekeeper-device: <device id>` on its Supabase client (it already knows it from the bridge).
- For: matches rule 2 exactly. A free PC keeps editing, the locked phone's WebView cannot.
- Against: the header is client-supplied, so someone who calls the API with the phone's token and no header is not stopped. It raises the bar (no more tapping around the app) but is not a wall. A real wall needs the phone to hold a key the web app cannot read, and the database to demand it for writes from that device: a larger change.

## Recommendation
Ship the web and phone enforcement now (this branch). If you want the database to back it up, take option 2 (it is the one that keeps rule 2), and accept that it stops accidents and a tired thumb, not a determined script. I would not take option 1: a locked-up account from a lost phone is worse than the gap it closes.
