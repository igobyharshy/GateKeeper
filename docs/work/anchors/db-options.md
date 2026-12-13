# When you're blocked: database options (proposals only, nothing applied)

Version 1 needs **no database change**: the plan and the journal live on the phone (`noBackupFilesDir`), the block screen works offline, and the web pages read them through the app's bridge. The options below are for later, if the owner wants them. Each is additive and owner-only by RLS; none is applied.

## Why not sync in version 1

- Feelings and notes are the most private things in the app. "On this phone only" is easy to trust and easy to say.
- Only the phone has a block screen that can show anchors today. The extension's and Windows' block pages would need their own work first (see the report).
- A plan on one phone doesn't need a server.

## Option A: sync the plan (not the journal)

For when the extension and Windows block pages show anchors too. The plan (notes, things to do, links) syncs; feelings and the journal stay on each device.

```sql
-- Additive: a new jsonb column with an empty default. Existing rows and policies are untouched.
alter table public.settings
  add column if not exists anchors jsonb not null default '{}'::jsonb;
comment on column public.settings.anchors is
  'When you''re blocked: the plan (anchors, feelings shown). Owner only; never shared with partners.';
```

- RLS: `settings` is already owner-only; partner views (`share_view`) must keep leaving this column out (today it returns `settings` whole: check `share_view` before applying, and mask `anchors` there).
- Opt-in: a switch "Same on all my devices" on the page; off by default.

## Option B: counts for insights across devices and for partners

Counts only, never feelings' words or notes.

```sql
create table if not exists public.anchor_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id uuid references public.devices(id) on delete cascade,
  day date not null,
  blocks int not null default 0,
  chose int not null default 0,          -- "chose something else"
  feelings jsonb not null default '{}',  -- {"bored": 4, "tired": 2}: counts by feeling id, no text
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id, day)
);
alter table public.anchor_days enable row level security;
create policy anchor_days_owner on public.anchor_days
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
```

- Partners: only through a new read-only RPC that returns `chose` and `blocks` per day, and only when the owner turns on a new share scope flag (`anchors: true`); masking enforced in the RPC (server-side), like the other scopes.
- Own feelings (custom labels) would be stored as `own:<n>` ids, never their words.

## Recommendation

Stay on the phone for version 1. If the owner wants the Dashboard on the computer to show "You chose something else 9 times", Option B with partners off is the smallest step; Option A only when another device can show anchors.
