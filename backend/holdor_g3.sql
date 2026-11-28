-- ============================================================
--  FLEECED (formerly Heavy Gold) backend g3 (2026-11-28) — the greed multiplier (src/gold/GOLD.md, the last section) and the
--  legends wave's hero keys. Run after holdor_g1.sql + holdor_g2.sql (both applied). Additive and safe to re-run: two new
--  columns, no new table, no new function; of g1 / g2 these are replaced with the same signatures: hg_alltime_sync, hg_ranked,
--  hg_round_submit (g1), hg_board, hg_country_week (g2). Re-running g1 or g2 alone after g3 puts back their gold-only bodies:
--  re-run g2 and then g3 right after it.
--
--  The rule (the owner's decision): gold a hero carries gains x0.1 per second unbanked, up to x3; banking locks in
--  carry x multiplier as SCORE; gold itself stays conserved. So a round has `banked` (the gold, as before) and `score`.
--  hg_rounds.score   int, null for every round stored before g3 and for a round an old client sends without a score:
--                    a round's score is coalesce(score, banked) wherever it is read.
--  hg_alltime        gains score_total / score_best (the same running totals, of coalesce(score, banked)); the trigger keeps
--                    them under insert / update / delete / truncate, and the file rebuilds the table once.
--  hg_round_submit   r = {god, banked, rank, heroes, robs, lost, minted, day, score?}. Without r.score (missing or JSON null)
--                    every g1 rule holds unchanged, banked x rank <= minted included. With r.score (a whole number):
--                    banked <= score <= banked x 3, score <= minted x 3, score x rank <= minted x 3 (the heroes above you
--                    scored at least as much, and all the scores together are at most minted x 3); banked <= minted stays,
--                    banked x rank <= minted does not (the rank in the round is by score, so a hero above may hold less gold).
--                    The other g1 rules stay (140 s pace, 100 a day, 8 heroes, caps 812 / 1218 Freya, advisory lock 7101,
--                    the country stamp). r.god: a whitelist, the four gods and the eight legends (see below).
--                    The answer's `week` = my standing this week by score: {total, best, rounds, rank}, total / best = score.
--  hg_ranked         (and through it hg_board's players and me, hg_champion, hg_round_submit's week) by score.
--  hg_board          the same JSON shape as g2 (crown included, no new key); players' and me's total / best are score; the
--                    countries' `gold` is the countries' score (the key keeps its name), their order by it.
--  hg_country_week   (the ladder: hg_ladder, hg_ladder_close) its `gold` column is the score: the ladder's score = the country's
--                    score that week / max(5, real members). Weeks closed before g3 had no score rows, so they read the same.
--  Same grants: anon / authenticated execute only hg_round_submit and hg_board of the functions here; hg_alltime_sync,
--  hg_ranked and hg_country_week stay closed. search_path = public, pg_temp; security definer only where g1 / g2 had it.
--  RLS stays on, no answer holds a Telegram id.
--  Test (local Postgres only, never a Supabase project): python3 backend/test/g3_test.py  (README: backend/test/README.md).
-- ============================================================
alter table hg_rounds add column if not exists score int;   -- carry x multiplier, summed over the round's banks; null = banked
alter table hg_alltime add column if not exists score_total bigint not null default 0;
alter table hg_alltime add column if not exists score_best int not null default 0;

-- internal: keeps hg_alltime equal to hg_rounds (gold and score). Insert: add the round to (player, round country).
-- Update / delete (moderation): recount that player. Truncate: empty.
create or replace function hg_alltime_sync() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare pid bigint;
begin
  if tg_op = 'TRUNCATE' then delete from hg_alltime; return null; end if;
  if tg_op = 'INSERT' then
    insert into hg_alltime as s (tg_id, country, total, best, rounds, score_total, score_best)
      values (new.tg_id, coalesce(new.country, ''), new.banked, new.banked, 1, coalesce(new.score, new.banked), coalesce(new.score, new.banked))
      on conflict (tg_id, country) do update set total = s.total + excluded.total, best = greatest(s.best, excluded.best), rounds = s.rounds + 1,
        score_total = s.score_total + excluded.score_total, score_best = greatest(s.score_best, excluded.score_best);
    return null;
  end if;
  foreach pid in array case when tg_op = 'UPDATE' and new.tg_id <> old.tg_id then array[old.tg_id, new.tg_id] else array[old.tg_id] end loop
    delete from hg_alltime s where s.tg_id = pid;
    insert into hg_alltime (tg_id, country, total, best, rounds, score_total, score_best)
      select x.tg_id, coalesce(x.country, ''), sum(x.banked), max(x.banked), count(*), sum(coalesce(x.score, x.banked)), max(coalesce(x.score, x.banked))
        from hg_rounds x where x.tg_id = pid group by 1, 2;
  end loop;
  return null;
end $$;
drop trigger if exists hg_rounds_alltime on hg_rounds;
create trigger hg_rounds_alltime after insert or update or delete on hg_rounds for each row execute function hg_alltime_sync();
drop trigger if exists hg_rounds_alltime_truncate on hg_rounds;
create trigger hg_rounds_alltime_truncate after truncate on hg_rounds for each statement execute function hg_alltime_sync();
lock table hg_rounds in share mode;   -- the file runs as one transaction: no round lands mid-rebuild
delete from hg_alltime;
insert into hg_alltime (tg_id, country, total, best, rounds, score_total, score_best)
  select x.tg_id, coalesce(x.country, ''), sum(x.banked), max(x.banked), count(*), sum(coalesce(x.score, x.banked)), max(coalesce(x.score, x.banked))
    from hg_rounds x group by 1, 2;

-- internal: every player with rounds in [t0, t1): name, country, total (score), best (score), rounds, the board position
-- (score desc, then best round's score desc, then name ignoring case). The one place the order is defined.
-- (-infinity, infinity) reads the running totals of hg_alltime; any other range sums its rounds.
create or replace function hg_ranked(t0 timestamptz, t1 timestamptz)
returns table (tg_id bigint, name text, country text, total bigint, best int, rounds int, pos int)
language sql stable set search_path = public, pg_temp as $$
  select a.tg_id, p.name, p.country::text, a.total, a.best, a.rounds,
         (row_number() over (order by a.total desc, a.best desc, lower(p.name), a.tg_id))::int
    from (select x.tg_id, sum(coalesce(x.score, x.banked))::bigint as total, max(coalesce(x.score, x.banked)) as best, count(*)::int as rounds
            from hg_rounds x where not ($1 = '-infinity' and $2 = 'infinity') and x.at >= $1 and x.at < $2 group by x.tg_id
          union all
          select s.tg_id, sum(s.score_total)::bigint, max(s.score_best), sum(s.rounds)::int
            from hg_alltime s where $1 = '-infinity' and $2 = 'infinity' group by s.tg_id) a
    join hg_profiles p on p.tg_id = a.tg_id
$$;

-- one finished round: r = {god, banked, rank, heroes, robs, lost, minted, day, score?} (see the header)
-- → {ok:true, week:{total, best, rounds, rank}} (my standing this week by score) | {error:'auth'|'no_profile'|'bad_round'|'too_fast'}
create or replace function hg_round_submit(token uuid, r jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint; cc text; g text; d text; bk bigint; rk bigint; hr bigint; rb bigint; ls bigint; mn bigint; sc bigint; cap int; prev timestamptz;
        t0 timestamptz := date_trunc('week', now() at time zone 'utc') at time zone 'utc'; wk jsonb;
        heroes constant text[] := '{hermes,thor,loki,amirani,dali,robin,koroglu,wukong,anansi,kitsune,anubis,perun}';   -- gods + legends
begin
  select s.tg_id into pid from sessions s where s.token = hg_round_submit.token;
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  select p.country::text into cc from hg_profiles p where p.tg_id = pid;
  if cc is null then return jsonb_build_object('error', 'no_profile'); end if;
  if r is null or jsonb_typeof(r) <> 'object' or jsonb_typeof(r -> 'god') is distinct from 'string' then
    return jsonb_build_object('error', 'bad_round');
  end if;
  g := r ->> 'god';
  if not g = any (heroes) then return jsonb_build_object('error', 'bad_round'); end if;
  if jsonb_typeof(r -> 'day') = 'string' then d := r ->> 'day';
  elsif coalesce(jsonb_typeof(r -> 'day'), 'null') <> 'null' then return jsonb_build_object('error', 'bad_round');
  end if;
  if char_length(d) > 16 then return jsonb_build_object('error', 'bad_round'); end if;
  mn := hg_int(r, 'minted'); bk := hg_int(r, 'banked'); hr := hg_int(r, 'heroes'); rk := hg_int(r, 'rank');
  rb := hg_int(r, 'robs'); ls := hg_int(r, 'lost');
  if coalesce(jsonb_typeof(r -> 'score'), 'null') <> 'null' then   -- sent: it must be a whole number
    sc := hg_int(r, 'score');
    if sc is null then return jsonb_build_object('error', 'bad_round'); end if;
  end if;
  -- caps as in g1: 14x8 + 50x8 + 50x4 + 50x2 = 812; Freya's day 1218, still 15 minutes into Saturday (UTC)
  cap := case when d = 'freya' and 5 in (extract(isodow from now() at time zone 'utc'),
                                         extract(isodow from (now() - interval '15 minutes') at time zone 'utc')) then 1218 else 812 end;
  if mn is null or mn < 1 or mn > cap
     or bk is null or bk < 0 or bk > mn
     or hr is distinct from 8                       -- you + 7 bots (G.BOTS)
     or rk is null or rk < 1 or rk > hr
     or (sc is null and bk * rk > mn)               -- no score: gold is conserved, the rk-1 heroes above you banked at least as much
     or (sc is not null and (sc < bk or sc > bk * 3 or sc > mn * 3 or sc * rk > mn * 3))   -- score: x1..x3 of the gold, ranked by score
     or rb is null or rb < 0 or rb > 1000000
     or ls is null or ls < 0 or ls > 1000000 then
    return jsonb_build_object('error', 'bad_round');
  end if;
  perform pg_advisory_xact_lock(7101, (pid % 2000000000)::int);   -- one submit at a time per player: the pace rules cannot race
  select max(x.at) into prev from hg_rounds x where x.tg_id = pid;
  if prev is not null and prev > now() - interval '140 seconds' then   -- a round is 150 s; 10 s for a slow previous submit
    return jsonb_build_object('error', 'too_fast');
  end if;
  if (select count(*) from hg_rounds x where x.tg_id = pid and x.at > now() - interval '1 day') >= 100 then
    return jsonb_build_object('error', 'too_fast');
  end if;
  insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, day, at, country, score)
    values (pid, g, bk::int, rk::int, hr::int, rb::int, ls::int, mn::int, d, now(), cc, sc::int);
  select jsonb_build_object('total', k.total, 'best', k.best, 'rounds', k.rounds, 'rank', k.pos) into wk
    from hg_ranked(t0, 'infinity'::timestamptz) k where k.tg_id = pid;
  return jsonb_build_object('ok', true, 'week', wk);
end $$;

-- the boards, as in g2 (scope 'week' / 'last' / 'all', anything else reads as 'week'; crown on every row). Keep this body equal
-- to g2's hg_board apart from the countries' gold, which is now coalesce(score, banked) (and score_total for 'all').
-- → {scope, since, until, players:[{name, country, total, best, rounds, mine, crown}] (top 20, total / best = score),
--    me:{rank, total, best, rounds} | null, countries:[{country, players, rounds, gold}] (gold = score), totals:{players, rounds}}.
create or replace function hg_board(token uuid, scope text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pid bigint; sc text := lower(btrim(coalesce(hg_board.scope, '')));
        mon timestamp := date_trunc('week', now() at time zone 'utc');   -- this Monday 00:00 as UTC wall-clock time: the
        t0 timestamptz; t1 timestamptz;                                   -- arithmetic below never sees the session TimeZone
        iso constant text := 'YYYY-MM-DD"T"HH24:MI:SS"Z"'; res jsonb; champ bigint := hg_champion();
begin
  if hg_board.token is not null then select s.tg_id into pid from sessions s where s.token = hg_board.token; end if;
  if sc = 'all' then t0 := '-infinity'; t1 := 'infinity';
  elsif sc = 'last' then t0 := (mon - interval '7 days') at time zone 'utc'; t1 := mon at time zone 'utc';
  else sc := 'week'; t0 := mon at time zone 'utc'; t1 := 'infinity';
  end if;
  with k as (select * from hg_ranked(t0, t1))
  select jsonb_build_object(
    'scope', sc,
    'since', case when sc = 'all' then null else to_char(t0 at time zone 'utc', iso) end,
    'until', case when sc = 'last' then to_char(t1 at time zone 'utc', iso) end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'country', x.country, 'total', x.total, 'best', x.best,
                                                             'rounds', x.rounds, 'mine', x.tg_id is not distinct from pid,
                                                             'crown', x.tg_id is not distinct from champ) order by x.pos)
                           from k x where x.pos <= 20), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', x.pos, 'total', x.total, 'best', x.best, 'rounds', x.rounds) from k x where x.tg_id = pid),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('country', c.country, 'players', c.players, 'rounds', c.rounds, 'gold', c.gold)
                                            order by c.gold desc, c.players desc, c.country)
                             from (select y.country, count(distinct y.tg_id)::int as players, sum(y.rounds)::int as rounds, sum(y.gold)::bigint as gold
                                     from (select coalesce(x.country, p.country)::text as country, x.tg_id, 1 as rounds, coalesce(x.score, x.banked)::bigint as gold
                                             from hg_rounds x join hg_profiles p on p.tg_id = x.tg_id
                                            where sc <> 'all' and x.at >= t0 and x.at < t1
                                           union all
                                           select coalesce(nullif(s.country, ''), p.country::text), s.tg_id, s.rounds, s.score_total
                                             from hg_alltime s join hg_profiles p on p.tg_id = s.tg_id where sc = 'all') y
                                    group by y.country) c), '[]'::jsonb),
    'totals', (select jsonb_build_object('players', count(*), 'rounds', coalesce(sum(x.rounds), 0)) from k x))
  into res;
  return res;
end $$;

-- internal (the ladder): per country, the rounds of [t0, t1): active members, rounds, gold (= the score, coalesce(score, banked)),
-- the first round. A round counts for the country stamped on it (the profile's only for a round without one).
create or replace function hg_country_week(t0 timestamptz, t1 timestamptz)
returns table (country text, members int, rounds int, gold bigint, first_at timestamptz)
language sql stable set search_path = public, pg_temp as $$
  select coalesce(x.country, p.country)::text, count(distinct x.tg_id)::int, count(*)::int, sum(coalesce(x.score, x.banked))::bigint, min(x.at)
    from hg_rounds x join hg_profiles p on p.tg_id = x.tg_id
   where x.at >= $1 and x.at < $2
   group by 1
$$;

revoke all on function hg_alltime_sync(), hg_ranked(timestamptz, timestamptz), hg_country_week(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function hg_round_submit(uuid, jsonb), hg_board(uuid, text) from public;
grant execute on function hg_round_submit(uuid, jsonb), hg_board(uuid, text) to anon, authenticated;
