-- ============================================================
--  FLEECE backend g6 (2026-12-03) — Friends: invite by a link, see who is active (the owner: "add friends so I can invite,
--  keep it simple; also show whether a player is active").
--  Run after holdor_g1.sql + holdor_g3.sql (players + sessions of holdor_supabase.sql, hg_profiles, hg_rounds with score).
--  It does not need g2, g4 or g5. Additive and safe to re-run: four new tables, seven new functions; nothing older is
--  dropped, replaced or granted differently.
--  hg_friend_codes  one short random code per player: 8 characters of a-z / 2-9 without i, l, o, 0, 1 (31^8 ≈ 8.5e11),
--                   drawn from gen_random_uuid() bytes, never derived from the Telegram id. It goes into the invite link
--                   https://t.me/HoldorTDBot/play?startapp=f_<code> (Telegram start_param: A-Z a-z 0-9 _ -, at most 64).
--  hg_friends       a friendship is mutual and made at once: two rows (me → friend, friend → me) sharing one opaque id
--                   `fid` (a uuid). The app only ever sees fid, a name and a flag, never a Telegram id. Cap 100 per player.
--  hg_seen          the heartbeat: when the app was last open (`at`) and whether a round was running (`in_round`).
--  hg_friend_tries  the add attempts of the last day (the rate limit): 30 an hour, of them at most 10 with a wrong code.
--  hg_friend_code(token)            -> {code} | {error:'auth'|'no_profile'}            (made on the first call, then kept)
--  hg_friend_add(token, code)       -> {ok:true, friend:{fid, name, country, flag}, already?:true}
--                                    | {error:'auth'|'no_profile'|'bad_code'|'self'|'full'|'rate'}
--                                      the code may come with its 'f_' prefix and in any case; idempotent (already friends:
--                                      ok + already, no new rows); 'full' = either side already has 100 friends. Serialised
--                                      per player (advisory lock 7106) and per pair (7107, the lower id first: no deadlock).
--  hg_friend_remove(token, fid)     -> {ok:true, removed:true|false} | {error:'auth'}   (both rows go; fid is text: a
--                                      malformed one removes nothing, never an exception)
--  hg_seen(token, playing)          -> {ok:true, saved:true|false} | {error:'auth'}: the app calls it about once a minute
--                                      while it is open (playing = a round is running). The server writes at most once
--                                      per 50 s, or once per 10 s when `playing` changed; every other call is a no-op.
--  hg_friends(token)                -> {friends:[{fid, name, country, flag, god, status, ago_min, best_week}], max:100}
--                                      | {error:'auth'}.
--      status   'playing' = seen in the last 2 min with a round running, or a round submitted in the last 3 min;
--               'online'  = seen in the last 2 min; then by the last activity (the newer of the heartbeat and the last
--               round): 'today' (24 h), 'week' (7 days), 'away' (older or never).
--      ago_min  minutes since the last activity: whole minutes under an hour, rounded to 15 min after that; null past
--               7 days or never.
--      god      the hero of the friend's last round (null before any); best_week = his best round score this week
--               (Monday 00:00 UTC; coalesce(score, banked)), null without a round this week.
--      Order: online, playing, today, week, away; then the most recent; then the name. A friend without a profile is left out.
--  RLS on with no policies, no table rights for anon / authenticated, every function security definer with
--  search_path = public, pg_temp; anon / authenticated execute only the five above. No answer holds a Telegram id.
--  Test (local Postgres only, never a Supabase project): python3 backend/test/g6_test.py  (README: backend/test/README.md).
-- ============================================================
create table if not exists hg_friend_codes (
  tg_id bigint primary key references players(tg_id) on delete cascade,
  code  text not null unique check (code ~ '^[a-hjkmnp-z2-9]{8}$'),
  at    timestamptz not null default now());
create table if not exists hg_friends (
  tg_id     bigint not null references players(tg_id) on delete cascade,
  friend_id bigint not null references players(tg_id) on delete cascade,
  fid       uuid not null,
  at        timestamptz not null default now(),
  primary key (tg_id, friend_id),
  check (tg_id <> friend_id));
create index if not exists hg_friends_fid_idx on hg_friends (fid);
create index if not exists hg_friends_friend_idx on hg_friends (friend_id);
create table if not exists hg_seen (
  tg_id    bigint primary key references players(tg_id) on delete cascade,
  at       timestamptz not null default now(),
  in_round boolean not null default false);
create table if not exists hg_friend_tries (
  tg_id bigint not null references players(tg_id) on delete cascade,
  at    timestamptz not null default now(),
  ok    boolean not null);
create index if not exists hg_friend_tries_idx on hg_friend_tries (tg_id, at);
alter table hg_friend_codes enable row level security;
alter table hg_friends enable row level security;
alter table hg_seen enable row level security;
alter table hg_friend_tries enable row level security;
revoke all on hg_friend_codes, hg_friends, hg_seen, hg_friend_tries from anon, authenticated;

-- internal: the caller's tg_id from a session token (null when unknown)
create or replace function hg_fr_who(token uuid) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select s.tg_id from sessions s where s.token = hg_fr_who.token $$;

-- internal: a country code as its flag emoji (two regional indicator letters); '' when it is not two letters A-Z
create or replace function hg_fr_flag(cc text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when cc ~ '^[A-Z]{2}$' then chr(127397 + ascii(substr(cc, 1, 1))) || chr(127397 + ascii(substr(cc, 2, 1))) else '' end $$;

-- internal: a fresh random code (8 of 31 signs) from two random uuids' random bytes (the version / variant bytes skipped)
create or replace function hg_fr_gen() returns text language plpgsql volatile set search_path = pg_catalog, pg_temp as $$
declare a constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; b bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
        s text := ''; i int;
begin
  foreach i in array array[0, 1, 2, 3, 4, 5, 16, 17] loop s := s || substr(a, 1 + get_byte(b, i) % 31, 1); end loop;
  return s;
end $$;

-- my friend code (made on the first call)
create or replace function hg_friend_code(token uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_fr_who(token); c text; n int := 0;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  if not exists (select 1 from hg_profiles p where p.tg_id = pid) then return jsonb_build_object('error', 'no_profile'); end if;
  select f.code into c from hg_friend_codes f where f.tg_id = pid;
  while c is null and n < 8 loop
    n := n + 1;
    begin
      insert into hg_friend_codes (tg_id, code) values (pid, hg_fr_gen()) on conflict (tg_id) do nothing;
    exception when unique_violation then null;   -- the code is taken by another player: draw again
    end;
    select f.code into c from hg_friend_codes f where f.tg_id = pid;
  end loop;
  if c is null then raise exception 'no free friend code'; end if;
  return jsonb_build_object('code', c);
end $$;

-- add a friend by his code: both sides at once
create or replace function hg_friend_add(token uuid, code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_fr_who(token); c text; fr bigint; pr hg_profiles; f uuid;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  if not exists (select 1 from hg_profiles p where p.tg_id = pid) then return jsonb_build_object('error', 'no_profile'); end if;
  perform pg_advisory_xact_lock(7106, (pid % 2000000000)::int);   -- one add at a time per player: the limits cannot race
  delete from hg_friend_tries t where t.tg_id = pid and t.at < now() - interval '1 day';
  if (select count(*) from hg_friend_tries t where t.tg_id = pid and t.at > now() - interval '1 hour') >= 30
     or (select count(*) from hg_friend_tries t where t.tg_id = pid and not t.ok and t.at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('error', 'rate');
  end if;
  c := lower(btrim(coalesce(code, '')));
  if c like 'f\_%' then c := substr(c, 3); end if;
  if c ~ '^[a-hjkmnp-z2-9]{8}$' then select f2.tg_id into fr from hg_friend_codes f2 where f2.code = c; end if;
  if fr is not null then select * into pr from hg_profiles p where p.tg_id = fr; end if;
  if fr is null or pr.tg_id is null then
    insert into hg_friend_tries (tg_id, ok) values (pid, false);
    return jsonb_build_object('error', 'bad_code');
  end if;
  if fr = pid then return jsonb_build_object('error', 'self'); end if;
  insert into hg_friend_tries (tg_id, ok) values (pid, true);
  perform pg_advisory_xact_lock(7107, (least(pid, fr) % 2000000000)::int);   -- the pair, the lower id first (no deadlock)
  perform pg_advisory_xact_lock(7107, (greatest(pid, fr) % 2000000000)::int);
  select h.fid into f from hg_friends h where h.tg_id = pid and h.friend_id = fr;
  if f is null then
    if (select count(*) from hg_friends h where h.tg_id = pid) >= 100 or (select count(*) from hg_friends h where h.tg_id = fr) >= 100 then
      return jsonb_build_object('error', 'full');
    end if;
    f := gen_random_uuid();
    delete from hg_friends h where h.tg_id = fr and h.friend_id = pid;   -- a half pair (never made here) is made whole
    insert into hg_friends (tg_id, friend_id, fid) values (pid, fr, f), (fr, pid, f);
    return jsonb_build_object('ok', true, 'friend', jsonb_build_object('fid', f, 'name', pr.name, 'country', pr.country::text, 'flag', hg_fr_flag(pr.country::text)));
  end if;
  insert into hg_friends (tg_id, friend_id, fid) values (fr, pid, f) on conflict do nothing;
  return jsonb_build_object('ok', true, 'already', true, 'friend', jsonb_build_object('fid', f, 'name', pr.name, 'country', pr.country::text, 'flag', hg_fr_flag(pr.country::text)));
end $$;

-- remove a friend (both sides) by the friendship's id
create or replace function hg_friend_remove(token uuid, fid text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_fr_who(token); f uuid; n int;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  if fid is null or fid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('ok', true, 'removed', false);
  end if;
  f := fid::uuid;
  if not exists (select 1 from hg_friends h where h.tg_id = pid and h.fid = f) then return jsonb_build_object('ok', true, 'removed', false); end if;
  delete from hg_friends h where h.fid = f;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n > 0);
end $$;

-- the heartbeat (throttled on the server: one write per 50 s, or per 10 s when `playing` changed)
create or replace function hg_seen(token uuid, playing boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_fr_who(token); n int;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  insert into hg_seen as s (tg_id, at, in_round) values (pid, now(), coalesce(playing, false))
    on conflict (tg_id) do update set at = now(), in_round = excluded.in_round
    where s.at < now() - interval '50 seconds' or (s.in_round <> excluded.in_round and s.at < now() - interval '10 seconds');
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'saved', n > 0);
end $$;

-- my friends with their activity
create or replace function hg_friends(token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_fr_who(token); t0 timestamptz := date_trunc('week', now() at time zone 'utc') at time zone 'utc'; out jsonb;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  with x as (
    select h.fid, p.name, p.country::text as cc, s.at as seen, coalesce(s.in_round, false) as inr, lr.at as rat, lr.god,
           (select max(coalesce(r.score, r.banked)) from hg_rounds r where r.tg_id = h.friend_id and r.at >= t0) as bw
      from hg_friends h
      join hg_profiles p on p.tg_id = h.friend_id
      left join hg_seen s on s.tg_id = h.friend_id
      left join lateral (select r.at, r.god from hg_rounds r where r.tg_id = h.friend_id order by r.at desc limit 1) lr on true
     where h.tg_id = pid),
  y as (
    select x.*, greatest(x.seen, x.rat) as last,
           case when (x.seen > now() - interval '2 minutes' and x.inr) or x.rat > now() - interval '3 minutes' then 'playing'
                when x.seen > now() - interval '2 minutes' then 'online'
                when greatest(x.seen, x.rat) > now() - interval '24 hours' then 'today'
                when greatest(x.seen, x.rat) > now() - interval '7 days' then 'week'
                else 'away' end as st
      from x),
  z as (
    select y.*, case when y.last is null or y.last <= now() - interval '7 days' then null
                     else greatest(0, floor(extract(epoch from now() - y.last) / 60))::int end as m0
      from y)
  select coalesce(jsonb_agg(jsonb_build_object('fid', z.fid, 'name', z.name, 'country', z.cc, 'flag', hg_fr_flag(z.cc), 'god', z.god,
           'status', z.st, 'ago_min', case when z.m0 is null then null when z.m0 < 60 then z.m0 else (round(z.m0 / 15.0) * 15)::int end,
           'best_week', z.bw)
         order by array_position(array['online', 'playing', 'today', 'week', 'away'], z.st), z.last desc nulls last, lower(z.name), z.fid), '[]'::jsonb)
    into out from z;
  return jsonb_build_object('friends', out, 'max', 100);
end $$;

revoke all on function hg_fr_who(uuid), hg_fr_flag(text), hg_fr_gen() from public, anon, authenticated;
revoke all on function hg_friend_code(uuid), hg_friend_add(uuid, text), hg_friend_remove(uuid, text), hg_seen(uuid, boolean),
  hg_friends(uuid) from public, anon, authenticated;
grant execute on function hg_friend_code(uuid), hg_friend_add(uuid, text), hg_friend_remove(uuid, text), hg_seen(uuid, boolean),
  hg_friends(uuid) to anon, authenticated;
