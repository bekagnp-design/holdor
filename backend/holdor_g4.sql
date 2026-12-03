-- ============================================================
--  FLEECE backend g4 (2026-12-03) — the Stars shop: cosmetics only, paid with Telegram Stars, no power ever.
--  Run after holdor_g1.sql (players + sessions of holdor_supabase.sql, the FLEECE session token). Additive and safe to re-run:
--  four new tables, one view, eight new functions; nothing older is dropped or replaced. The TD payment path of holdor_v9.sql
--  (payments, pay_create / pay_precheck / pay_confirm / pay_refund / pay_shop / pay_status) is not touched: FLEECE orders live
--  in their own table and the Edge Function `stars` routes them by the invoice payload ('hg:' + order id; a TD payload is a
--  bare uuid), so a TD payment runs exactly as before.
--  WARNING: holdor_g5.sql replaces hg_shop / hg_shop_equip (the Golden Hero's crown). Re-running this file after g5 silently puts
--  back the bodies below and the crown vanishes from the shop: always re-run holdor_g5.sql right after this file.
--  hg_shop_items   the catalogue: sku, kind (aura | trail | frame | medal), title (<= 32, Telegram's invoice title), description
--                  (<= 255), stars (the price; the server is the only price source: the invoice is made from this row),
--                  sort, active (false = withdrawn: no longer sold, still worn by those who own it; re-running the file
--                  never sells a withdrawn look again). Eight looks, 25..150 Stars. A cosmetic is drawn on the player's own screen and never changes
--                  any number of the game (the client draws it; the server keeps no game effect for it).
--  hg_orders       one row per invoice: pending -> paid | failed | orphan | refunded; the Telegram charge id is unique (a
--                  payment counts once). 'failed' = the payer or the amount did not match; 'orphan' = the Stars were taken
--                  but the item could not be given (already owned through another order, or a second payment of an order
--                  that was already closed: its own row, `note` 'second payment of <id>'): the owner refunds those by hand
--                  (refundStarPayment), and the refund then closes the row. A look withdrawn between the check and the
--                  payment is still given (it was paid for). A pending order older than 24 h is refused at the check.
--  hg_pay_strays   a charge that fits no order (an unknown order id, or another payer than the order's): Telegram took the
--                  Stars, so it is recorded here (charge, payload id, payer, amount, currency, why) for a refund by hand;
--                  hg_pay_refund then stamps refunded_at. Nothing is given for it.
--  hg_owned        what a player owns (one row per sku, from the paid order) and whether it is equipped (one per kind).
--  hg_shop(token)                     -> {items:[{sku, kind, title, description, stars, sold}], owned:[sku], equipped:[sku]};
--                                        sold = true for the looks on sale; a withdrawn look the caller owns comes too, with
--                                        sold = false (so they can still wear it or take it off). A null token gives owned =
--                                        equipped = []; an unknown token {error:'auth'}.
--  hg_shop_equip(token, sku, wear)    -> {ok:true, equipped:[sku]} | {error:'auth'|'not_owned'}: equips an owned look (and
--                                        takes off the other of its kind) or takes it off. sku null + wear false = all off.
--  hg_shop_create(token, sku)         -> {id, sku, title, description, stars} | {error:'auth'|'bad_item'|'owned'|'too_many'}
--                                        (service role only: the Edge Function makes the invoice from this answer; at most
--                                        20 open orders an hour per player; serialised per player, advisory lock 7105).
--  hg_pay_precheck(id, tg, stars, currency)        -> {ok} | {ok:false, why}   (service role only; 'order expired' after 24 h)
--  hg_pay_confirm(id, tg, stars, currency, charge) -> {ok, sku} | {ok:true, dup:true} | {ok:false, why}; idempotent: the same
--                                        charge again changes nothing (Telegram retries). A new charge that cannot be given
--                                        is never lost: an 'orphan' row in hg_orders or a row in hg_pay_strays. (service role only)
--  hg_pay_refund(charge)                -> {ok} | {ok:true, dup:true} | {ok:false, why:'unknown'}: the item leaves hg_owned (and
--                                        so is no longer equipped), the order is 'refunded'; a stray charge gets refunded_at.
--                                        (service role only)
--  `id` is text (the payload without 'hg:'), so a malformed id reads as an unknown order, never an exception.
--  RLS is on with no policies and anon / authenticated have no table rights; every function is security definer with
--  search_path = public, pg_temp. anon / authenticated execute only hg_shop and hg_shop_equip. No answer holds a Telegram id.
--  hg_v_revenue: the owner's dashboard (paid FLEECE orders per UTC day and sku; security_invoker); no app access.
--  hg_v_to_refund: the Stars taken for nothing (orphan orders and stray charges not refunded yet); security_invoker, no app access.
--  Test (local Postgres only, never a Supabase project): python3 backend/test/g4_test.py  (README: backend/test/README.md).
-- ============================================================
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;   -- Supabase has it; only for the local copy
end $$;

create table if not exists hg_shop_items (
  sku         text primary key check (sku ~ '^[a-z][a-z0-9_]{1,31}$'),
  kind        text not null check (kind in ('aura', 'trail', 'frame', 'medal')),
  title       text not null check (char_length(title) between 1 and 32),
  description text not null check (char_length(description) between 1 and 255),
  stars       int  not null check (stars between 1 and 10000),
  sort        int  not null default 0,
  active      boolean not null default true);
create table if not exists hg_orders (
  id          uuid primary key default gen_random_uuid(),
  tg_id       bigint not null references players(tg_id) on delete cascade,
  sku         text not null references hg_shop_items(sku),
  stars       int  not null check (stars > 0),
  status      text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'orphan', 'refunded')),
  charge_id   text unique,
  note        text,
  created_at  timestamptz not null default now(),
  paid_at     timestamptz,
  refunded_at timestamptz);
create table if not exists hg_pay_strays (
  charge_id   text primary key,
  order_ref   text,
  tg_id       bigint,
  stars       int,
  currency    text,
  why         text not null,
  at          timestamptz not null default now(),
  refunded_at timestamptz);
create index if not exists hg_orders_player_idx on hg_orders (tg_id, status, created_at);
create table if not exists hg_owned (
  tg_id    bigint not null references players(tg_id) on delete cascade,
  sku      text not null references hg_shop_items(sku),
  order_id uuid not null references hg_orders(id),
  equipped boolean not null default false,
  at       timestamptz not null default now(),
  primary key (tg_id, sku));
alter table hg_shop_items enable row level security;
alter table hg_orders enable row level security;
alter table hg_owned enable row level security;
alter table hg_pay_strays enable row level security;
revoke all on hg_shop_items, hg_orders, hg_owned, hg_pay_strays from anon, authenticated;

-- the catalogue (the prices here are the only prices; re-running the file puts these rows back as they are written, except
-- `active`: a withdrawn look stays withdrawn. Titles are short: the shop card shows them whole on a 320 px phone)
insert into hg_shop_items (sku, kind, title, description, stars, sort) values
  ('aura_ember',   'aura',  'Ember aura',       'A slow ember glow around your hero. A look only: it changes no number in the game.', 50, 10),
  ('aura_frost',   'aura',  'Frost aura',       'A cold blue shimmer around your hero. A look only: it changes no number in the game.', 50, 20),
  ('aura_jade',    'aura',  'Jade aura',        'A green enamel glow around your hero. A look only: it changes no number in the game.', 75, 30),
  ('trail_sparks', 'trail', 'Spark trail',      'Sparks follow your hero on the run. A look only: it changes no number in the game.', 40, 40),
  ('trail_stars',  'trail', 'Star trail',       'Small stars follow your hero on the run. A look only: it changes no number in the game.', 75, 50),
  ('trail_petals', 'trail', 'Petal trail',      'Petals drift behind your hero. A look only: it changes no number in the game.', 60, 60),
  ('frame_gold',   'frame', 'Gold frame',       'A gold frame around your name over your hero. A look only: it changes no number in the game.', 25, 70),
  ('medal_enamel', 'medal', 'Enamel medal',     'A jewelled enamel rim for your home medallion and your hero. A look only: it changes no number in the game.', 150, 80)
on conflict (sku) do update set kind = excluded.kind, title = excluded.title, description = excluded.description,
  stars = excluded.stars, sort = excluded.sort;

-- internal: the caller's tg_id from a session token (null when unknown)
create or replace function hg_shop_who(token uuid) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select s.tg_id from sessions s where s.token = hg_shop_who.token $$;

-- internal: an order id from text (null when it is not a uuid)
create or replace function hg_shop_oid(id text) returns uuid language plpgsql immutable set search_path = '' as $$
begin
  if id is null or id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  return id::uuid;
end $$;

-- the shop: the items on sale (by sort), the withdrawn ones I own, and what I own / wear
create or replace function hg_shop(token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pid bigint; its jsonb;
begin
  if token is not null then
    pid := hg_shop_who(token);
    if pid is null then return jsonb_build_object('error', 'auth'); end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'kind', i.kind, 'title', i.title, 'description', i.description, 'stars', i.stars, 'sold', i.active) order by i.sort, i.sku), '[]'::jsonb)
    into its from hg_shop_items i
    where i.active or (pid is not null and exists (select 1 from hg_owned o where o.tg_id = pid and o.sku = i.sku));
  return jsonb_build_object('items', its,
    'owned', coalesce((select jsonb_agg(o.sku order by o.sku) from hg_owned o where o.tg_id = pid), '[]'::jsonb),
    'equipped', coalesce((select jsonb_agg(o.sku order by o.sku) from hg_owned o where o.tg_id = pid and o.equipped), '[]'::jsonb));
end $$;

-- wear or take off an owned look (one per kind)
create or replace function hg_shop_equip(token uuid, sku text, wear boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_shop_who(token); k text;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  if sku is null then
    if coalesce(wear, false) then return jsonb_build_object('error', 'not_owned'); end if;
    update hg_owned o set equipped = false where o.tg_id = pid and o.equipped;
  else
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
    'equipped', coalesce((select jsonb_agg(o.sku order by o.sku) from hg_owned o where o.tg_id = pid and o.equipped), '[]'::jsonb));
end $$;

-- an order for one item (the Edge Function makes the invoice from this answer: title, description, stars)
create or replace function hg_shop_create(token uuid, sku text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid bigint := hg_shop_who(token); it hg_shop_items; n int; oid uuid;
begin
  if pid is null then return jsonb_build_object('error', 'auth'); end if;
  perform pg_advisory_xact_lock(7105, (pid % 2000000000)::int);
  select * into it from hg_shop_items i where i.sku = hg_shop_create.sku and i.active;
  if it.sku is null then return jsonb_build_object('error', 'bad_item'); end if;
  if exists (select 1 from hg_owned o where o.tg_id = pid and o.sku = it.sku) then return jsonb_build_object('error', 'owned'); end if;
  select count(*) into n from hg_orders o where o.tg_id = pid and o.status = 'pending' and o.created_at > now() - interval '1 hour';
  if n >= 20 then return jsonb_build_object('error', 'too_many'); end if;
  insert into hg_orders (tg_id, sku, stars) values (pid, it.sku, it.stars) returning id into oid;
  return jsonb_build_object('id', oid, 'sku', it.sku, 'title', it.title, 'description', it.description, 'stars', it.stars);
end $$;

-- Telegram asks "may I take the Stars?": yes only for an open order of this payer, this amount, in Stars, of an item still sold
-- and not owned yet
create or replace function hg_pay_precheck(id text, tg bigint, stars int, currency text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o hg_orders;
begin
  select * into o from hg_orders x where x.id = hg_shop_oid(hg_pay_precheck.id);
  if o.id is null then return jsonb_build_object('ok', false, 'why', 'unknown order'); end if;
  if o.tg_id is distinct from hg_pay_precheck.tg or o.stars is distinct from hg_pay_precheck.stars or hg_pay_precheck.currency is distinct from 'XTR' then
    return jsonb_build_object('ok', false, 'why', 'order does not match'); end if;
  if o.status <> 'pending' then return jsonb_build_object('ok', false, 'why', 'order is closed'); end if;
  if o.created_at < now() - interval '24 hours' then return jsonb_build_object('ok', false, 'why', 'order expired'); end if;
  if not exists (select 1 from hg_shop_items i where i.sku = o.sku and i.active) then return jsonb_build_object('ok', false, 'why', 'item gone'); end if;
  if exists (select 1 from hg_owned w where w.tg_id = o.tg_id and w.sku = o.sku) then return jsonb_build_object('ok', false, 'why', 'already yours'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- the Stars are taken: the item is the player's, once (the charge id is unique; a repeated message changes nothing)
create or replace function hg_pay_confirm(id text, tg bigint, stars int, currency text, charge text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o hg_orders;
begin
  if charge is null or charge = '' then return jsonb_build_object('ok', false, 'why', 'no charge id'); end if;
  select * into o from hg_orders x where x.id = hg_shop_oid(hg_pay_confirm.id) for update;
  if o.id is not null and o.charge_id = charge then return jsonb_build_object('ok', o.status in ('paid', 'refunded'), 'dup', true, 'status', o.status); end if;
  -- a charge already recorded anywhere (another order, a stray): a retry, nothing new was taken
  if exists (select 1 from hg_orders q where q.charge_id = charge) or exists (select 1 from hg_pay_strays s where s.charge_id = charge) then
    return jsonb_build_object('ok', false, 'why', 'order is closed', 'dup', true); end if;
  -- a new charge that fits no open order: Telegram took the Stars, so it is recorded for a refund by hand, never lost
  if o.id is null or (o.status <> 'pending' and o.tg_id is distinct from hg_pay_confirm.tg) then
    insert into hg_pay_strays (charge_id, order_ref, tg_id, stars, currency, why)
      values (charge, left(hg_pay_confirm.id, 80), hg_pay_confirm.tg, hg_pay_confirm.stars, left(hg_pay_confirm.currency, 8),
              case when o.id is null then 'unknown order' else 'another payer than the order''s' end)
      on conflict (charge_id) do nothing;
    return jsonb_build_object('ok', false, 'why', case when o.id is null then 'unknown order' else 'order does not match' end); end if;
  if o.status <> 'pending' then   -- the same invoice paid again (opened twice, two devices): an orphan row of its own
    insert into hg_orders (tg_id, sku, stars, status, charge_id, note, paid_at)
      values (o.tg_id, o.sku, case when hg_pay_confirm.stars > 0 then hg_pay_confirm.stars else o.stars end, 'orphan', charge,
              'second payment of ' || o.id || ' (' || coalesce(hg_pay_confirm.stars::text, '?') || ' ' || coalesce(hg_pay_confirm.currency, '?') || ')', now())
      on conflict (charge_id) do nothing;
    return jsonb_build_object('ok', false, 'why', 'orphan'); end if;
  if o.tg_id is distinct from hg_pay_confirm.tg or o.stars is distinct from hg_pay_confirm.stars or hg_pay_confirm.currency is distinct from 'XTR' then
    update hg_orders set status = 'failed', charge_id = charge, note = 'mismatch: payer ' || coalesce(hg_pay_confirm.tg::text, '?') || ', ' || coalesce(hg_pay_confirm.stars::text, '?') || ' ' || coalesce(hg_pay_confirm.currency, '?')
      where hg_orders.id = o.id;
    return jsonb_build_object('ok', false, 'why', 'order does not match'); end if;
  if exists (select 1 from hg_owned w where w.tg_id = o.tg_id and w.sku = o.sku) then   -- two invoices paid for one look: refund by hand
    update hg_orders set status = 'orphan', charge_id = charge, paid_at = now(), note = 'already owned' where hg_orders.id = o.id;
    return jsonb_build_object('ok', false, 'why', 'orphan'); end if;
  update hg_orders set status = 'paid', charge_id = charge, paid_at = now() where hg_orders.id = o.id;
  insert into hg_owned (tg_id, sku, order_id) values (o.tg_id, o.sku, o.id);
  return jsonb_build_object('ok', true, 'sku', o.sku);
end $$;

-- Telegram gave the Stars back: the item leaves the player (and so is no longer worn)
create or replace function hg_pay_refund(charge text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare o hg_orders; at0 timestamptz;
begin
  select * into o from hg_orders x where x.charge_id = hg_pay_refund.charge and hg_pay_refund.charge <> '' for update;
  if o.id is null then   -- a stray charge (no order): stamp it
    update hg_pay_strays s set refunded_at = coalesce(s.refunded_at, now()) where s.charge_id = hg_pay_refund.charge returning s.refunded_at into at0;
    if not found then return jsonb_build_object('ok', false, 'why', 'unknown'); end if;
    return jsonb_build_object('ok', true, 'stray', true); end if;
  if o.status = 'refunded' then return jsonb_build_object('ok', true, 'dup', true); end if;
  delete from hg_owned w where w.order_id = o.id;
  update hg_orders set status = 'refunded', refunded_at = now(), note = coalesce(note || '; ', '') || 'refunded, was ' || o.status where hg_orders.id = o.id;
  return jsonb_build_object('ok', true, 'sku', o.sku);
end $$;

-- the owner's dashboard: paid FLEECE orders per UTC day and item (the Stars the player paid, not what Telegram pays out)
create or replace view hg_v_revenue with (security_invoker = true) as
  select (o.paid_at at time zone 'utc')::date as day, o.sku, count(*) as orders, sum(o.stars) as stars, count(distinct o.tg_id) as payers
    from hg_orders o where o.status = 'paid' group by 1, 2 order by 1 desc, 2;
revoke all on hg_v_revenue from anon, authenticated;
-- the owner's to-do: Stars taken for nothing, not refunded yet (refund by hand with refundStarPayment)
create or replace view hg_v_to_refund with (security_invoker = true) as
  select 'order'::text as src, o.charge_id, o.tg_id, o.stars, o.sku, o.note as why, o.paid_at as at
    from hg_orders o where o.status = 'orphan'
  union all
  select 'stray', s.charge_id, s.tg_id, s.stars, null, s.why, s.at from hg_pay_strays s where s.refunded_at is null;
revoke all on hg_v_to_refund from anon, authenticated;

revoke all on function hg_shop_who(uuid), hg_shop_oid(text) from public, anon, authenticated;
revoke all on function hg_shop(uuid), hg_shop_equip(uuid, text, boolean), hg_shop_create(uuid, text),
  hg_pay_precheck(text, bigint, int, text), hg_pay_confirm(text, bigint, int, text, text), hg_pay_refund(text) from public, anon, authenticated;
grant execute on function hg_shop(uuid), hg_shop_equip(uuid, text, boolean) to anon, authenticated, service_role;
grant execute on function hg_shop_create(uuid, text), hg_pay_precheck(text, bigint, int, text), hg_pay_confirm(text, bigint, int, text, text),
  hg_pay_refund(text) to service_role;
