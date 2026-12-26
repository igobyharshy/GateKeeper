-- Strict Mode per computer (additive). Each computer (a Windows PC with its browsers, or a browser on its
-- own) gets its own Strict Mode, like each phone. Nothing is dropped and no row is deleted: the old
-- account-wide Strict Mode (settings.strict) keeps working exactly as before wherever it is on, and its
-- settings are copied to every computer so a lock that is on now stays on.
--
-- Enforcement, as on phones: a locked computer keeps every block it had (the Windows app and the extension
-- hold their own copy and only take stricter changes) until it is unlocked; its Strict Mode can only get
-- stricter, it can't be removed from the account, and unlocking goes through its method on the server.

create table if not exists public.strict_computers (
  device_id uuid primary key references public.devices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  strict jsonb not null default '{"enabled": false}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.strict_computers enable row level security;
create index if not exists strict_computers_user on public.strict_computers (user_id);
-- Read your own; every write goes through the functions below.
create policy "own strict computers" on public.strict_computers for select using (user_id = (select auth.uid()));
revoke insert, update, delete on public.strict_computers from anon, authenticated;
grant select on public.strict_computers to authenticated;

-- The same rule as strict_locked_for, on one Strict Mode.
create or replace function public.strict_locked_st(st jsonb, tz text)
returns boolean language plpgsql stable set search_path to '' as $$
declare now_ms bigint := public.now_ms();
begin
  if st is null then return false; end if;
  if coalesce((st->>'quickUntil')::bigint, 0) > now_ms then return true; end if;
  if not coalesce((st->>'enabled')::boolean, false) then return false; end if;
  if st->>'method' = 'timer' then return coalesce((st->>'lockedUntil')::bigint, 0) > now_ms; end if;
  if coalesce((st->>'unlockedUntil')::bigint, 0) > now_ms then return false; end if;
  return public.strict_in_schedule(st, tz);
end $$;

-- The computer a device belongs to: itself, or the computer a browser is on. Null if it isn't yours or isn't a computer.
create or replace function public._pc_of(p_owner uuid, p_device uuid)
returns uuid language sql stable security definer set search_path to '' as $$
  select coalesce(p.id, d.id) from public.devices d
  left join public.devices p on p.id = d.parent_id and p.user_id = p_owner
  where d.id = p_device and d.user_id = p_owner and d.kind not in ('android', 'web', 'other')
$$;

create or replace function public.pc_strict_locked(p_owner uuid, p_device uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  -- Only about your own computers.
  select p_owner = (select auth.uid()) and coalesce(public.strict_locked_st(
    (select c.strict from public.strict_computers c where c.device_id = public._pc_of(p_owner, p_device) and c.user_id = p_owner),
    (select s.timezone from public.settings s where s.user_id = p_owner)), false)
$$;

/** Any of your computers locked with a PIN: the PIN can't change then. */
create or replace function public._pc_pin_locked(p_owner uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.strict_computers c where c.user_id = p_owner and c.strict->>'method' = 'pin'
    and public.strict_locked_st(c.strict, (select s.timezone from public.settings s where s.user_id = p_owner)))
$$;

create or replace function public._pc_get(p_owner uuid, p_pc uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce((select c.strict from public.strict_computers c where c.device_id = p_pc and c.user_id = p_owner), '{"enabled": false}'::jsonb)
$$;

create or replace function public._pc_write(p_owner uuid, p_pc uuid, st jsonb)
returns void language sql security definer set search_path to '' as $$
  insert into public.strict_computers (device_id, user_id, strict, updated_at) values (p_pc, p_owner, st, now())
  on conflict (device_id) do update set strict = excluded.strict, updated_at = now()
$$;

/** Signed in, and the device is one of your computers: its computer's id. */
create or replace function public._pc_me(p_device uuid)
returns uuid language plpgsql stable security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  pc := public._pc_of(uid, p_device);
  if pc is null then raise exception 'Unknown computer'; end if;
  return pc;
end $$;

-- Settings for one computer. Refused while it is locked; a PIN can't change while any computer is locked with one.
create or replace function public.pc_strict_set(p_device uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device); cur jsonb; nxt jsonb; pin text := p->>'pin'; has_pin boolean;
begin
  if public.pc_strict_locked(uid, pc) then raise exception 'Strict Mode is on' using errcode = 'P0001'; end if;
  if pin is not null then
    if pin !~ '^[0-9]{4,8}$' then raise exception 'The PIN needs 4 to 8 digits'; end if;
    if public._pc_pin_locked(uid) or (public.strict_locked_for(uid) and (select s.strict->>'method' from public.settings s where s.user_id = uid) = 'pin') then
      raise exception 'A computer is locked with this PIN. Unlock it first.' using errcode = 'P0001';
    end if;
    insert into public.strict_secrets (user_id, pin_hash) values (uid, encode(extensions.digest(uid::text || ':' || pin, 'sha256'), 'hex'))
    on conflict (user_id) do update set pin_hash = excluded.pin_hash;
  end if;
  select exists (select 1 from public.strict_secrets where user_id = uid and pin_hash is not null) into has_pin;
  cur := public._pc_get(uid, pc);
  nxt := (cur || (p - 'pin' - 'pinHash' - 'unlockedUntil' - 'pending' - 'hasPin' - 'quickUntil')) || jsonb_build_object('hasPin', has_pin);
  if nxt->>'method' = 'pin' and not has_pin then raise exception 'Choose a PIN'; end if;
  if nxt->>'method' = 'timer' and coalesce((nxt->>'enabled')::boolean, false) and coalesce((nxt->>'lockedUntil')::bigint, 0) <= public.now_ms() then
    raise exception 'Pick when the timer ends';
  end if;
  if coalesce((nxt->>'enabled')::boolean, false) and not coalesce((cur->>'enabled')::boolean, false) then nxt := nxt - 'unlockedUntil'; end if;
  perform public._pc_write(uid, pc, nxt);
  return nxt;
end $$;

-- Quick Strict on one computer: locked for a while, even while off; never shortened.
create or replace function public.pc_strict_quick(p_device uuid, p_minutes integer)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device); cur jsonb; until bigint;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then raise exception 'Pick 1 minute to 24 hours'; end if;
  cur := public._pc_get(uid, pc);
  until := public.now_ms() + p_minutes * 60000::bigint;
  if coalesce((cur->>'quickUntil')::bigint, 0) >= until then return cur; end if;
  cur := (cur - 'pending') || jsonb_build_object('quickUntil', until);
  perform public._pc_write(uid, pc, cur);
  return cur;
end $$;

create or replace function public.pc_strict_begin_unlock(p_device uuid, p_action text)
returns bigint language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device); st jsonb; ready bigint; now_ms bigint := public.now_ms();
begin
  if p_action not in ('unlock', 'off') then raise exception 'Unknown action'; end if;
  st := public._pc_get(uid, pc);
  if coalesce((st->>'quickUntil')::bigint, 0) > now_ms then raise exception 'Quick Strict can''t end early'; end if;
  if not coalesce((st->>'enabled')::boolean, false) then raise exception 'Strict Mode is off'; end if;
  if st->>'method' = 'timer' then raise exception 'Timers can''t end early'; end if;
  if st->>'method' = 'partner' and exists (select 1 from public._partners_of(uid)) then raise exception 'Ask a partner to unlock it'; end if;
  ready := case when st->>'method' = 'cooldown' then now_ms + coalesce((st->>'cooldownMinutes')::int, 15) * 60000
                when st->>'method' = 'partner' then now_ms + 60 * 60000
                when st->>'method' = 'typing' then now_ms + coalesce((st->>'typingWords')::int, 30) * 600
                else now_ms end;
  perform public._pc_write(uid, pc, st || jsonb_build_object('pending', jsonb_build_object('action', p_action, 'at', now_ms, 'readyAt', ready)));
  return ready;
end $$;

create or replace function public.pc_strict_unlock_verify(p_device uuid, p_pin text default null)
returns bigint language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device); st jsonb; pend jsonb; now_ms bigint := public.now_ms(); h text;
begin
  st := public._pc_get(uid, pc);
  pend := st->'pending';
  if pend is null then raise exception 'Start unlocking first'; end if;
  if now_ms < (pend->>'readyAt')::bigint then raise exception 'Not yet'; end if;
  if st->>'method' = 'pin' then
    select pin_hash into h from public.strict_secrets where user_id = uid;
    if h is null or encode(extensions.digest(uid::text || ':' || coalesce(p_pin, ''), 'sha256'), 'hex') <> h then
      raise exception 'Wrong PIN' using errcode = 'P0002';
    end if;
  end if;
  perform public._pc_write(uid, pc, st || jsonb_build_object('pending', pend || jsonb_build_object('verifiedAt', now_ms)));
  return now_ms;
end $$;

create or replace function public.pc_strict_unlock_choose(p_device uuid, p_choice text, p_minutes integer default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device); st jsonb; pend jsonb; now_ms bigint := public.now_ms(); v bigint;
begin
  if p_choice not in ('unlock', 'off') then raise exception 'Unknown choice'; end if;
  st := public._pc_get(uid, pc);
  pend := st->'pending';
  v := (pend->>'verifiedAt')::bigint;
  if v is null then raise exception 'Start unlocking first'; end if;
  if now_ms - v > 15 * 60000 then
    perform public._pc_write(uid, pc, st - 'pending');
    raise exception 'That took too long. Start again.';
  end if;
  if p_choice = 'off' then
    st := (st - 'pending' - 'unlockedUntil') || '{"enabled": false}'::jsonb;
  else
    if p_minutes is null or p_minutes < 1 or p_minutes > 60 then raise exception 'Unlock for 1 to 60 minutes'; end if;
    st := (st - 'pending') || jsonb_build_object('unlockedUntil', now_ms + p_minutes * 60000);
  end if;
  perform public._pc_write(uid, pc, st);
  return st;
end $$;

create or replace function public.pc_strict_cancel_unlock(p_device uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device);
begin
  if exists (select 1 from public.strict_computers c where c.device_id = pc) then
    perform public._pc_write(uid, pc, public._pc_get(uid, pc) - 'pending');
  end if;
end $$;

create or replace function public.pc_strict_lock_now(p_device uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); pc uuid := public._pc_me(p_device);
begin
  perform public._pc_write(uid, pc, public._pc_get(uid, pc) - 'unlockedUntil' - 'pending');
end $$;

revoke execute on function public._pc_of(uuid, uuid), public._pc_get(uuid, uuid), public._pc_write(uuid, uuid, jsonb), public._pc_pin_locked(uuid) from public, anon, authenticated;
grant execute on function public.pc_strict_set(uuid, jsonb), public.pc_strict_quick(uuid, integer), public.pc_strict_begin_unlock(uuid, text),
  public.pc_strict_unlock_verify(uuid, text), public.pc_strict_unlock_choose(uuid, text, integer), public.pc_strict_cancel_unlock(uuid),
  public.pc_strict_lock_now(uuid), public.pc_strict_locked(uuid, uuid) to authenticated;

-- A partner unlock for one computer: ask with the computer's id as the target.
create or replace function public.strict_ask(p_target text, p_action text, p_minutes integer default null::integer)
returns uuid language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare me uuid := auth.uid(); st jsonb; pc uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_target = 'computers' then
    select strict into st from public.settings where user_id = me;
    if coalesce(st->>'method', '') <> 'partner' or not coalesce((st->>'enabled')::boolean, false) then
      raise exception 'Strict Mode doesn''t ask a partner';
    end if;
  elsif exists (select 1 from public.devices d where d.id::text = p_target and d.user_id = me and d.kind = 'android') then
    null;
  else
    pc := public._pc_of(me, p_target::uuid);
    if pc is null or pc::text <> p_target then raise exception 'Not your device'; end if;
    st := public._pc_get(me, pc);
    if coalesce(st->>'method', '') <> 'partner' or not coalesce((st->>'enabled')::boolean, false) then
      raise exception 'Strict Mode doesn''t ask a partner';
    end if;
  end if;
  return public._strict_ask(me, p_target, p_action, p_minutes);
end $$;

create or replace function public._strict_ask(p_owner uuid, p_target text, p_action text, p_minutes integer)
returns uuid language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare ps uuid[]; st jsonb;
begin
  if p_target = 'computers' then
    select s.strict into st from public.settings s where s.user_id = p_owner;
  elsif exists (select 1 from public.strict_computers c where c.device_id::text = p_target and c.user_id = p_owner) then
    select c.strict into st from public.strict_computers c where c.device_id::text = p_target and c.user_id = p_owner;
  end if;
  if st is not null then
    ps := array(select jsonb_array_elements_text(case when jsonb_typeof(st->'partners') = 'array' then st->'partners' else '[]'::jsonb end))::uuid[];
  end if;
  return public._strict_ask_to(p_owner, p_target, p_action, p_minutes, ps);
end $$;

create or replace function public._strict_answer(p_me uuid, p_id uuid, p_yes boolean)
returns text language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare r public.strict_requests; st jsonb; now_ms bigint := public.now_ms(); pc boolean;
begin
  select * into r from public.strict_requests where id = p_id for update;
  if r.id is null or not public._strict_ask_is_for(p_me, r.owner_id, r.partners) then raise exception 'Not found'; end if;
  if r.status <> 'pending' or r.asked_at <= now() - interval '2 hours' then raise exception 'Already answered or too old'; end if;
  if not p_yes then
    update public.strict_requests set status = 'declined', answered_at = now(), answered_by = p_me where id = p_id;
    return 'declined';
  end if;
  pc := exists (select 1 from public.strict_computers c where c.device_id::text = r.target and c.user_id = r.owner_id);
  if r.target = 'computers' or pc then
    if pc then select c.strict into st from public.strict_computers c where c.device_id::text = r.target;
    else select strict into st from public.settings where user_id = r.owner_id; end if;
    if r.action = 'off' then st := (st - 'pending' - 'unlockedUntil') || '{"enabled": false}'::jsonb;
    else st := (st - 'pending') || jsonb_build_object('unlockedUntil', now_ms + r.minutes * 60000); end if;
    if pc then perform public._pc_write(r.owner_id, r.target::uuid, st); else perform public.strict_write(r.owner_id, st); end if;
    update public.strict_requests set status = 'used', answered_at = now(), answered_by = p_me, used_at = now() where id = p_id;
    return 'used';
  end if;
  update public.strict_requests set status = 'allowed', answered_at = now(), answered_by = p_me where id = p_id;
  return 'allowed';
end $$;

-- The account-wide PIN can't change while a computer is locked with it.
create or replace function public.strict_set(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); cur jsonb; nxt jsonb; pin text := p->>'pin'; has_pin boolean;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if public.strict_locked_for(uid) then raise exception 'Strict Mode is on' using errcode = 'P0001'; end if;
  if pin is not null then
    if pin !~ '^[0-9]{4,8}$' then raise exception 'The PIN needs 4 to 8 digits'; end if;
    if public._pc_pin_locked(uid) then raise exception 'A computer is locked with this PIN. Unlock it first.' using errcode = 'P0001'; end if;
    insert into public.strict_secrets (user_id, pin_hash) values (uid, encode(extensions.digest(uid::text || ':' || pin, 'sha256'), 'hex'))
    on conflict (user_id) do update set pin_hash = excluded.pin_hash;
  end if;
  select exists (select 1 from public.strict_secrets where user_id = uid and pin_hash is not null) into has_pin;
  select strict into cur from public.settings where user_id = uid;
  nxt := (coalesce(cur, '{}'::jsonb) || (p - 'pin' - 'pinHash' - 'unlockedUntil' - 'pending' - 'hasPin' - 'quickUntil')) - 'pinHash';
  nxt := nxt || jsonb_build_object('hasPin', has_pin);
  if nxt->>'method' = 'pin' and not has_pin then raise exception 'Choose a PIN'; end if;
  if nxt->>'method' = 'timer' and coalesce((nxt->>'enabled')::boolean, false) and coalesce((nxt->>'lockedUntil')::bigint, 0) <= public.now_ms() then
    raise exception 'Pick when the timer ends';
  end if;
  if coalesce((nxt->>'enabled')::boolean, false) and not coalesce((cur->>'enabled')::boolean, false) then nxt := nxt - 'unlockedUntil'; end if;
  nxt := nxt - 'pending';
  perform public.strict_write(uid, nxt);
  return nxt;
end $$;

-- A locked computer, and its browsers, can't be removed from the account.
create or replace function public.strict_guard_devices()
returns trigger language plpgsql set search_path to '' as $$
begin
  if public.strict_blocked(old.user_id) then raise exception 'Strict Mode is on' using errcode = 'P0001'; end if;
  if old.kind not in ('android', 'web', 'other') and public.pc_strict_locked(old.user_id, old.id) then
    raise exception 'Strict Mode is on' using errcode = 'P0001';
  end if;
  return old;
end $$;

-- Keep a lock that is on: the account-wide settings go to every computer you have now.
insert into public.strict_computers (device_id, user_id, strict)
select d.id, d.user_id, s.strict - 'pending'
from public.devices d join public.settings s on s.user_id = d.user_id
where d.kind not in ('android', 'web', 'other')
  and not exists (select 1 from public.devices p where p.id = d.parent_id and p.user_id = d.user_id)
  and (coalesce((s.strict->>'enabled')::boolean, false) or coalesce((s.strict->>'quickUntil')::bigint, 0) > public.now_ms())
on conflict (device_id) do nothing;
