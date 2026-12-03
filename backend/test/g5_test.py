# g5 (FLEECE v9, "Golden Hero + streak gift"): the Golden Hero of the previous full UTC week (the best single-round score,
# coalesce(score, banked); a tie → the earlier round), hg_golden's answer (hero, mine, my best this week, this week's leader),
# the lazily filled cache hg_golden_weeks, the crown 'crown_golden' (never sold) reported owned + equipped by hg_shop for the
# holder only, hg_shop_equip with it; the streak (consecutive UTC days ending today or yesterday) of hg_streak, the gift of
# hg_streak_claim ('trail_laurel' once, an hg_orders row of status 'gift'), and g4's readers staying right: no revenue, nothing to
# refund, no invoice for a gift look, a refund of the gift impossible, precheck / confirm of a gift order refused; rights (RLS,
# no table rights, grants, security definer, search_path with pg_temp); no Telegram id in any answer; re-running g5 (and g1..g5).
# Review fixes: a round at the theoretical maximum (banked >= minted) never holds the crown; deleting the holder's round (a voided
# forgery) names the runner-up on the next call (round_id cascades); the cache is filled only from one minute after Monday 00:00 UTC;
# hg_shop / hg_shop_equip call hg_gold_holder (a re-run of g4 alone would drop the crown); the leader index exists.
# Loads g1..g5 itself on a database prepared like run_all.sh (players + sessions of holdor_supabase.sql).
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
SQL = {f: open(os.path.join(here, '..', f'holdor_{f}.sql'), encoding='utf-8').read() for f in ('g1', 'g2', 'g3', 'g4', 'g5')}
def load(*names):
    for n in names:
        with db.cursor() as c: c.execute(SQL[n])
load('g1', 'g2', 'g3', 'g4')
rev0 = q('select * from hg_v_revenue'); ref0 = q('select * from hg_v_to_refund')
load('g5'); load('g5')   # safe to re-run

BASE = 995700000
NAMES = {'A': 'GoldAnn', 'B': 'GoldBo', 'C': 'GoldCy', 'D': 'GoldDi', 'E': 'GoldEd'}
CTRY = {'A': 'GE', 'B': 'DE', 'C': 'JP', 'D': 'BR', 'E': 'US'}
PID = {k: BASE + i + 1 for i, k in enumerate(NAMES)}
ALL = tuple(PID.values())
def wipe():
    q('delete from hg_owned where tg_id in %s', ALL); q('delete from hg_orders where tg_id in %s', ALL)
    q('delete from hg_golden_weeks where tg_id in %s', ALL)
    q('delete from hg_rounds where tg_id in %s', ALL); q('delete from hg_profiles where tg_id in %s', ALL)
    q('delete from sessions where tg_id in %s', ALL); q('delete from players where tg_id in %s', ALL)
wipe()
for k, pid in PID.items():
    q('insert into players (tg_id, name) values (%s, %s)', pid, f'tg{pid}')
    q('insert into hg_profiles (tg_id, name, country) values (%s, %s, %s)', pid, NAMES[k], CTRY[k])
TOK = {k: q1('insert into sessions (tg_id) values (%s) returning token::text', PID[k]) for k in PID}
MON = q1("select date_trunc('week', now() at time zone 'utc') at time zone 'utc'")   # this week's Monday 00:00 UTC
PREV = q1("select to_char((date_trunc('week', now() at time zone 'utc') - interval '7 days'), 'YYYY-MM-DD')")
q("delete from hg_golden_weeks where week = %s::date", PREV)   # this test decides last week (its scores beat any other test's rows)
def rnd(k, at_sql, banked, score=None, god='thor', minted=200000):   # inserted directly: big numbers make this test's rounds the best
    return q1("insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, at, country, score) "
              f"values (%s, %s, %s, 1, 8, 0, 0, %s, {at_sql}, %s, %s) returning id", PID[k], god, banked, minted, CTRY[k], score)
seen = []
def A(fn, **kw):
    r = call('anon', fn, **kw); seen.append(r); return r

# ---- rights ----
check('hg_golden_weeks: RLS on, anon / authenticated have no rights', q1("select relrowsecurity from pg_class where relname = 'hg_golden_weeks'")
      and not any(q1('select has_table_privilege(%s, %s, %s)', r, 'hg_golden_weeks', p) for r in ('anon', 'authenticated') for p in ('select', 'insert', 'update', 'delete')))
PUB = {'hg_golden(uuid)', 'hg_streak(uuid)', 'hg_streak_claim(uuid)', 'hg_shop(uuid)', 'hg_shop_equip(uuid,text,boolean)'}
INT = {'hg_gold_monday()', 'hg_gold_flag(text)', 'hg_gold_best(timestamptz,timestamptz)', 'hg_gold_week(timestamptz)', 'hg_gold_holder()', 'hg_gold_streak(bigint)'}
ex = lambda r, f: q1('select has_function_privilege(%s, %s, %s)', r, f, 'execute')
check('anon / authenticated execute hg_golden, hg_streak, hg_streak_claim, hg_shop, hg_shop_equip', all(ex(r, f) for r in ('anon', 'authenticated') for f in PUB))
check('anon / authenticated cannot execute the helpers', not any(ex(r, f) for r in ('anon', 'authenticated') for f in INT))
check('the money functions of g4 stay service-role only', not any(ex(r, f) for r in ('anon', 'authenticated') for f in ('hg_shop_create(uuid,text)', 'hg_pay_confirm(text,bigint,integer,text,text)')))
defs = q("select p.proname, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
         "where n.nspname = 'public' and p.proname in ('hg_golden', 'hg_streak', 'hg_streak_claim', 'hg_gold_holder', 'hg_gold_streak', 'hg_gold_best', 'hg_gold_week', 'hg_shop', 'hg_shop_equip')")
check('the g5 functions: security definer, search_path public, pg_temp', len(defs) == 9 and all(sd and 'pg_temp' in cfg and 'public' in cfg for n, sd, cfg in defs), defs)
body = lambda f: q1("select prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = %s", f) or ''
check('hg_shop and hg_shop_equip are g5\'s (they call hg_gold_holder): a re-run of g4 alone would drop the crown, re-run g5 after it',
      'hg_gold_holder' in body('hg_shop') and 'hg_gold_holder' in body('hg_shop_equip'))
check('the leader index hg_rounds_gold_idx exists', q1("select count(*) from pg_indexes where indexname = 'hg_rounds_gold_idx'") == 1)
check('hg_rounds: the golden triggers (update / delete, truncate) beside g3\'s, no foreign key that would block truncate',
      {r[0] for r in q("select tgname from pg_trigger where tgrelid = 'hg_rounds'::regclass and not tgisinternal")} == {'hg_rounds_alltime', 'hg_rounds_alltime_truncate', 'hg_rounds_golden', 'hg_rounds_golden_truncate'}
      and q1("select count(*) from pg_constraint where conrelid = 'hg_golden_weeks'::regclass and contype = 'f' and confrelid = 'hg_rounds'::regclass") == 0)
check('anon calling a helper is refused by Postgres', 'permission denied' in (refused('hg_gold_holder') or ''))
check('one function per name (re-running g5 adds no overload)', q1("select max(c) from (select count(*) c from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
      "where n.nspname = 'public' and p.proname like 'hg_%%' group by p.proname) z") == 1)

# ---- the catalogue: two gift looks, never sold ----
it = {r[0]: r[1:] for r in q("select sku, kind, active, stars from hg_shop_items where sku in ('crown_golden', 'trail_laurel')")}
check('crown_golden (crown) and trail_laurel (trail): active = false', it == {'crown_golden': ('crown', False, 1), 'trail_laurel': ('trail', False, 1)}, it)
check('the public shop still lists the 8 looks on sale only', [i['sku'] for i in A('hg_shop', token=None)['items']] == [r[0] for r in q('select sku from hg_shop_items where active order by sort, sku')]
      and not any(i['sku'] in ('crown_golden', 'trail_laurel') for i in A('hg_shop', token=None)['items']))
check('no invoice can be made for a gift look (bad_item)', call('service_role', 'hg_shop_create', token=TOK['A'], sku='crown_golden') == {'error': 'bad_item'}
      and call('service_role', 'hg_shop_create', token=TOK['A'], sku='trail_laurel') == {'error': 'bad_item'})

# ---- the Golden Hero ----
# last week: A 300 (score) on Tuesday, B 300 later (tie → A, the earlier round), C 290; an old-client round without a score counts its banked
rA = rnd('A', "%s::timestamptz - interval '6 days' + interval '3 hours'" % repr(str(MON)), 120, 90000, 'hermes')
rnd('B', "%s::timestamptz - interval '2 days'" % repr(str(MON)), 150, 90000)
rnd('C', "%s::timestamptz - interval '1 day'" % repr(str(MON)), 89999, None)
rnd('D', "%s::timestamptz - interval '8 days'" % repr(str(MON)), 100, 99999)   # the week before: not counted
rnd('E', "%s::timestamptz - interval '1 second'" % repr(str(MON)), 100, 89998)
# this week: E 95000, D 50000 then D 60000
rnd('E', "%s::timestamptz + interval '1 minute'" % repr(str(MON)), 300, 95000)
rnd('D', "least(now(), %s::timestamptz + interval '2 minutes')" % repr(str(MON)), 200, 50000)
rnd('D', "least(now(), %s::timestamptz + interval '3 minutes')" % repr(str(MON)), 200, 60000)
g = A('hg_golden', token=TOK['A'])
check('hg_golden: the keys', set(g) == {'week', 'until', 'hero', 'mine', 'me_best_this_week', 'leader_this_week'}, g)
check('the week is last week\'s Monday', g['week'] == PREV, g)
check('the hero: the best single round of last week, a tie to the earlier round (A over B)', g['hero'] == {'name': 'GoldAnn', 'flag': '🇬🇪', 'country': 'GE', 'god': 'hermes', 'score': 90000}, g)
check('mine = true for A; A has no round this week (me_best null)', g['mine'] is True and g['me_best_this_week'] is None, g)
check('this week\'s leader: E with 95000, with a flag, no tg id', g['leader_this_week'] == {'name': 'GoldEd', 'flag': '🇺🇸', 'score': 95000}, g)
gB = A('hg_golden', token=TOK['B']); gD = A('hg_golden', token=TOK['D'])
check('for B: mine false, same hero', gB['mine'] is False and gB['hero'] == g['hero'])
check('for D: my best this week = 60000 (the higher of two rounds)', gD['me_best_this_week'] == 60000 and gD['mine'] is False, gD)
g0 = A('hg_golden', token=None)
check('a null token: mine false, me_best null, the same hero and leader', g0['mine'] is False and g0['me_best_this_week'] is None and g0['hero'] == g['hero'] and g0['leader_this_week'] == g['leader_this_week'])
check('an unknown token → auth', A('hg_golden', token=str(uuid.uuid4())) == {'error': 'auth'})
check('the cache holds one row for last week, with A\'s round', q("select tg_id, round_id, score from hg_golden_weeks where week = %s::date", PREV) == [(PID['A'], rA, 90000)])
rnd('B', "%s::timestamptz - interval '3 days'" % repr(str(MON)), 150, 99000)   # a late row in a closed week (cannot happen through hg_round_submit)
check('a closed week is cached: the hero stays A', A('hg_golden', token=None)['hero']['name'] == 'GoldAnn')
q("delete from hg_golden_weeks where week = %s::date", PREV)
check('with the cache cleared it is computed again from the rounds (B 99000 now)', A('hg_golden', token=None)['hero']['name'] == 'GoldBo')
q("delete from hg_rounds where tg_id = %s and score = 99000", PID['B']); q("delete from hg_golden_weeks where week = %s::date", PREV)
check('… and back to A', A('hg_golden', token=None)['hero']['name'] == 'GoldAnn')
# the guard: a forged round at the theoretical maximum (one request: banked = minted, score = minted x 3) never holds the crown
q("delete from hg_golden_weeks where week = %s::date", PREV)
rX = rnd('E', "%s::timestamptz - interval '4 days'" % repr(str(MON)), 812, 2436, minted=812)
check('a round at the theoretical maximum (banked = minted, score x3) does not win the crown (A stays)', A('hg_golden', token=None)['hero']['name'] == 'GoldAnn')
q("delete from hg_rounds where id = %s", rX)
# voiding a forgery: deleting the holder's round removes the cached week (cascade); the next call names the runner-up
rF = rnd('E', "%s::timestamptz - interval '4 days'" % repr(str(MON)), 40000, 120000)
q("delete from hg_golden_weeks where week = %s::date", PREV)
check('a forged-looking round under the guard holds the crown while it stands (E)', A('hg_golden', token=None)['hero']['name'] == 'GoldEd')
q("delete from hg_rounds where id = %s", rF)
check('the owner deletes it: the cached week goes with it (trigger)', q1("select count(*) from hg_golden_weeks where week = %s::date", PREV) == 0)
check('… and the next call names the runner-up (A, 90000)', A('hg_golden', token=None)['hero'] == g['hero'])
q("delete from hg_golden_weeks where week = %s::date", PREV); A('hg_golden', token=None)
q("update hg_rounds set score = 95000 where tg_id = %s and score = 89998", PID['E'])   # an edit by the owner: the week is computed again
check('an owner edit of a round in a closed week: the week is computed again (E 95000)', A('hg_golden', token=None)['hero']['name'] == 'GoldEd')
q("update hg_rounds set score = 89998 where tg_id = %s and score = 95000 and at < %s::timestamptz", PID['E'], str(MON))
check('… edited back: A again', A('hg_golden', token=None)['hero'] == g['hero'])
with db.cursor() as k:   # a plain truncate still works (g3's moderation path) and empties the cache; rolled back
    db.autocommit = False
    try:
        k.execute('truncate hg_rounds'); tr = (k.execute('select count(*) from hg_golden_weeks') or k.fetchone()[0])
    finally: db.rollback(); db.autocommit = True
check('a plain truncate of hg_rounds still works and empties the cache (rolled back)', tr == 0, tr)
# the grace minute: just after Monday 00:00 the week is computed, not cached; from a minute on it is cached
q("delete from hg_golden_weeks where week = %s::date", PREV)
w30 = q("select tg_id, round_id, score from hg_gold_week(%s::timestamptz + interval '30 seconds')", str(MON))
check('30 s after Monday 00:00: the week is computed (A) but not cached yet', w30 == [(PID['A'], rA, 90000)] and q1("select count(*) from hg_golden_weeks where week = %s::date", PREV) == 0, w30)
w2 = q("select tg_id, round_id, score from hg_gold_week(%s::timestamptz + interval '2 minutes')", str(MON))
check('2 min after: the same answer, now cached', w2 == w30 and q("select tg_id, round_id, score from hg_golden_weeks where week = %s::date", PREV) == w30, w2)
check('until = next Monday (the crown lasts the week)', q1("select (%s)::timestamptz = %s::timestamptz + interval '7 days'", g['until'], MON))

# ---- the crown in the shop ----
sA = A('hg_shop', token=TOK['A']); sB = A('hg_shop', token=TOK['B'])
check('hg_shop for the holder: crown_golden in items (sold false), owned and equipped', [i['sold'] for i in sA['items'] if i['sku'] == 'crown_golden'] == [False]
      and 'crown_golden' in sA['owned'] and 'crown_golden' in sA['equipped'], sA)
check('hg_shop for another player: no crown', 'crown_golden' not in json.dumps(sB), sB)
check('the crown never reaches hg_owned or hg_orders', q1("select count(*) from hg_owned where sku = 'crown_golden'") == 0 and q1("select count(*) from hg_orders where sku = 'crown_golden'") == 0)
check('equip the crown: the holder ok (always worn), another player not_owned', A('hg_shop_equip', token=TOK['A'], sku='crown_golden', wear=False) == {'ok': True, 'equipped': ['crown_golden']}
      and A('hg_shop_equip', token=TOK['B'], sku='crown_golden', wear=True) == {'error': 'not_owned'})
check('all off for the holder: the crown stays (it is the week\'s)', A('hg_shop_equip', token=TOK['A'], sku=None, wear=False) == {'ok': True, 'equipped': ['crown_golden']})
check('the shop for a non-holder is g4\'s answer exactly (B owns nothing)', sB['owned'] == [] and sB['equipped'] == [] and sB['items'] == A('hg_shop', token=None)['items'])
q("update hg_golden_weeks set tg_id = %s where week = %s::date", PID['B'], PREV)   # as if the week had passed and B were next week's holder
check('the crown follows the holder of the week (B now, A no more)', 'crown_golden' in A('hg_shop', token=TOK['B'])['equipped'] and 'crown_golden' not in A('hg_shop', token=TOK['A'])['owned']
      and A('hg_golden', token=TOK['B'])['mine'] is True and A('hg_golden', token=TOK['A'])['mine'] is False)
q("update hg_golden_weeks set tg_id = %s where week = %s::date", PID['A'], PREV)
q("update hg_golden_weeks set tg_id = null, round_id = null, score = null where week = %s::date", PREV)
gn = A('hg_golden', token=TOK['A'])
check('a week without a round: hero null, mine false, no crown', gn['hero'] is None and gn['mine'] is False and 'crown_golden' not in A('hg_shop', token=TOK['A'])['owned'], gn)
q("delete from hg_golden_weeks where week = %s::date", PREV); A('hg_golden', token=None)

# ---- the streak ----
def days_ago(k, n, hour=12):   # a round n UTC days ago (today: one minute ago, or at 00:00:30 when the day is younger)
    if n == 0: return rnd(k, "greatest(now() - interval '1 minute', date_trunc('day', now() at time zone 'utc') at time zone 'utc' + interval '30 seconds')", 10, 10)
    return rnd(k, f"(date_trunc('day', now() at time zone 'utc') at time zone 'utc') - interval '{n} days' + interval '{hour} hours'", 10, 10)
q('delete from hg_rounds where tg_id in %s', ALL); q("delete from hg_golden_weeks where week = %s::date", PREV)
check('no rounds: days 0, can_claim false', A('hg_streak', token=TOK['C']) == {'days': 0, 'claimed': False, 'can_claim': False})
check('hg_streak: a null / unknown token → auth', A('hg_streak', token=None) == {'error': 'auth'} and A('hg_streak', token=str(uuid.uuid4())) == {'error': 'auth'})
for n in range(0, 6): days_ago('C', n)
days_ago('C', 0); days_ago('C', 3, 1); days_ago('C', 3, 23)   # several rounds a day count once
check('6 days ending today: days 6, not yet', A('hg_streak', token=TOK['C']) == {'days': 6, 'claimed': False, 'can_claim': False})
check('claim at 6 days → not_yet, nothing written', A('hg_streak_claim', token=TOK['C']) == {'error': 'not_yet', 'days': 6} and q1('select count(*) from hg_orders where tg_id = %s', PID['C']) == 0)
days_ago('C', 6)
check('7 days ending today: can_claim', A('hg_streak', token=TOK['C']) == {'days': 7, 'claimed': False, 'can_claim': True})
for n in range(1, 8): days_ago('D', n)
check('7 days ending yesterday (today not played yet): still 7', A('hg_streak', token=TOK['D'])['days'] == 7)
for n in (2, 3, 4, 5, 6, 7, 8): days_ago('E', n)
check('the last round the day before yesterday: the streak is broken (0)', A('hg_streak', token=TOK['E'])['days'] == 0)
days_ago('E', 0)
check('a gap: today counts 1 (the old run does not join)', A('hg_streak', token=TOK['E'])['days'] == 1)
for n in (0, 1, 2, 4, 5, 6, 7): days_ago('B', n)
check('a missing day in the middle: 3', A('hg_streak', token=TOK['B'])['days'] == 3)
r = A('hg_streak_claim', token=TOK['C'])
check('claim at 7 days → ok, trail_laurel', r == {'ok': True, 'sku': 'trail_laurel', 'days': 7}, r)
check('hg_streak after: claimed, can_claim false', A('hg_streak', token=TOK['C']) == {'days': 7, 'claimed': True, 'can_claim': False})
check('claim again → claimed, still one order and one owned row', A('hg_streak_claim', token=TOK['C']) == {'error': 'claimed'}
      and q1("select count(*) from hg_orders where tg_id = %s", PID['C']) == 1 and q1("select count(*) from hg_owned where tg_id = %s", PID['C']) == 1)
o = q("select status, stars, sku, charge_id, paid_at is not null, note from hg_orders where tg_id = %s", PID['C'])
check('the gift order: status gift, the nominal 1 Star, no charge id', o == [('gift', 1, 'trail_laurel', None, True, 'streak 7 days')], o)
sC = A('hg_shop', token=TOK['C'])
check('hg_shop: the laurel trail owned, listed with sold false, not worn by itself', 'trail_laurel' in sC['owned'] and 'trail_laurel' not in sC['equipped']
      and [i['sold'] for i in sC['items'] if i['sku'] == 'trail_laurel'] == [False], sC)
check('equip it like any trail', A('hg_shop_equip', token=TOK['C'], sku='trail_laurel', wear=True) == {'ok': True, 'equipped': ['trail_laurel']})
oid = q1("select id::text from hg_orders where tg_id = %s", PID['C'])
S = lambda fn, **kw: call('service_role', fn, **kw)
check('g4: a gift never counts as revenue and is never to refund', q('select * from hg_v_revenue') == rev0 and q('select * from hg_v_to_refund') == ref0)
check('g4: precheck of a gift order → closed', S('hg_pay_precheck', id=oid, tg=PID['C'], stars=1, currency='XTR') == {'ok': False, 'why': 'order is closed'})
RUN = uuid.uuid4().hex[:8]
r = S('hg_pay_confirm', id=oid, tg=PID['C'], stars=1, currency='XTR', charge='g5_' + RUN)
check('g4: a charge on a gift order (a forged payload) is recorded for a refund, nothing given, the gift stays',
      r == {'ok': False, 'why': 'orphan'} and q1("select status from hg_orders where id = %s", oid) == 'gift' and q1("select count(*) from hg_owned where tg_id = %s", PID['C']) == 1, r)
S('hg_pay_refund', charge='g5_' + RUN); q("delete from hg_orders where charge_id = %s", 'g5_' + RUN)
check('g4: a refund cannot reach the gift (no charge id)', S('hg_pay_refund', charge='') == {'ok': False, 'why': 'unknown'} and 'trail_laurel' in A('hg_shop', token=TOK['C'])['owned'])
check('hg_streak_claim: an unknown token → auth', A('hg_streak_claim', token=str(uuid.uuid4())) == {'error': 'auth'})
q('delete from hg_rounds where tg_id = %s', PID['C'])
check('the gift stays after the streak breaks; claimed stays true', A('hg_streak', token=TOK['C']) == {'days': 0, 'claimed': True, 'can_claim': False} and 'trail_laurel' in A('hg_shop', token=TOK['C'])['owned'])

# ---- re-running everything ----
load('g1', 'g2', 'g3', 'g4', 'g5')
check('g1..g5 re-run: the gift, the gift looks inactive, the constraints', 'trail_laurel' in A('hg_shop', token=TOK['C'])['owned']
      and q1("select count(*) from hg_shop_items where sku in ('crown_golden', 'trail_laurel') and not active") == 2
      and q1("select count(*) from hg_orders where tg_id = %s and status = 'gift'", PID['C']) == 1)
flat = json.dumps(seen, ensure_ascii=False)
check('no Telegram id in any answer', not any(str(p) in flat for p in ALL))
wipe(); q("delete from hg_golden_weeks where week = %s::date", PREV)
print('FAILED: ' + ' | '.join(fails) if fails else 'all g5 checks OK'); raise SystemExit(1 if fails else 0)
