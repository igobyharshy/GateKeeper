# Quick Strict: proposed database migration (NOT APPLIED)

Read with the connector (read-only `pg_get_functiondef` / SELECT) on project `gatekeeper`. Nothing here has been run. Apply only when the owner approves in that turn.

## What is enforced today

- `strict_locked_for(uid)` is the single choke point. Every guard trigger (`strict_guard_settings`, `_block_sets`, `_categories`, `_phone_profiles`, `_devices`) goes through `strict_blocked()` → `strict_locked_for()`.
  - Strict off → not locked.
  - Method `timer` → locked while `strict.lockedUntil > now`.
  - Otherwise: unlocked while `unlockedUntil > now`, else `strict_in_schedule()`.
- Unlock paths: `strict_begin_unlock` (cooldown / typing / partner / PIN start), `strict_finish_unlock`, `strict_unlock_verify` + `strict_unlock_choose`, and for partners `_strict_answer` (target `computers`). Only `timer` is refused today ("Timers can't end early").
- `strict_set` refuses while locked, so a quick lock already stops method/PIN/partner edits.
- Phones are not enforced by the database. They keep Strict Mode on the device and apply **`strict_grants`** (partner allowances from `strict_requests`, returned by `device_pull` on every sync and by `device_strict_grants` every ~15 s while an unlock screen waits). `strict_requests` has `CHECK (action in ('unlock','off'))`, `CHECK (minutes 1..120)`, and an owner-select-only policy (writes only through SECURITY DEFINER RPCs).

## Design (layer, as chosen)

`settings.strict.quickLockUntil` (epoch ms, optional). While `> now`: locked for computers/browsers whatever `enabled`, method or schedule say, and no unlock path works. When it passes, nothing else changed: Off stays Off, On keeps its method, PIN and partners. Same enforcement scope as the Timer method (everything the guards protect).

## Proposed migration `quick_strict_layer`

All objects are additive. Existing functions are replaced with the same body plus one early check (listed so you can see exactly what changes). No data is dropped or rewritten.

```sql
-- 1. Is a quick lock running?
create or replace function public.strict_quick_until(st jsonb)
returns bigint language sql immutable set search_path = '' as $$
  select coalesce((st->>'quickLockUntil')::bigint, 0) $$;

-- 2. strict_locked_for: the quick lock wins over everything, even when Strict is off.
create or replace function public.strict_locked_for(uid uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare st jsonb; tz text; now_ms bigint := public.now_ms();
begin
  select s.strict, s.timezone into st, tz from public.settings s where s.user_id = uid;
  if st is not null and public.strict_quick_until(st) > now_ms then return true; end if;   -- NEW
  if st is null or not coalesce((st->>'enabled')::boolean, false) then return false; end if;
  if st->>'method' = 'timer' then return coalesce((st->>'lockedUntil')::bigint, 0) > now_ms; end if;
  if coalesce((st->>'unlockedUntil')::bigint, 0) > now_ms then return false; end if;
  return public.strict_in_schedule(st, tz);
end $function$;

-- 3. Start (or extend, never shorten) a quick lock for computers and browsers. 1 minute to 24 hours.
create or replace function public.strict_quick_lock(p_minutes integer)
returns bigint language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); st jsonb; now_ms bigint := public.now_ms(); until_ms bigint;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Lock for 1 minute to 24 hours'; end if;
  select coalesce(strict, '{}'::jsonb) into st from public.settings where user_id = uid;
  until_ms := greatest(now_ms + p_minutes * 60000, public.strict_quick_until(st));        -- never shortens
  -- An open unlock window or a running wait ends; method, PIN and partners are left alone.
  st := (st - 'unlockedUntil' - 'pending') || jsonb_build_object('quickLockUntil', until_ms);
  perform public.strict_write(uid, st);
  return until_ms;
end $function$;
grant execute on function public.strict_quick_lock(integer) to authenticated;

-- 4. The clients cannot write or clear it by hand (strict_set keeps what is stored).
--    In strict_set change the merge line to also strip the key from the input:
--      nxt := (coalesce(cur,'{}') || (p - 'pin' - 'pinHash' - 'unlockedUntil' - 'pending' - 'hasPin' - 'quickLockUntil')) - 'pinHash';
--    (the rest of the function is unchanged.)

-- 5. Every unlock path refuses while it runs. Add as the first statement after the declare/begin in:
--    strict_begin_unlock, strict_finish_unlock, strict_unlock_verify, strict_unlock_choose, and _strict_answer (target = 'computers'):
--      if public.strict_quick_until((select strict from public.settings where user_id = <uid>)) > public.now_ms() then
--        raise exception 'Locked until quick lock ends' using errcode = 'P0001';   -- the app words it "Locked until 3:42 PM"
--      end if;
--    strict_lock_now needs no change.

-- 6. Other phones (optional part, needed for "all my devices" to be true):
--    reuse the grants rail with a third action.
alter table public.strict_requests drop constraint strict_requests_action_check;
alter table public.strict_requests add constraint strict_requests_action_check check (action in ('unlock','off','lock'));
create or replace function public.strict_quick_lock_phones(p_devices uuid[], p_minutes integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); n integer;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Lock for 1 minute to 24 hours'; end if;
  -- minutes' own check allows only 1..120 today; widen it for 'lock' rows.
  insert into public.strict_requests (owner_id, target, action, minutes, status, answered_at, answered_by)
  select uid, d.id::text, 'lock', p_minutes, 'allowed', now(), uid
  from public.devices d where d.user_id = uid and d.kind = 'android' and d.id = any(p_devices);
  get diagnostics n = row_count; return n;
end $function$;
-- plus: replace the minutes check with (action = 'lock' and minutes between 1 and 1440) or (minutes between 1 and 120).
-- device_strict_grants / device_pull already hand 'allowed' rows to the phone and mark them 'used'; the phone applies
-- action 'lock' by starting a local quick lock for `minutes` from when it received it (so a phone that syncs late locks late; say so in the UI).
```

## What this does and does not give

| Device | Without the migration | With it |
|---|---|---|
| This phone | Instant (local, no network) | Same |
| Computers and browsers | Cannot be locked from the phone or web (no RPC writes `lockedUntil` without changing the Timer method, which is the wrong semantics) | Locked at once; the extension/desktop pick it up on their next settings pull, and the database refuses changes immediately |
| Other phones | **Impossible.** No writable channel exists: `strict_requests` is owner-select-only and only `unlock`/`off`; `settings.strict` is not read by phones | Applied at their next sync (a few minutes; every ~15 s while their unlock screen is open). The UI must say "will follow" until they confirm |

Risks to review: replacing `strict_locked_for` changes every guard at once (one added line, tested first on a branch database); `quickLockUntil` can lock someone who has Strict **off** (intended; it ends by itself; cap 24 h); a late-syncing phone's lock starts late (stated in the UI).
