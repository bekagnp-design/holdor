-- ============================================================
--  FLEECE backend g5 (2026-12-03) — v9 "Golden Hero + streak gift": two free looks earned by play, never sold.
--  Run after holdor_g1..g4.sql (all applied). Additive and safe to re-run: one new table, one new index, seven new functions; of g4 these are
--  replaced with the same signatures and the same answers for everyone but a Golden Hero: hg_shop, hg_shop_equip. Two check
--  constraints of g4 are widened (hg_shop_items.kind gains 'crown', hg_orders.status gains 'gift'). Re-running g4 alone after
--  g5 puts back its hg_shop / hg_shop_equip bodies (the Golden Hero's crown then no longer shows in the shop): re-run g5 right after.
--  The payment path of g4 (hg_shop_create, hg_pay_precheck, hg_pay_confirm, hg_pay_refund) and its views are not touched.
--
--  The Golden Hero of a week (Monday 00:00 – Monday 00:00 UTC): the player with the highest single-round score
--  (coalesce(hg_rounds.score, banked), the g3 rule) in the PREVIOUS full week; a tie goes to the earlier round (at, then id).
--  The score is the client's claim (g3 bounds it, it cannot prove it). One guard: a round claiming the theoretical maximum
--  (banked >= minted, i.e. one hero banked every coin of an 8-hero round: score up to minted x 3 for one request) never counts for
--  the Golden Hero (hg_gold_best). The owner voids a forged round by deleting it (delete from hg_rounds where id = …): the week's
--  cached row goes with it (the trigger hg_rounds_golden: an update or delete of a round forgets its week's row, a truncate all rows)
--  and the next call computes the week again from the rounds left (the runner-up).
--  hg_golden_weeks   the lazily filled cache: one row per closed week (week = its Monday), the holder's tg_id, the round, the
--                    score; a week without rounds keeps a row with tg_id null. It is filled only from one minute after Monday
--                    00:00 UTC (a submit begun at 23:59:59 and committed a moment later is still counted); before that the week
--                    is computed on each call. A deleted or edited round forgets its week (trigger), a deleted profile its rows (cascade); otherwise a
--                    closed week does not change (a round is always stamped now()).
--  hg_gold_best(t0, t1) the best eligible round in [t0, t1) (the one place the rule is written); hg_gold_week(t) the previous
--                    week's row as of t (the cache logic; t is a parameter only so the test can check the grace minute).
--  Triggers hg_rounds_golden / hg_rounds_golden_truncate on hg_rounds (function hg_gold_forget), beside g3's two alltime triggers.
--  Index hg_rounds_gold_idx on (coalesce(score, banked) desc, at, id): this week's leader without sorting the week's rounds.
--  hg_golden(token)  -> {week, until, hero:{name, flag, country, god, score} | null, mine, me_best_this_week, leader_this_week:{name,
--                    flag, score} | null}. week = the Golden week's Monday ('YYYY-MM-DD'); until = when this week ends (the crown
--                    lasts until then); mine = the caller is the hero; me_best_this_week = the caller's best single-round score this
--                    week (null without a round, or a null token; every round of mine, the guard does not apply to my own
--                    number); leader_this_week = the best single round this week so far (the same rule as the hero). A null
--                    token gives mine = false; an unknown token {error:'auth'}. Never a Telegram id.
--  The crown: 'crown_golden' in hg_shop_items, kind 'crown', active = false (never sold: hg_shop_create refuses an inactive sku,
--             so no invoice can ever be made for it). Its `stars` is 1 only because the column needs a value: it is never a price,
--             never shown as one (the client shows "Gift") and never charged. No hg_owned row: hg_shop(token) reports it in items
--             (sold false), owned and equipped for the current holder while his week lasts; hg_shop_equip answers ok for it (it is
--             always worn) and lists it in equipped. Nothing about it reaches hg_orders.
--  The 7-day streak gift:
--  hg_streak(token)        -> {days, claimed, can_claim}: days = consecutive UTC days ending today or yesterday with at least one
--                             round in hg_rounds (0 when neither); claimed = the gift was taken; can_claim = days >= 7 and not claimed.
--                             A null or unknown token {error:'auth'}.
--  hg_streak_claim(token)  -> {ok:true, sku:'trail_laurel', days} | {error:'auth'|'not_yet'|'claimed'}: once per player (advisory
--                             lock 7106 per player). It writes an hg_orders row with status 'gift' (stars = the item's nominal 1,
--                             no charge id, paid_at = now, note 'streak 7 days') and the hg_owned row pointing at it, so g4's
--                             NOT NULL order_id holds and every g4 reader stays right: hg_v_revenue counts status 'paid' only and
--                             hg_v_to_refund status 'orphan' only (a gift is neither), hg_pay_refund finds orders by charge id (a gift
--                             has none), hg_pay_precheck / hg_pay_confirm refuse an order that is not pending. 'trail_laurel' is kind
--                             'trail', active = false, stars 1 (nominal, as above), never sold. The look is not worn by itself: the
--                             player equips it like any other.
--  RLS on for the new table, anon / authenticated no table rights; every function security definer, search_path = public, pg_temp.
--  anon / authenticated execute hg_golden, hg_streak, hg_streak_claim (and g4's hg_shop, hg_shop_equip); the helpers stay closed.
--  WARNING (ops): g4 and g5 define hg_shop / hg_shop_equip. Re-running holdor_g4.sql after g5 silently puts back g4's bodies (the
--  Golden crown then vanishes from the shop): always re-run g5 right after g4. g5_test checks hg_shop's body calls hg_gold_holder.
--  Test (local Postgres only, never a Supabase project): python3 backend/test/g5_test.py  (README: backend/test/README.md).
-- ============================================================

-- the two gift looks (never sold; `stars` = 1 is a nominal value the column needs, never a price)
alter table hg_shop_items drop constraint if exists hg_shop_items_kind_check;
alter table hg_shop_items add constraint hg_shop_items_kind_check check (kind in ('aura', 'trail', 'frame', 'medal', 'crown'));
alter table hg_orders drop constraint if exists hg_orders_status_check;
alter table hg_orders add constraint hg_orders_status_check check (status in ('pending', 'paid', 'failed', 'orphan', 'refunded', 'gift'));
insert into hg_shop_items (sku, kind, title, description, stars, sort, active) values
  ('crown_golden', 'crown', 'Golden crown', 'Worn for one week by the Golden Hero: the best single round of the last week. Never sold. A look only: it changes no number in the game.', 1, 200, false),
  ('trail_laurel', 'trail', 'Laurel trail', 'A gift for playing 7 days in a row. Never sold. A look only: it changes no number in the game.', 1, 210, false)
on conflict (sku) do update set kind = excluded.kind, title = excluded.title, description = excluded.description,
  stars = excluded.stars, sort = excluded.sort, active = false;

create table if not exists hg_golden_weeks (
  week     date primary key,                                               -- the week's Monday (UTC)
  tg_id    bigint references hg_profiles(tg_id) on delete cascade,         -- null: no round that week
  round_id bigint,                                                         -- the round (hg_gold_forget keeps it true)
  score    int,
  at       timestamptz not null default now());
alter table hg_golden_weeks drop constraint if exists hg_golden_weeks_round_fk;   -- (a draft had a foreign key: it blocked truncate)
alter table hg_golden_weeks enable row level security;
revoke all on hg_golden_weeks from anon, authenticated;
create index if not exists hg_rounds_gold_idx on hg_rounds ((coalesce(score, banked)) desc, at, id);

-- internal: moderation on hg_rounds (an update or delete of a round, a truncate) forgets the cached week(s) the round belongs to, so
-- the next call computes that week again from the rounds left (a voided forgery hands the crown to the runner-up). A trigger, not a
-- foreign key: a foreign key would make a plain `truncate hg_rounds` fail (g3 keeps truncate working).
create or replace function hg_gold_forget() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'TRUNCATE' then delete from hg_golden_weeks; return null; end if;
  delete from hg_golden_weeks g where g.week = (date_trunc('week', old.at at time zone 'utc'))::date or g.round_id = old.id
     or (tg_op = 'UPDATE' and g.week = (date_trunc('week', new.at at time zone 'utc'))::date);
  return null;
end $$;
drop trigger if exists hg_rounds_golden on hg_rounds;
create trigger hg_rounds_golden after update or delete on hg_rounds for each row execute function hg_gold_forget();
drop trigger if exists hg_rounds_golden_truncate on hg_rounds;
create trigger hg_rounds_golden_truncate after truncate on hg_rounds for each statement execute function hg_gold_forget();

-- internal: this week's Monday 00:00 UTC
create or replace function hg_gold_monday() returns timestamptz
language sql stable set search_path = public, pg_temp as $$
  select date_trunc('week', now() at time zone 'utc') at time zone 'utc' $$;

-- internal: a country code as a flag emoji (regional indicators)
create or replace function hg_gold_flag(c text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when c ~ '^[A-Za-z]{2}$' then chr(127397 + ascii(upper(substr(c, 1, 1)))) || chr(127397 + ascii(upper(substr(c, 2, 1)))) else '' end $$;

-- internal: the best round in [t0, t1) that may hold the crown (the guard: not the theoretical maximum, banked >= minted)
create or replace function hg_gold_best(t0 timestamptz, t1 timestamptz) returns table (tg_id bigint, round_id bigint, score int)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.tg_id, x.id, coalesce(x.score, x.banked) from hg_rounds x
    where x.at >= t0 and x.at < t1 and x.banked < x.minted
    order by coalesce(x.score, x.banked) desc, x.at, x.id limit 1 $$;

-- internal: the previous full week's row as of t (one row; tg_id null when that week had no eligible round). The cache is filled
-- once, from one minute after Monday 00:00 UTC; before that the week is computed on each call.
create or replace function hg_gold_week(t timestamptz default now()) returns table (tg_id bigint, round_id bigint, score int)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare m timestamptz := date_trunc('week', t at time zone 'utc') at time zone 'utc'; wk date;
begin
  wk := ((m - interval '7 days') at time zone 'utc')::date;
  return query select g.tg_id, g.round_id, g.score from hg_golden_weeks g where g.week = wk;
  if found then return; end if;
  if t < m + interval '1 minute' then
    return query select b.tg_id, b.round_id, b.score from hg_gold_best(m - interval '7 days', m) b;
    if not found then return query select null::bigint, null::bigint, null::int; end if;
    return;
  end if;
  insert into hg_golden_weeks (week, tg_id, round_id, score)
    select wk, b.tg_id, b.round_id, b.score from hg_gold_best(m - interval '7 days', m) b
    on conflict (week) do nothing;
  insert into hg_golden_weeks (week) values (wk) on conflict (week) do nothing;   -- no eligible round: a row with tg_id null
  return query select g.tg_id, g.round_id, g.score from hg_golden_weeks g where g.week = wk;
end $$;

-- internal: the Golden Hero of the previous full week (null when that week had no eligible round)
create or replace function hg_gold_holder() returns bigint
language sql security definer set search_path = public, pg_temp as $$
  select w.tg_id from hg_gold_week(now()) w limit 1 $$;

-- the Golden Hero card: last week's hero, this week's leader, my best this week
create or replace function hg_golden(token uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me bigint; holder bigint; rid bigint; hs int; m timestamptz := hg_gold_monday(); hero jsonb; lead jsonb; mb int;
begin
  if token is not null then
    me := hg_shop_who(token);
    if me is null then return jsonb_build_object('error', 'auth'); end if;
  end if;
  select w.tg_id, w.round_id, w.score into holder, rid, hs from hg_gold_week(now()) w limit 1;
  if holder is not null then
    select jsonb_build_object('name', p.name, 'flag', hg_gold_flag(p.country), 'country', p.country, 'god', x.god, 'score', hs)
      into hero from hg_profiles p left join hg_rounds x on x.id = rid where p.tg_id = holder;
  end if;
  select jsonb_build_object('name', p.name, 'flag', hg_gold_flag(p.country), 'score', b.score)
    into lead from hg_gold_best(m, m + interval '7 days') b join hg_profiles p on p.tg_id = b.tg_id;
  if me is not null then select max(coalesce(x.score, x.banked)) into mb from hg_rounds x where x.tg_id = me and x.at >= m; end if;
  return jsonb_build_object('week', to_char((m - interval '7 days') at time zone 'utc', 'YYYY-MM-DD'), 'until', m + interval '7 days',
    'hero', hero, 'mine', me is not null and holder is not null and me = holder,
    'me_best_this_week', mb, 'leader_this_week', lead);
end $$;

-- internal: the streak of a player (consecutive UTC days ending today or yesterday, each with a round)
create or replace function hg_gold_streak(pid bigint) returns int
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d date; want date; n int := 0; today date := (now() at time zone 'utc')::date;
begin
  for d in select distinct (x.at at time zone 'utc')::date as dd from hg_rounds x
             where x.tg_id = pid and x.at < (today + 1)::timestamp at time zone 'utc' order by 1 desc loop
    if want is null then
      if d < today - 1 then return 0; end if;
      want := d;
    end if;
    if d <> want then exit; end if;
    n := n + 1; want := want - 1;
  end loop;
  return n;
end $$;

create or replace function hg_streak(token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_shop_who(token); n int; c boolean;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  n := hg_gold_streak(pid);
  c := exists (select 1 from hg_orders o where o.tg_id = pid and o.sku = 'trail_laurel' and o.status = 'gift');
  return jsonb_build_object('days', n, 'claimed', c, 'can_claim', n >= 7 and not c);
end $$;

create or replace function hg_streak_claim(token uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_shop_who(token); n int; oid uuid; st int;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  perform pg_advisory_xact_lock(7106, (pid % 2000000000)::int);
  if exists (select 1 from hg_orders o where o.tg_id = pid and o.sku = 'trail_laurel' and o.status = 'gift')
     or exists (select 1 from hg_owned w where w.tg_id = pid and w.sku = 'trail_laurel') then
    return jsonb_build_object('error', 'claimed'); end if;
  n := hg_gold_streak(pid);
  if n < 7 then return jsonb_build_object('error', 'not_yet', 'days', n); end if;
  select i.stars into st from hg_shop_items i where i.sku = 'trail_laurel';
  insert into hg_orders (tg_id, sku, stars, status, note, paid_at) values (pid, 'trail_laurel', coalesce(st, 1), 'gift', 'streak 7 days', now())
    returning id into oid;
  insert into hg_owned (tg_id, sku, order_id) values (pid, 'trail_laurel', oid);
  return jsonb_build_object('ok', true, 'sku', 'trail_laurel', 'days', n);
end $$;

-- the shop (g4's answer, plus the Golden crown for the current holder: in items with sold = false, owned and equipped)
create or replace function hg_shop(token uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint; its jsonb; gold boolean := false; own jsonb; eq jsonb;
begin
  if token is not null then
    pid := hg_shop_who(token);
    if pid is null then return jsonb_build_object('error', 'auth'); end if;
    gold := pid = hg_gold_holder();
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'kind', i.kind, 'title', i.title, 'description', i.description, 'stars', i.stars, 'sold', i.active) order by i.sort, i.sku), '[]'::jsonb)
    into its from hg_shop_items i
    where i.active or (pid is not null and exists (select 1 from hg_owned o where o.tg_id = pid and o.sku = i.sku))
       or (gold and i.sku = 'crown_golden');
  select coalesce(jsonb_agg(s order by s), '[]'::jsonb) into own
    from (select o.sku as s from hg_owned o where o.tg_id = pid union select 'crown_golden' where coalesce(gold, false)) z;
  select coalesce(jsonb_agg(s order by s), '[]'::jsonb) into eq
    from (select o.sku as s from hg_owned o where o.tg_id = pid and o.equipped union select 'crown_golden' where coalesce(gold, false)) z;
  return jsonb_build_object('items', its, 'owned', own, 'equipped', eq);
end $$;

-- wear or take off an owned look (g4), the Golden crown always worn by its holder (a tap on it changes nothing)
create or replace function hg_shop_equip(token uuid, sku text, wear boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_shop_who(token); k text; gold boolean;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  gold := coalesce(pid = hg_gold_holder(), false);
  if sku = 'crown_golden' and not gold then return jsonb_build_object('error', 'not_owned'); end if;
  if sku is null then
    if coalesce(wear, false) then return jsonb_build_object('error', 'not_owned'); end if;
    update hg_owned o set equipped = false where o.tg_id = pid and o.equipped;
  elsif sku <> 'crown_golden' then
    select i.kind into k from hg_owned o join hg_shop_items i on i.sku = o.sku where o.tg_id = pid and o.sku = hg_shop_equip.sku;
    if k is null then return jsonb_build_object('error', 'not_owned'); end if;
    if coalesce(wear, false) then
      update hg_owned o set equipped = (o.sku = hg_shop_equip.sku)
        where o.tg_id = pid and o.sku in (select i.sku from hg_shop_items i where i.kind = k);
    else
      update hg_owned o set equipped = false where o.tg_id = pid and o.sku = hg_shop_equip.sku;
    end if;
  end if;
  return jsonb_build_object('ok', true,
    'equipped', coalesce((select jsonb_agg(s order by s) from (select o.sku as s from hg_owned o where o.tg_id = pid and o.equipped
                                                                union select 'crown_golden' where gold) z), '[]'::jsonb));
end $$;

revoke all on function hg_gold_forget(), hg_gold_monday(), hg_gold_flag(text), hg_gold_best(timestamptz, timestamptz), hg_gold_week(timestamptz), hg_gold_holder(), hg_gold_streak(bigint)
  from public, anon, authenticated;
revoke all on function hg_golden(uuid), hg_streak(uuid), hg_streak_claim(uuid), hg_shop(uuid), hg_shop_equip(uuid, text, boolean) from public, anon, authenticated;
grant execute on function hg_golden(uuid), hg_streak(uuid), hg_streak_claim(uuid), hg_shop(uuid), hg_shop_equip(uuid, text, boolean) to anon, authenticated, service_role;
