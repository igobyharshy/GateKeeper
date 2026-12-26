-- Phones send their usage with the device key (Build 54), so it reaches the dashboard every couple of
-- minutes, also while the Gatekeeper app is closed and its sign-in token has run out.
-- Additive: one new function. Nothing is dropped or changed.
--
-- One call replaces this phone's rows from p_from on (app time) and from p_logs_from on (pages,
-- calls, media) with p_rows, in one transaction: a failed upload never leaves the day empty.
-- Rows with the same id are sent once (the last one wins), so one bad pair can't fail the batch.

create or replace function public.device_usage_push(p_device uuid, p_key text, p_from timestamptz, p_logs_from timestamptz, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare o uuid := public._device_owner(p_device, p_key); n integer;
begin
  if not exists (select 1 from public.devices d where d.id = p_device and d.user_id = o) then raise exception 'Not your device'; end if;
  delete from public.usage_events e where e.device_id = p_device and e.user_id = o and e.source = 'app' and e.started_at >= p_from;
  delete from public.usage_events e where e.device_id = p_device and e.user_id = o and e.source <> 'app' and e.started_at >= p_logs_from;
  insert into public.usage_events (id, user_id, device_id, source, app, app_name, domain, url, title, yt_channel, started_at, seen, duration_s)
  select distinct on (r.id) r.id, o, p_device, r.source, r.app, r.app_name, r.domain, r.url, r.title, r.yt_channel, r.started_at, r.seen, r.duration_s
  from rows from (jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as (id uuid, source text, app text, app_name text, domain text, url text,
    title text, yt_channel text, started_at timestamptz, seen text, duration_s integer))
    with ordinality as r(id, source, app, app_name, domain, url, title, yt_channel, started_at, seen, duration_s, ord)
  order by r.id, r.ord desc
  on conflict (id) do update set source = excluded.source, app = excluded.app, app_name = excluded.app_name, domain = excluded.domain,
    url = excluded.url, title = excluded.title, yt_channel = excluded.yt_channel, started_at = excluded.started_at, seen = excluded.seen,
    duration_s = excluded.duration_s
    where usage_events.user_id = o;
  get diagnostics n = row_count;
  update public.devices d set last_seen_at = now() where d.id = p_device and d.user_id = o;
  return n;
end $function$;

revoke all on function public.device_usage_push(uuid, text, timestamptz, timestamptz, jsonb) from public;
grant execute on function public.device_usage_push(uuid, text, timestamptz, timestamptz, jsonb) to anon, authenticated, service_role;
