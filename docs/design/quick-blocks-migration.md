# Quick blocks: database change (APPLIED 23 Dec 2026 with the owner's OK, migration `quick_blocks`)

Quick blocks block one app or site for a while (1 hour, until tomorrow) without editing a profile, on every device. Read from the live schema with the connector (read-only). Nothing here has been run. Apply only when the owner approves in that turn.

## What exists today

- `settings` keeps per-account jsonb columns (`strict`, `distractions`, `tracking`, ...). Trigger `strict_guard` refuses loosening `strict` or `distractions` while `strict_blocked(user_id)`.
- `device_pull(p_device, p_key)` gives phones `block_sets`, `distractions`, `tracking`, strict grants and commands. Computers and the extension read `settings` directly.

## Proposed migration `quick_blocks`

All additive: one new column with a default, one guard function, one trigger line, one extra key in `device_pull`. No data is rewritten or dropped.

```sql
-- 1. The list. Each entry: {"kind":"app"|"site", "id":"com.example.app" | "example.com", "name":"Example", "until": <epoch ms>}
alter table public.settings add column if not exists quick_blocks jsonb not null default '[]'::jsonb;

-- 2. Does b drop or shorten a block in a that is still running?
create or replace function public.quick_blocks_loosen(a jsonb, b jsonb)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(a, '[]'::jsonb)) o
    where (o->>'until')::bigint > public.now_ms()
      and not exists (
        select 1 from jsonb_array_elements(coalesce(b, '[]'::jsonb)) n
        where n->>'kind' = o->>'kind' and n->>'id' = o->>'id'
          and (n->>'until')::bigint >= (o->>'until')::bigint))
  ) $$;

-- 3. strict_guard_settings: same body plus one check (Unblock is refused while Strict Mode is locked).
create or replace function public.strict_guard_settings()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new."strict" is distinct from old."strict" and public.strict_blocked(new.user_id) then raise exception 'Strict Mode is on' using errcode = 'P0001'; end if;
  if new.distractions is distinct from old.distractions
     and public.distractions_turn_off(old.distractions, new.distractions)
     and public.strict_blocked(new.user_id) then
    raise exception 'Strict Mode is on' using errcode = 'P0001';
  end if;
  if new.quick_blocks is distinct from old.quick_blocks                                   -- NEW
     and public.quick_blocks_loosen(old.quick_blocks, new.quick_blocks)
     and public.strict_blocked(new.user_id) then
    raise exception 'Strict Mode is on' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- 4. device_pull: same body plus one key, so phones get the list on every sync.
--      'quick_blocks', (select s.quick_blocks from public.settings s where s.user_id = o),
```

## What clients do

- Dashboard: app/site detail pane gets "For 1 hour" and "Until tomorrow" next to Block; Blocking shows "Blocked for now" at the top with when each ends and Unblock (disabled with the reason while Strict Mode is locked).
- Windows app and extension: read `quick_blocks` with the rest of settings and block a matching app or site until `until`; offered from the flow timer menu, the 30-minute check and the extension popup. The block page/window says "Blocked for now, until 5:40 PM".
- Android: reads `quick_blocks` from `device_pull` (built and tested by CI only; check on the phone).
- Ended entries are dropped by the next client write; the list is capped at 50 entries client-side.

## Risks

- Replacing `strict_guard_settings` affects every settings write; the change is one added `if`. Test on a branch database first.
- A phone that syncs late starts the block late (minutes).
