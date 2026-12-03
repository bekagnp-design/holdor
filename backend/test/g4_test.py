# g4 (FLEECE, the Stars shop: cosmetics only): the catalogue (8 looks, 25..150 Stars, the server the only price source),
# hg_shop / hg_shop_equip (anon, with the session token), hg_shop_create (service role: the Edge Function makes the invoice from it;
# owned items, unknown items and a 21st open order in an hour refused), the payment path hg_pay_precheck / hg_pay_confirm /
# hg_pay_refund (service role only; payer, amount and currency checked; idempotent confirm; two paid invoices for one look give an
# orphan for a refund by hand; a refund takes the item away and off), rights (RLS, no table rights, grants, security definer,
# search_path with pg_temp), no Telegram id in any answer, the TD payment functions of v9 untouched (their definitions equal
# before and after g4), re-running g4 (and g1 + g2 + g3 + g4).
# Loads g1, g2, g3, g4 itself on a database prepared like run_all.sh (players + sessions of holdor_supabase.sql, v9's payments).
# Local database only (HG_DB picks another local database); never a Supabase project.
import os, json, uuid
import psycopg2
DSN = dict(host='127.0.0.1', dbname=os.environ.get('HG_DB', 'postgres'), user='postgres', password='pg')
db = psycopg2.connect(**DSN); db.autocommit = True
def q(sql, *a):
    with db.cursor() as c: c.execute(sql, a); return c.fetchall() if c.description else []
def q1(sql, *a):
    r = q(sql, *a); return r[0][0] if r else None
def call(role, fn, **kw):
    with db.cursor() as c:
        c.execute(f'set role {role}')
        try:
            args = ', '.join(f'{k} := %({k})s' for k in kw)
            c.execute(f'select {fn}({args})', kw); return c.fetchone()[0]
        finally: c.execute('reset role')
def refused(fn, role='anon', **kw):
    try: call(role, fn, **kw); return None
    except psycopg2.Error as e: return (e.diag.message_primary or str(e)).strip()
fails = []
def check(name, cond, info=''):
    print(('OK  ' if cond else 'FAIL'), name, '' if cond and not os.environ.get('V') else info)
    if not cond: fails.append(name)
here = os.path.dirname(os.path.abspath(__file__))
SQL = {f: open(os.path.join(here, '..', f'holdor_{f}.sql'), encoding='utf-8').read() for f in ('g1', 'g2', 'g3', 'g4')}
def load(*names):
    for n in names:
        with db.cursor() as c: c.execute(SQL[n])
TD = ('pay_create', 'pay_precheck', 'pay_confirm', 'pay_refund', 'pay_shop', 'pay_status', 'pay_secret', 'pay_setup_done')
def td_defs():
    return q("select p.proname, md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
             "where n.nspname = 'public' and p.proname = any(%s) order by 1, 2", list(TD))
load('g1', 'g2', 'g3')
before = td_defs()
load('g4'); load('g4')   # safe to re-run
check('the TD payment functions of v9 are untouched by g4 (definitions equal)', td_defs() == before and len(before) >= 6, before)

BASE = 995600000
PID = {k: BASE + i + 1 for i, k in enumerate('ABCD')}
ALL = tuple(PID.values())
q('delete from hg_owned where tg_id in %s', ALL); q('delete from hg_orders where tg_id in %s', ALL)
q('delete from sessions where tg_id in %s', ALL); q('delete from players where tg_id in %s', ALL)
for pid in ALL: q('insert into players (tg_id, name) values (%s, %s)', pid, f'tg{pid}')
TOK = {k: q1('insert into sessions (tg_id) values (%s) returning token::text', PID[k]) for k in PID}
seen = []
def A(fn, **kw):   # the app (anon)
    r = call('anon', fn, **kw); seen.append(r); return r
def S(fn, **kw):   # the Edge Function (service role)
    r = call('service_role', fn, **kw); seen.append(r); return r

# ---- the catalogue ----
shop = A('hg_shop', token=None)
items = shop['items']; P = {i['sku']: i for i in items}
check('hg_shop(null): 8 items, no owned, nothing equipped', len(items) == 8 and shop['owned'] == [] and shop['equipped'] == [], shop)
check('every item: sku, kind, title, description, stars, sold and nothing else; all on sale', all(set(i) == {'sku', 'kind', 'title', 'description', 'stars', 'sold'} and i['sold'] is True for i in items), items[0])
check('titles fit a 320 px card (<= 12 characters)', all(len(i['title']) <= 12 for i in items), [i['title'] for i in items])
check('prices 25..150 Stars', all(25 <= i['stars'] <= 150 for i in items) and min(i['stars'] for i in items) == 25 and max(i['stars'] for i in items) == 150, [i['stars'] for i in items])
check('kinds: aura, trail, frame, medal (all four)', {i['kind'] for i in items} == {'aura', 'trail', 'frame', 'medal'})
check('titles fit an invoice (<= 32), descriptions <= 255', all(len(i['title']) <= 32 and len(i['description']) <= 255 for i in items))
check('every description says it is a look only (no power)', all('changes no number' in i['description'] for i in items))
check('the order is the sort column (aura_ember first, medal_enamel last)', items[0]['sku'] == 'aura_ember' and items[-1]['sku'] == 'medal_enamel', [i['sku'] for i in items])
check('an unknown token: {error:auth}', A('hg_shop', token=str(uuid.uuid4())) == {'error': 'auth'})
check('a known token: the same items, owned = []', A('hg_shop', token=TOK['A'])['items'] == items and A('hg_shop', token=TOK['A'])['owned'] == [])

# ---- rights ----
for t in ('hg_shop_items', 'hg_orders', 'hg_owned', 'hg_pay_strays'):
    check(f'{t}: RLS on, anon / authenticated have no rights', q1('select relrowsecurity from pg_class where relname = %s', t)
          and not any(q1('select has_table_privilege(%s, %s, %s)', r, t, p) for r in ('anon', 'authenticated') for p in ('select', 'insert', 'update', 'delete')))
for v in ('hg_v_revenue', 'hg_v_to_refund'):
    check(f'anon / authenticated cannot read {v}; it is security_invoker', not any(q1("select has_table_privilege(%s, %s, 'select')", r, v) for r in ('anon', 'authenticated'))
          and 'security_invoker=true' in (q1("select array_to_string(reloptions, ',') from pg_class where relname = %s", v) or ''))
PUB = {'hg_shop(uuid)', 'hg_shop_equip(uuid,text,boolean)'}
SVC = {'hg_shop_create(uuid,text)', 'hg_pay_precheck(text,bigint,integer,text)', 'hg_pay_confirm(text,bigint,integer,text,text)', 'hg_pay_refund(text)'}
INT = {'hg_shop_who(uuid)', 'hg_shop_oid(text)'}
ex = lambda r, f: q1('select has_function_privilege(%s, %s, %s)', r, f, 'execute')
check('anon / authenticated execute hg_shop and hg_shop_equip', all(ex(r, f) for r in ('anon', 'authenticated') for f in PUB))
check('anon / authenticated cannot execute the money functions nor the internal ones', not any(ex(r, f) for r in ('anon', 'authenticated') for f in SVC | INT))
check('the service role executes the money functions', all(ex('service_role', f) for f in SVC | PUB))
check('anon calling hg_shop_create is refused by Postgres', 'permission denied' in (refused('hg_shop_create', token=TOK['A'], sku='aura_ember') or ''))
check('anon calling hg_pay_confirm is refused by Postgres', 'permission denied' in (refused('hg_pay_confirm', id=str(uuid.uuid4()), tg=PID['A'], stars=50, currency='XTR', charge='x') or ''))
defs = q("select p.proname, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
         "where n.nspname = 'public' and (p.proname like 'hg_shop%%' or p.proname like 'hg_pay_%%')")
check('8 g4 functions, security definer (but hg_shop_oid), search_path public, pg_temp', len(defs) == 8 and all((sd or n == 'hg_shop_oid') and ('pg_temp' in cfg or n == 'hg_shop_oid') for n, sd, cfg in defs), defs)

# ---- an order ----
check('create: an unknown token → auth', S('hg_shop_create', token=str(uuid.uuid4()), sku='aura_ember') == {'error': 'auth'})
check('create: an unknown sku → bad_item', S('hg_shop_create', token=TOK['A'], sku='gold_1000') == {'error': 'bad_item'})
o1 = S('hg_shop_create', token=TOK['A'], sku='aura_ember')
check('create: {id, sku, title, description, stars} with the server\'s price and words', set(o1) == {'id', 'sku', 'title', 'description', 'stars'}
      and o1['stars'] == P['aura_ember']['stars'] and o1['title'] == P['aura_ember']['title'] and o1['description'] == P['aura_ember']['description'], o1)
check('the order is pending, priced by the server', q("select status, stars, sku from hg_orders where id = %s", o1['id']) == [('pending', 50, 'aura_ember')])
pc = lambda o, tg, st=None, cur='XTR': S('hg_pay_precheck', id=o if isinstance(o, str) else o['id'], tg=tg, stars=st if st is not None else (o['stars'] if isinstance(o, dict) else 50), currency=cur)
check('precheck: another payer → no', pc(o1, PID['B']) == {'ok': False, 'why': 'order does not match'})
check('precheck: another amount → no', pc(o1, PID['A'], 1) == {'ok': False, 'why': 'order does not match'})
check('precheck: not Stars → no', pc(o1, PID['A'], None, 'USD') == {'ok': False, 'why': 'order does not match'})
check('precheck: an id that is not a uuid → unknown order (no exception)', pc('garbage; drop table x', PID['A']) == {'ok': False, 'why': 'unknown order'})
check('precheck: an unknown uuid → unknown order', pc(str(uuid.uuid4()), PID['A']) == {'ok': False, 'why': 'unknown order'})
check('precheck: the right payer, amount, Stars → ok', pc(o1, PID['A']) == {'ok': True})
cf = lambda o, tg, charge, st=None, cur='XTR': S('hg_pay_confirm', id=o['id'], tg=tg, stars=st if st is not None else o['stars'], currency=cur, charge=charge)
check('confirm: no charge id → refused, nothing changes', cf(o1, PID['A'], '') == {'ok': False, 'why': 'no charge id'} and q1('select status from hg_orders where id = %s', o1['id']) == 'pending')
r = cf(o1, PID['A'], 'ch_A1')
check('confirm: ok, the item is the player\'s', r == {'ok': True, 'sku': 'aura_ember'} and A('hg_shop', token=TOK['A'])['owned'] == ['aura_ember'], r)
r2 = cf(o1, PID['A'], 'ch_A1')
check('confirm again with the same charge (Telegram retries): dup, nothing changes', r2.get('ok') is True and r2.get('dup') is True
      and q1('select count(*) from hg_owned where tg_id = %s', PID['A']) == 1 and q1("select count(*) from hg_orders where charge_id = 'ch_A1'") == 1, r2)
r = cf(o1, PID['A'], 'ch_A1b')
check('the paid order paid again with another charge (the link opened twice) → an orphan row of its own, nothing more given',
      r == {'ok': False, 'why': 'orphan'} and q("select tg_id, sku, stars, status from hg_orders where charge_id = 'ch_A1b'") == [(PID['A'], 'aura_ember', 50, 'orphan')]
      and 'second payment of ' + o1['id'] in q1("select note from hg_orders where charge_id = 'ch_A1b'")
      and q1("select status from hg_orders where id = %s", o1['id']) == 'paid' and q1('select count(*) from hg_owned where tg_id = %s', PID['A']) == 1, r)
check('that second charge again (Telegram retries) → dup, still one orphan row', cf(o1, PID['A'], 'ch_A1b').get('dup') is True
      and q1("select count(*) from hg_orders where charge_id = 'ch_A1b'") == 1)
check('the owner sees it in hg_v_to_refund, not in hg_v_revenue', q("select src, stars, sku from hg_v_to_refund where charge_id = 'ch_A1b'") == [('order', 50, 'aura_ember')])
check('refunding the second charge closes the orphan row and keeps the look of the first', S('hg_pay_refund', charge='ch_A1b').get('ok') is True
      and q1("select status from hg_orders where charge_id = 'ch_A1b'") == 'refunded' and A('hg_shop', token=TOK['A'])['owned'] == ['aura_ember']
      and q1("select count(*) from hg_v_to_refund where charge_id = 'ch_A1b'") == 0)
uo = str(uuid.uuid4())
RUN = uuid.uuid4().hex[:8]; CH1, CH2, CH3 = 'ch_stray1_' + RUN, 'ch_stray2_' + RUN, 'ch_stray3_' + RUN   # fresh charges each run (the local db keeps old rows)
r = S('hg_pay_confirm', id=uo, tg=PID['A'], stars=50, currency='XTR', charge=CH1)
check('a confirm for an unknown order → recorded in hg_pay_strays, nothing given', r == {'ok': False, 'why': 'unknown order'}
      and q("select order_ref, tg_id, stars, currency, why from hg_pay_strays where charge_id = %s", CH1) == [(uo, PID['A'], 50, 'XTR', 'unknown order')]
      and q1("select count(*) from hg_v_to_refund where charge_id = %s and src = 'stray'", CH1) == 1)
check('the stray again (retry) → dup, one row', S('hg_pay_confirm', id=uo, tg=PID['A'], stars=50, currency='XTR', charge=CH1).get('dup') is True
      and q1("select count(*) from hg_pay_strays where charge_id = %s", CH1) == 1)
check('a garbage order id with a charge → a stray too (no exception)', S('hg_pay_confirm', id='junk', tg=PID['A'], stars=5, currency='XTR', charge=CH2) == {'ok': False, 'why': 'unknown order'}
      and q1("select order_ref from hg_pay_strays where charge_id = %s", CH2) == 'junk')
r = cf(o1, PID['B'], CH3)
check('a closed order paid by another payer → a stray (never an orphan row in the wrong player\'s name)', r == {'ok': False, 'why': 'order does not match'}
      and q1("select why from hg_pay_strays where charge_id = %s", CH3) == "another payer than the order's" and q1("select count(*) from hg_orders where charge_id = %s", CH3) == 0)
check('refunding a stray stamps it (and again: still ok), it leaves hg_v_to_refund', S('hg_pay_refund', charge=CH1) == {'ok': True, 'stray': True}
      and S('hg_pay_refund', charge=CH1) == {'ok': True, 'stray': True} and q1("select refunded_at is not null from hg_pay_strays where charge_id = %s", CH1)
      and q1("select count(*) from hg_v_to_refund where charge_id = %s", CH1) == 0)
check('precheck a paid order → closed', pc(o1, PID['A']) == {'ok': False, 'why': 'order is closed'})
check('create an owned item → owned', S('hg_shop_create', token=TOK['A'], sku='aura_ember') == {'error': 'owned'})
check('B owns nothing (ownership is per player)', A('hg_shop', token=TOK['B'])['owned'] == [])

# a mismatch at confirm: failed, nothing given
ob = S('hg_shop_create', token=TOK['B'], sku='frame_gold')
r = cf(ob, PID['A'], 'ch_B1')
check('confirm by another payer → failed, nothing given', r == {'ok': False, 'why': 'order does not match'} and q1('select status from hg_orders where id = %s', ob['id']) == 'failed'
      and A('hg_shop', token=TOK['B'])['owned'] == [] and A('hg_shop', token=TOK['A'])['owned'] == ['aura_ember'], r)
check('a charge id counts once: another order confirmed with a used charge → closed', cf(S('hg_shop_create', token=TOK['B'], sku='trail_sparks'), PID['B'], 'ch_A1') == {'ok': False, 'why': 'order is closed', 'dup': True})

# two invoices for one look, both paid: the second is an orphan (refund by hand)
c1 = S('hg_shop_create', token=TOK['C'], sku='medal_enamel'); c2 = S('hg_shop_create', token=TOK['C'], sku='medal_enamel')
check('two open orders for the same look may exist (an invoice can be cancelled)', c1['id'] != c2['id'] and pc(c1, PID['C']) == {'ok': True} and pc(c2, PID['C']) == {'ok': True})
check('the first paid → ok', cf(c1, PID['C'], 'ch_C1') == {'ok': True, 'sku': 'medal_enamel'})
check('precheck of the second now says already yours', pc(c2, PID['C']) == {'ok': False, 'why': 'already yours'})
check('if Telegram took the second anyway → orphan, still one owned row', cf(c2, PID['C'], 'ch_C2') == {'ok': False, 'why': 'orphan'}
      and q1('select status from hg_orders where id = %s', c2['id']) == 'orphan' and q1('select count(*) from hg_owned where tg_id = %s', PID['C']) == 1)
check('refunding the orphan closes it and keeps the look of the first order', S('hg_pay_refund', charge='ch_C2').get('ok') is True
      and q1('select status from hg_orders where id = %s', c2['id']) == 'refunded' and A('hg_shop', token=TOK['C'])['owned'] == ['medal_enamel'])

# ---- equip ----
check('equip a look not owned → not_owned', A('hg_shop_equip', token=TOK['A'], sku='aura_frost', wear=True) == {'error': 'not_owned'})
check('equip: an unknown token → auth', A('hg_shop_equip', token=str(uuid.uuid4()), sku='aura_ember', wear=True) == {'error': 'auth'})
check('equip an owned look', A('hg_shop_equip', token=TOK['A'], sku='aura_ember', wear=True) == {'ok': True, 'equipped': ['aura_ember']})
o2 = S('hg_shop_create', token=TOK['A'], sku='aura_frost'); assert cf(o2, PID['A'], 'ch_A2')['ok']
o3 = S('hg_shop_create', token=TOK['A'], sku='trail_stars'); assert cf(o3, PID['A'], 'ch_A3')['ok']
check('one per kind: wearing the frost aura takes the ember aura off', A('hg_shop_equip', token=TOK['A'], sku='aura_frost', wear=True) == {'ok': True, 'equipped': ['aura_frost']})
check('other kinds stay: a trail with the aura', A('hg_shop_equip', token=TOK['A'], sku='trail_stars', wear=True) == {'ok': True, 'equipped': ['aura_frost', 'trail_stars']})
check('hg_shop shows owned and equipped', (lambda s: s['owned'] == ['aura_ember', 'aura_frost', 'trail_stars'] and s['equipped'] == ['aura_frost', 'trail_stars'])(A('hg_shop', token=TOK['A'])))
check('take one off', A('hg_shop_equip', token=TOK['A'], sku='trail_stars', wear=False) == {'ok': True, 'equipped': ['aura_frost']})
check('sku null + wear true → not_owned; sku null + wear false → all off', A('hg_shop_equip', token=TOK['A'], sku=None, wear=True) == {'error': 'not_owned'}
      and A('hg_shop_equip', token=TOK['A'], sku=None, wear=False) == {'ok': True, 'equipped': []})
A('hg_shop_equip', token=TOK['A'], sku='aura_frost', wear=True)

# ---- refund ----
r = S('hg_pay_refund', charge='ch_A2')
s = A('hg_shop', token=TOK['A'])
check('refund: the item leaves the player and is no longer equipped', r.get('ok') is True and s['owned'] == ['aura_ember', 'trail_stars'] and s['equipped'] == []
      and q1('select status from hg_orders where id = %s', o2['id']) == 'refunded', [r, s])
check('refund again: dup, nothing changes', S('hg_pay_refund', charge='ch_A2') == {'ok': True, 'dup': True})
check('refund of an unknown charge (a TD payment): ok false, why unknown, nothing written', S('hg_pay_refund', charge='td_charge_1') == {'ok': False, 'why': 'unknown'}
      and S('hg_pay_refund', charge='') == {'ok': False, 'why': 'unknown'})
check('a confirm for a refunded order\'s charge: dup, not ok', (lambda x: x.get('dup') is True and x.get('ok') is True and x.get('status') == 'refunded')(cf(o2, PID['A'], 'ch_A2')))
check('after a refund the look can be bought again', 'id' in S('hg_shop_create', token=TOK['A'], sku='aura_frost'))

# ---- withdrawn item, limits ----
q("update hg_shop_items set active = false where sku = 'trail_petals'")
d1 = None
check('a withdrawn item is not sold (bad_item) and not listed', S('hg_shop_create', token=TOK['D'], sku='trail_petals') == {'error': 'bad_item'}
      and 'trail_petals' not in [i['sku'] for i in A('hg_shop', token=None)['items']])
q("update hg_shop_items set active = false where sku = 'trail_stars'")   # A owns it
sa = A('hg_shop', token=TOK['A'])
check('a withdrawn look I own still comes in my hg_shop (sold:false), so I can wear it; others do not see it', [i['sold'] for i in sa['items'] if i['sku'] == 'trail_stars'] == [False]
      and 'trail_stars' not in [i['sku'] for i in A('hg_shop', token=TOK['B'])['items']]
      and A('hg_shop_equip', token=TOK['A'], sku='trail_stars', wear=True)['equipped'] == ['trail_stars']
      and A('hg_shop_equip', token=TOK['A'], sku='trail_stars', wear=False)['equipped'] == [], sa['items'])
load('g4')
check('re-running g4 does not sell a withdrawn look again', q1("select active from hg_shop_items where sku = 'trail_stars'") is False)
q("update hg_shop_items set active = true where sku = 'trail_stars'")
q("update hg_shop_items set active = true where sku = 'trail_petals'")
d1 = S('hg_shop_create', token=TOK['D'], sku='trail_petals')
q("update hg_shop_items set active = false where sku = 'trail_petals'")
check('precheck of an order whose item was withdrawn → item gone', pc(d1, PID['D']) == {'ok': False, 'why': 'item gone'})
r = cf(d1, PID['D'], 'ch_D1')
check('withdrawn between the check and the payment: still given (it was paid for)', r == {'ok': True, 'sku': 'trail_petals'} and 'trail_petals' in A('hg_shop', token=TOK['D'])['owned'], r)
q("update hg_shop_items set active = true where sku = 'trail_petals'")
q("update hg_shop_items set stars = 999 where sku = 'aura_jade'")
load('g4')
check('re-running g4 puts the catalogue back as written (same prices, titles)', A('hg_shop', token=None)['items'] == items)
d2 = S('hg_shop_create', token=TOK['D'], sku='aura_jade')
q("update hg_orders set created_at = now() - interval '25 hours' where id = %s", d2['id'])
check('precheck of a pending order older than 24 h → order expired', pc(d2, PID['D']) == {'ok': False, 'why': 'order expired'})
q("update hg_orders set created_at = now() - interval '23 hours' where id = %s", d2['id'])
check('… and 23 h old → ok', pc(d2, PID['D']) == {'ok': True})
q("update hg_orders set status = 'failed' where id = %s", d2['id'])
for i in range(20): S('hg_shop_create', token=TOK['D'], sku='trail_sparks')
check('20 open orders in an hour, the 21st → too_many', S('hg_shop_create', token=TOK['D'], sku='trail_sparks') == {'error': 'too_many'}
      and q1("select count(*) from hg_orders where tg_id = %s and status = 'pending'", PID['D']) == 20)
q("update hg_orders set created_at = now() - interval '2 hours' where tg_id = %s", PID['D'])
check('an hour later it is allowed again', 'id' in S('hg_shop_create', token=TOK['D'], sku='trail_sparks'))

# ---- end to end through the real Edge Function (backend/edge/stars/handler.js), when run_all.sh's fakerest.py + edge_shim.mjs run ----
import urllib.request, urllib.error
FN = 'http://127.0.0.1:8787/functions/v1/stars'
def http(url, body, headers=None):
    rq = urllib.request.Request(url, data=json.dumps(body).encode(), headers=dict({'Content-Type': 'application/json'}, **(headers or {})), method='POST')
    try:
        with urllib.request.urlopen(rq, timeout=20) as r: return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'null')
def tglog():
    with urllib.request.urlopen('http://127.0.0.1:8789/_log', timeout=5) as r: return json.loads(r.read())
try: up = os.environ.get('HG_DB', 'postgres') == 'postgres' and http(FN, {'op': 'nothing'})[0] in (400, 405)
except Exception: up = False
if not up: print('SKIP the end-to-end part: fakerest.py + edge_shim.mjs are not running (run_all.sh starts them)')
else:
    ANON = {'apikey': 'TESTANONKEY_1234567890abcdef'}
    HOOK = q1("select v from app_secrets where k = 'webhook_secret'")
    urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8789/_reset', data=b'{}', method='POST'), timeout=5)
    st, inv = http(FN, {'op': 'hg_invoice', 'token': TOK['B'], 'sku': 'aura_jade'}, ANON)
    oid = (inv or {}).get('id')
    check('e2e: hg_invoice → an order of the server\'s price and a Telegram link with the hg: payload', st == 200 and inv.get('link') == 'https://t.me/$test_hg:' + str(oid)
          and q("select status, stars, sku from hg_orders where id = %s", oid) == [('pending', 75, 'aura_jade')], [st, inv])
    lg = [c for c in tglog() if c['method'] == 'createInvoiceLink']
    check('e2e: createInvoiceLink got the server\'s title, description and 75 Stars', len(lg) == 1 and lg[0]['body']['title'] == 'Jade aura' and lg[0]['body']['prices'][0]['amount'] == 75
          and lg[0]['body']['currency'] == 'XTR' and lg[0]['body']['payload'] == 'hg:' + oid, lg)
    st2, own = http(FN, {'op': 'hg_invoice', 'token': TOK['A'], 'sku': 'aura_ember'}, ANON)
    check('e2e: an owned look → 400 owned', st2 == 400 and own == {'error': 'owned'}, [st2, own])
    check('e2e: an unknown session → 401 auth', http(FN, {'op': 'hg_invoice', 'token': str(uuid.uuid4()), 'sku': 'aura_jade'}, ANON) == (401, {'error': 'auth'}))
    upd = [9100]
    def tg(body, secret=HOOK):
        upd[0] += 1; return http(FN, dict(update_id=upd[0], **body), {'x-telegram-bot-api-secret-token': secret})
    tg({'pre_checkout_query': {'id': 'pq1', 'from': {'id': PID['B']}, 'currency': 'XTR', 'total_amount': 75, 'invoice_payload': 'hg:' + oid}})
    tg({'pre_checkout_query': {'id': 'pq2', 'from': {'id': PID['A']}, 'currency': 'XTR', 'total_amount': 75, 'invoice_payload': 'hg:' + oid}})
    ans = {c['body']['pre_checkout_query_id']: c['body'] for c in tglog() if c['method'] == 'answerPreCheckoutQuery'}
    check('e2e: pre_checkout: yes for the payer, no for another one', ans.get('pq1', {}).get('ok') is True and ans.get('pq2', {}).get('ok') is False, ans)
    paid = {'message': {'message_id': 5, 'chat': {'id': PID['B'], 'type': 'private'}, 'from': {'id': PID['B']}, 'successful_payment': {'currency': 'XTR', 'total_amount': 75, 'invoice_payload': 'hg:' + oid, 'telegram_payment_charge_id': 'e2e_ch_1'}}}
    check('e2e: successful_payment → 200, the look is B\'s', tg(paid)[0] == 200 and A('hg_shop', token=TOK['B'])['owned'] == ['aura_jade'])
    check('e2e: Telegram retries the same update → still one paid order, one owned row', tg(paid)[0] == 200 and q1("select count(*) from hg_orders where charge_id = 'e2e_ch_1'") == 1
          and q1('select count(*) from hg_owned where tg_id = %s', PID['B']) == 1)
    check('e2e: an update without the webhook secret is refused (401)', tg(paid, 'wrong')[0] == 401)
    refund = {'message': {'message_id': 6, 'chat': {'id': PID['B'], 'type': 'private'}, 'from': {'id': PID['B']}, 'refunded_payment': {'currency': 'XTR', 'total_amount': 75, 'invoice_payload': 'hg:' + oid, 'telegram_payment_charge_id': 'e2e_ch_1'}}}
    check('e2e: refunded_payment → the look is gone, the order refunded', tg(refund)[0] == 200 and A('hg_shop', token=TOK['B'])['owned'] == []
          and q1('select status from hg_orders where id = %s', oid) == 'refunded')
    flat2 = json.dumps([inv, own])
    check('e2e: no Telegram id and no bot token in the app\'s answers', not any(str(p) in flat2 for p in ALL) and 'TESTTOKEN' not in flat2)

# ---- the whole history again, and no Telegram id anywhere ----
load('g1', 'g2', 'g3', 'g4')
check('g1 + g2 + g3 + g4 re-run: the shop and the ownership stay', A('hg_shop', token=TOK['A'])['owned'] == ['aura_ember', 'trail_stars'] and A('hg_shop', token=TOK['C'])['owned'] == ['medal_enamel'])
flat = json.dumps(seen)
check('no Telegram id in any answer', not any(str(p) in flat for p in ALL))
q('delete from hg_owned where tg_id in %s', ALL); q('delete from hg_orders where tg_id in %s', ALL)
q('delete from sessions where tg_id in %s', ALL); q('delete from players where tg_id in %s', ALL)
print('FAILED: ' + ' | '.join(fails) if fails else 'all g4 checks OK'); raise SystemExit(1 if fails else 0)
