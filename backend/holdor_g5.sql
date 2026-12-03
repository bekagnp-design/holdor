-- ============================================================
--  FLEECE backend g5 (2026-12-03) — v9 "Golden Hero + streak gift": two free looks earned by play, never sold.
--  Run after holdor_g1..g4.sql (all applied). Additive and safe to re-run: one new table, five new functions; of g4 these are
--  replaced with the same signatures and the same answers for everyone but a Golden Hero: hg_shop, hg_shop_equip. Two check
--  constraints of g4 are widened (hg_shop_items.kind gains 'crown', hg_orders.status gains 'gift'). Re-running g4 alone after
--  g5 puts back its hg_shop / hg_shop_equip bodies (the Golden Hero's crown then no longer shows in the shop): re-run g5 right after.
--  The payment path of g4 (hg_shop_create, hg_pay_precheck, hg_pay_confirm, hg_pay_refund) and its views are not touched.
--
--  The Golden Hero of a week (Monday 00:00 – Monday 00:00 UTC): the player with the highest single-round score
--  (coalesce(hg_rounds.score, banked), the g3 rule) in the PREVIOUS full week; a tie goes to the earlier round (at, then id).
--  hg_golden_weeks   the lazily filled cache: one row per closed week (week = its Monday), the holder's tg_id, the round, the
--                    score; a week without rounds keeps a row with tg_id null. A round is always stamped now(), so a closed week
--                    never changes; a holder whose profile is deleted takes his row with him (cascade) and the week is computed
--                    again from the rounds left.
--  hg_golden(token)  -> {week, until, hero:{name, flag, country, god, score} | null, mine, me_best_this_week, leader_this_week:{name,
--                    flag, score} | null}. week = the Golden week's Monday ('YYYY-MM-DD'); until = when this week ends (the crown
--                    lasts until then); mine = the caller is the hero; me_best_this_week = the caller's best single-round score this
--                    week (null without a round, or a null token); leader_this_week = the best single round this week so far (the
--                    same rule). A null token gives mine = false; an unknown token {error:'auth'}. Never a Telegram id.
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
  round_id bigint,
  score    int,
  at       timestamptz not null default now());
alter table hg_golden_weeks enable row level security;
revoke all on hg_golden_weeks from anon, authenticated;

-- internal: this week's Monday 00:00 UTC
create or replace function hg_gold_monday() returns timestamptz
language sql stable set search_path = public, pg_temp as $$
  select date_trunc('week', now() at time zone 'utc') at time zone 'utc' $$;

-- internal: a country code as a flag emoji (regional indicators)
create or replace function hg_gold_flag(c text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when c ~ '^[A-Za-z]{2}$' then chr(127397 + ascii(upper(substr(c, 1, 1)))) || chr(127397 + ascii(upper(substr(c, 2, 1)))) else '' end $$;

-- internal: the Golden Hero of the previous full week (fills the cache once; null when that week had no round)
create or replace function hg_gold_holder() returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare m timestamptz := hg_gold_monday(); wk date := ((hg_gold_monday() - interval '7 days') at time zone 'utc')::date; pid bigint; ok boolean;
begin
  select true, g.tg_id into ok, pid from hg_golden_weeks g where g.week = wk;
  if ok then return pid; end if;
  insert into hg_golden_weeks (week, tg_id, round_id, score)
    select wk, x.tg_id, x.id, coalesce(x.score, x.banked) from hg_rounds x
      where x.at >= m - interval '7 days' and x.at < m
      order by coalesce(x.score, x.banked) desc, x.at, x.id limit 1
    on conflict (week) do nothing;
  if not found then insert into hg_golden_weeks (week) values (wk) on conflict (week) do nothing; end if;
  select g.tg_id into pid from hg_golden_weeks g where g.week = wk;
  return pid;
end $$;

-- the Golden Hero card: last week's hero, this week's leader, my best this week
create or replace function hg_golden(token uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me bigint; holder bigint; m timestamptz := hg_gold_monday(); hero jsonb; lead jsonb; mb int;
begin
  if token is not null then
    me := hg_shop_who(token);
    if me is null then return jsonb_build_object('error', 'auth'); end if;
  end if;
  holder := hg_gold_holder();
  select jsonb_build_object('name', p.name, 'flag', hg_gold_flag(p.country), 'country', p.country, 'god', x.god, 'score', g.score)
    into hero from hg_golden_weeks g join hg_profiles p on p.tg_id = g.tg_id left join hg_rounds x on x.id = g.round_id
    where g.week = ((m - interval '7 days') at time zone 'utc')::date and g.tg_id is not null;
  select jsonb_build_object('name', p.name, 'flag', hg_gold_flag(p.country), 'score', coalesce(x.score, x.banked))
    into lead from hg_rounds x join hg_profiles p on p.tg_id = x.tg_id
    where x.at >= m order by coalesce(x.score, x.banked) desc, x.at, x.id limit 1;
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

revoke all on function hg_gold_monday(), hg_gold_flag(text), hg_gold_holder(), hg_gold_streak(bigint) from public, anon, authenticated;
revoke all on function hg_golden(uuid), hg_streak(uuid), hg_streak_claim(uuid), hg_shop(uuid), hg_shop_equip(uuid, text, boolean) from public, anon, authenticated;
grant execute on function hg_golden(uuid), hg_streak(uuid), hg_streak_claim(uuid), hg_shop(uuid), hg_shop_equip(uuid, text, boolean) to anon, authenticated, service_role;
