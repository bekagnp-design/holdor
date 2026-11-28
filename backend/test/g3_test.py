# g3 (FLEECED, the greed multiplier): hg_rounds.score (null = banked), hg_alltime's score totals under insert / update / delete /
# truncate, hg_round_submit with and without r.score (the bounds banked <= score <= 3 x banked, score <= 3 x minted,
# score x rank <= 3 x minted; banked x rank <= minted relaxed only when a score is sent; JSON null / missing = the g1 rules; a
# non-integer score refused), the hero whitelist (gods + legends), the boards / champion / ladder by coalesce(score, banked) with
# old and new rows mixed, g2 compatibility (old rows only: every answer equal to g2's; hg_board's JSON shape unchanged), rights
# (grants, security definer, search_path with pg_temp, RLS), no Telegram id, re-running g3 (and g1 + g2 + g3).
# Loads g1, g2, g3 itself on a database prepared like run_all.sh (players + sessions of holdor_supabase.sql). Local database only
# (HG_DB picks another local database); never a Supabase project.
import os, json, uuid, datetime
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
SQL1, SQL2, SQL3 = (open(os.path.join(here, '..', f), encoding='utf-8').read() for f in ('holdor_g1.sql', 'holdor_g2.sql', 'holdor_g3.sql'))
def load(*sqls):
    for s in sqls:
        with db.cursor() as c: c.execute(s)
load(SQL1, SQL2)   # g2 first: the answers on old rows are taken under g2, then compared under g3
dd = datetime.timedelta
UTC = datetime.timezone.utc

BASE = 995500000
NAMES = dict(A=('Ann', 'GE'), B=('Bek', 'GE'), C=('Cat', 'US'), D=('Dan', 'US'), E=('Eve', 'FR'), F=('Fox', 'FR'), N=(None, None))
PID = {k: BASE + i + 1 for i, k in enumerate(NAMES)}
ALL = list(PID.values())
for t in ('hg_cards', 'hg_ladder_duels', 'hg_ladder_state', 'hg_ladder', 'hg_chat_reports', 'hg_chat_blocks', 'hg_chat', 'hg_rounds', 'hg_profiles'):
    q(f'delete from {t}')
q('delete from sessions where tg_id in %s', tuple(ALL)); q('delete from players where tg_id in %s', tuple(ALL))
for pid in ALL: q('insert into players (tg_id, name) values (%s, %s)', pid, f'tg{pid}')
TOK = {k: q1('insert into sessions (tg_id) values (%s) returning token::text', PID[k]) for k in NAMES}
seen = []
def P(fn, **kw):
    r = call('anon', fn, **kw); seen.append(r); return r
for k, (nm, cc) in NAMES.items():
    if nm: assert P('hg_profile_set', token=TOK[k], name=nm, country=cc).get('ok'), k
now = q1('select now()')
mon = q1("select (date_trunc('week', now() at time zone 'utc'))::date")
MON = datetime.datetime(mon.year, mon.month, mon.day, tzinfo=UTC)
def ins(k, banked, at, score=None, rank=1):   # a stored round (as an old client or moderation would leave it)
    if score is None:   # also before g3, when the column does not exist yet
        return q1("insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, at, country) "
                  "values (%s, 'thor', %s, %s, 8, 0, 0, 812, %s, %s) returning id", PID[k], banked, rank, at, NAMES[k][1])
    return q1("insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, at, country, score) "
              "values (%s, 'thor', %s, %s, 8, 0, 0, 812, %s, %s, %s) returning id", PID[k], banked, rank, at, NAMES[k][1], score)
# old rows: this week A 400, B 100, C 300; last week C 500, A 200; three weeks ago E 700
recent = max(MON + dd(minutes=1), now - dd(minutes=30))
ins('A', 400, recent); ins('B', 100, recent); ins('C', 300, recent)
ins('C', 500, MON - dd(days=3)); ins('A', 200, MON - dd(days=2)); ins('E', 700, MON - dd(days=20))
SC = ('week', 'last', 'all', 'junk')
def snap():
    return ([P('hg_board', token=TOK[k], scope=s) for k in ('A', 'N') for s in SC] + [P('hg_board', token=None, scope='week')]
            + [P('hg_ladder', token=TOK['A']), P('hg_profile_get', token=TOK['C']), P('hg_profile_get', token=TOK['A'])])
g2 = snap()
load(SQL3)
check('old rows only: every hg_board / hg_ladder / hg_profile_get answer under g3 equals g2\'s', snap() == g2,
      [i for i, (a, b) in enumerate(zip(snap(), g2)) if a != b])
def keys(b):
    return (set(b), [set(x) for x in b['players']], set(b['me'] or {}) or None, [set(x) for x in b['countries']], set(b['totals']))
SHAPE = {'scope', 'since', 'until', 'players', 'me', 'countries', 'totals'}
check('hg_board shape as g2: the same top keys, player rows {name, country, total, best, rounds, mine, crown}',
      set(g2[0]) == SHAPE and set(g2[0]['players'][0]) == {'name', 'country', 'total', 'best', 'rounds', 'mine', 'crown'}, g2[0])
check('the profile_get answer keeps g2\'s crown (Cat won last week)', g2[-2].get('crown') is True and 'crown' not in g2[-1])
check('the score column exists, null on every old row', q1("select count(*) from hg_rounds where score is not null") == 0
      and q1("select data_type from information_schema.columns where table_name = 'hg_rounds' and column_name = 'score'") == 'integer')
def alltime_ok():
    want = q("select tg_id, coalesce(country, ''), sum(banked), max(banked), count(*), sum(coalesce(score, banked)), max(coalesce(score, banked)) "
             "from hg_rounds group by 1, 2 order by 1, 2")
    got = q('select tg_id, country, total, best, rounds, score_total, score_best from hg_alltime order by 1, 2')
    return got == want, (got, want)
check('hg_alltime rebuilt with the score totals (old rows: score = banked)', *alltime_ok())

# ================================================================ hg_round_submit
R0 = {'god': 'thor', 'rank': 1, 'heroes': 8, 'robs': 0, 'lost': 0, 'minted': 812, 'day': None}
def sub(k, **kw):
    r = P('hg_round_submit', token=TOK[k], r=json.dumps(dict(R0, **kw)))
    if r.get('ok'):   # make room for the next round (the 140 s rule)
        q("update hg_rounds set at = at - interval '141 seconds' where id = (select max(id) from hg_rounds where tg_id = %s)", PID[k])
    return r
def last(k): return q('select banked, score, rank, god from hg_rounds where tg_id = %s order by id desc limit 1', PID[k])[0]
BAD = {'error': 'bad_round'}
q('delete from hg_rounds where tg_id = %s', PID['F'])
r = sub('F', banked=100)
check('old-style submit (no score): ok, score stored null, the week answer by score = banked', r == {'ok': True, 'week': {'total': 100, 'best': 100, 'rounds': 1, 'rank': r['week']['rank']}}
      and last('F') == (100, None, 1, 'thor'), r)
check('old-style: banked x rank > minted still refused (500 x 2 > 812)', sub('F', banked=500, rank=2) == BAD)
check('old-style: banked x rank = minted accepted (406 x 2)', sub('F', banked=406, rank=2).get('ok') is True and last('F')[1] is None)
check('score: JSON null reads as absent (g1 rules: 500 x 2 refused, 300 ok, stored null)', sub('F', banked=500, rank=2, score=None) == BAD
      and sub('F', banked=300, score=None).get('ok') is True and last('F') == (300, None, 1, 'thor'))
r = sub('F', banked=100, score=250)
check('score 250 for banked 100 (x2.5): ok, stored', r.get('ok') is True and last('F') == (100, 250, 1, 'thor'), r)
check('score = banked (x1): ok', sub('F', banked=120, score=120).get('ok') is True and last('F')[:2] == (120, 120))
check('score = 3 x banked: ok', sub('F', banked=100, score=300).get('ok') is True and last('F')[:2] == (100, 300))
check('banked 0, score 0: ok', sub('F', banked=0, score=0).get('ok') is True and last('F')[:2] == (0, 0))
n0 = q1('select count(*) from hg_rounds')
bad = {name: kw for name, kw in {
    'score < banked': dict(banked=100, score=99),
    'score > 3 x banked': dict(banked=100, score=301),
    'banked 0, score 1': dict(banked=0, score=1),
    'negative score': dict(banked=0, score=-1),
    'score > 3 x minted (812 / 2437)': dict(banked=812, score=2437),
    'score x rank > 3 x minted (900 x 3 > 2436)': dict(banked=300, score=900, rank=3),
    'score x rank > 3 x minted (1300 x 2 > 2436)': dict(banked=500, score=1300, rank=2),
    'score x rank > 3 x minted at minted 100 (200 x 2 > 300)': dict(banked=100, score=200, rank=2, minted=100),
    'banked > minted still refused with a score': dict(banked=813, score=900),
    'minted over the cap with a score': dict(banked=100, score=100, minted=813),
    'heroes 7 with a score': dict(banked=100, score=100, heroes=7),
    'score a fraction': dict(banked=100, score=150.5),
    'score a string': dict(banked=100, score='150'),
    'score true': dict(banked=100, score=True),
    'score an object': dict(banked=100, score={'v': 150}),
    'score beyond 1e9': dict(banked=100, score=10 ** 10),
}.items() if sub('F', **kw) != BAD}
check('score bounds refused (and bad score types): bad_round', not bad, bad)
check('… nothing stored by the refusals', q1('select count(*) from hg_rounds') == n0)
check('relaxed rank check with a score: banked 500 rank 2 (500 x 2 > 812) ok with score 1000 (1000 x 2 <= 2436)',
      sub('F', banked=500, rank=2, score=1000).get('ok') is True and last('F') == (500, 1000, 2, 'thor'))
check('relaxed: rank 8, banked 100, score 300 (300 x 8 = 2400 <= 2436) ok; score 305 (2440) refused',
      sub('F', banked=100, rank=8, score=300).get('ok') is True and sub('F', banked=102, rank=8, score=305) == BAD)
check('score x rank = 3 x minted exactly: ok (minted 100, banked 50, score 150, rank 2)', sub('F', banked=50, score=150, rank=2, minted=100).get('ok') is True)
fri = q1("select 5 in (extract(isodow from now() at time zone 'utc'), extract(isodow from (now() - interval '15 minutes') at time zone 'utc'))")
r = sub('F', banked=100, score=100, minted=1218, day='freya')
check(f'Freya\'s cap with a score: minted 1218 {"accepted (a Friday UTC)" if fri else "refused (not a Friday UTC)"}', (r.get('ok') is True) if fri else r == BAD, r)
check('the pace rule holds with a score: a second round at once is too_fast',
      (lambda: (P('hg_round_submit', token=TOK['F'], r=json.dumps(dict(R0, banked=10, score=10))).get('ok'),
                P('hg_round_submit', token=TOK['F'], r=json.dumps(dict(R0, banked=10, score=10)))))() == (True, {'error': 'too_fast'}))
q("update hg_rounds set at = at - interval '141 seconds' where id = (select max(id) from hg_rounds where tg_id = %s)", PID['F'])
# the hero whitelist: the four gods and the eight legends
LEG = ['hermes', 'thor', 'loki', 'amirani', 'dali', 'robin', 'koroglu', 'wukong', 'anansi', 'kitsune', 'anubis', 'perun']
okg = [g for g in LEG if not (sub('F', god=g, banked=10, score=20).get('ok') is True and last('F')[3] == g)]
check('every god and legend key accepted (hermes … perun), stored as sent', not okg, okg)
check('a legend key with an old-style round too (perun, no score)', sub('F', god='perun', banked=10).get('ok') is True and last('F')[1:] == (None, 1, 'perun'))
badg = [g for g in ('zeus', 'Thor', 'PERUN', ' dali', 'dali ', '', 'odin', 'kitsune2') if sub('F', god=g, banked=10, score=10) != BAD]
check('unknown hero keys refused (zeus, odin, case, spaces, empty)', not badg, badg)
check('a non-string god refused', sub('F', god=7, banked=10) == BAD and sub('F', god=None, banked=10) == BAD)
q('delete from hg_rounds where tg_id = %s', PID['F'])
check('hg_alltime after the submits and a delete', *alltime_ok())

# ================================================================ boards / champion / ladder by score (old and new rows)
r = sub('D', banked=200, score=600)
check('Dan banks 200 gold at 600 score: his week answer by score (total 600, best 600, rank 1)',
      r.get('ok') is True and r['week'] == {'total': 600, 'best': 600, 'rounds': 1, 'rank': 1}, r)
def rows(b): return [(x['name'], x['total'], x['best'], x['rounds']) for x in b['players']]
w = P('hg_board', token=TOK['D'], scope='week')
check('week board by score: Dan 600 (gold 200) above Ann 400, Cat 300, Bek 100', rows(w) == [('Dan', 600, 600, 1), ('Ann', 400, 400, 1), ('Cat', 300, 300, 1), ('Bek', 100, 100, 1)], rows(w))
check('… me = Dan: rank 1, total 600', w['me'] == {'rank': 1, 'total': 600, 'best': 600, 'rounds': 1}, w['me'])
check('… countries by score: US 900 (300 + 600), GE 500', w['countries'] == [{'country': 'US', 'players': 2, 'rounds': 2, 'gold': 900},
      {'country': 'GE', 'players': 2, 'rounds': 2, 'gold': 500}], w['countries'])
check('… the JSON shape is g2\'s (no new key)', keys(w)[0] == SHAPE and all(s == set(g2[0]['players'][0]) for s in keys(w)[1])
      and keys(w)[2] == set(g2[0]['me']) and all(s == {'country', 'players', 'rounds', 'gold'} for s in keys(w)[3]) and keys(w)[4] == {'players', 'rounds'})
a = P('hg_board', token=TOK['D'], scope='all')
check('all board by score from hg_alltime: Cat 800, Eve 700, Dan 600 (best 600) before Ann 600 (best 400)',
      rows(a) == [('Cat', 800, 500, 2), ('Eve', 700, 700, 1), ('Dan', 600, 600, 1), ('Ann', 600, 400, 2), ('Bek', 100, 100, 1)], rows(a))
check('… all countries by score: US 1400, GE 700, FR 700', a['countries'] == [{'country': 'US', 'players': 2, 'rounds': 3, 'gold': 1400},
      {'country': 'GE', 'players': 2, 'rounds': 3, 'gold': 700}, {'country': 'FR', 'players': 1, 'rounds': 1, 'gold': 700}], a['countries'])
lad = P('hg_ladder', token=TOK['D'])
sc = {x['country']: x['score'] for x in lad['ladder']}
check('ladder this week by score: US (300 + 600) / 5 = 180, GE 500 / 5 = 100', sc.get('US') == 180 and sc.get('GE') == 100, lad['ladder'])
check('… mine (Dan, US): score 180', (lad['mine'] or {}).get('score') == 180, lad['mine'])
# Dan's round moves to last week: he out-scores Cat's 500 (with 200 gold) and becomes the champion
did = q1('select max(id) from hg_rounds where tg_id = %s', PID['D'])
q('update hg_rounds set at = %s where id = %s', MON - dd(days=1), did)
l = P('hg_board', token=None, scope='last')
check('last board by score: Dan 600 (200 gold) above Cat 500, Ann 200; Dan wears the crown',
      rows(l) == [('Dan', 600, 600, 1), ('Cat', 500, 500, 1), ('Ann', 200, 200, 1)] and [x['crown'] for x in l['players']] == [True, False, False], l['players'])
check('champion by score: hg_profile_get crown for Dan, none for Cat', P('hg_profile_get', token=TOK['D']).get('crown') is True
      and 'crown' not in P('hg_profile_get', token=TOK['C']))
# the ladder's close by score: rebuild the ladder from scratch, so last week closes with Dan's score
for t in ('hg_ladder_duels', 'hg_ladder_state', 'hg_ladder'): q(f'delete from {t}')
lad = P('hg_ladder', token=TOK['A'])
d = q("select a::text, b::text, a_score, b_score, winner::text from hg_ladder_duels where week = %s", mon - dd(days=7))
ds = {}
for a_, b_, sa, sb, _w in d:
    ds[a_] = sa
    if b_: ds[b_] = sb
check('a week closed after g3, by score: last week US (500 + 600) / 5 = 220, GE 200 / 5 = 40, FR 0', ds == {'US': 220, 'GE': 40, 'FR': 0}, d)
pair = [x for x in d if x[1]]
check('… its duel (whichever pair the week\'s parity makes) won on score, as hg_ladder\'s last shows',
      len(pair) == 1 and pair[0][4] == max(pair[0][:2], key=lambda c: ds[c]) and lad['last'] == [{'week': str(mon - dd(days=7)), 'a': pair[0][0], 'b': pair[0][1],
      'a_score': ds[pair[0][0]], 'b_score': ds[pair[0][1]], 'winner': pair[0][4]}], (d, lad['last']))

# ================================================================ hg_alltime trigger with scores
q('update hg_rounds set score = 450 where id = %s', did)
check('update of a score: hg_alltime recounted', *alltime_ok())
check('… the all board follows (Dan 450)', ('Dan', 450, 450, 1) in rows(P('hg_board', token=None, scope='all')))
q('update hg_rounds set score = null where id = %s', did)
check('score set back to null: counted as banked (200)', alltime_ok()[0] and ('Dan', 200, 200, 1) in rows(P('hg_board', token=None, scope='all')))
q('update hg_rounds set score = 500, banked = 250 where id = %s', did); check('update of banked and score together', *alltime_ok())
q('update hg_rounds set tg_id = %s where id = %s', PID['C'], did); check('a round moved to another player: both recounted', *alltime_ok())
q('update hg_rounds set tg_id = %s where id = %s', PID['D'], did)
ins('B', 50, recent, score=150); check('a direct insert with a score', *alltime_ok())
q('delete from hg_rounds where id = %s', did); check('delete of a scored round', *alltime_ok())
did = ins('D', 200, recent, score=600)

# ================================================================ rights
fx = {r[0]: r[1:] for r in q("select p.proname, p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'execute'), "
      "has_function_privilege('authenticated', p.oid, 'execute') from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
      "where n.nspname = 'public' and p.proname like 'hg\\_%%'")}
PATH = ['search_path=public, pg_temp']
check('hg_round_submit, hg_board: security definer, search_path = public, pg_temp, execute for anon and authenticated',
      all(fx.get(f) == (True, PATH, True, True) for f in ('hg_round_submit', 'hg_board')), {f: fx.get(f) for f in ('hg_round_submit', 'hg_board')})
check('hg_alltime_sync, hg_ranked, hg_country_week: not security definer, search_path = public, pg_temp, closed to anon / authenticated',
      all(fx.get(f) == (False, PATH, False, False) for f in ('hg_alltime_sync', 'hg_ranked', 'hg_country_week')),
      {f: fx.get(f) for f in ('hg_alltime_sync', 'hg_ranked', 'hg_country_week')})
check('… and calling them is denied', all('permission denied' in (refused(fn, role=ro, **kw) or '') for ro in ('anon', 'authenticated')
      for fn, kw in (('hg_ranked', dict(t0='-infinity', t1='infinity')), ('hg_country_week', dict(t0='-infinity', t1='infinity')))))
check('no hg_ function has a search_path without pg_temp (or an empty one)', all(any(c in ('search_path=public, pg_temp', 'search_path=""') for c in (v[1] or []))
      for v in fx.values()), {k: v[1] for k, v in fx.items()})
check('19 hg_ functions, as after g2 (g3 adds none)', len(fx) == 19, sorted(fx))
check('RLS on hg_rounds and hg_alltime, no policies, no table rights for anon / authenticated',
      q1("select bool_and(relrowsecurity) from pg_class where relname in ('hg_rounds', 'hg_alltime') and relkind = 'r'") is True
      and q1("select count(*) from pg_policies where tablename in ('hg_rounds', 'hg_alltime')") == 0
      and q1("select bool_or(has_table_privilege(r, t, p)) from unnest(array['anon', 'authenticated']) r, unnest(array['hg_rounds', 'hg_alltime']) t, "
             "unnest(array['select', 'insert', 'update', 'delete']) p") is False)
blob = json.dumps(seen, ensure_ascii=False)
check(f'no Telegram id in any of the {len(seen)} answers', 'tg_id' not in blob and not any(str(p) in blob for p in ALL))

# ================================================================ re-running
def state():
    return (q('select * from hg_rounds order by id'), q('select * from hg_alltime order by 1, 2'),
            [P('hg_board', token=TOK['A'], scope=s) for s in SC], P('hg_ladder', token=TOK['A']), P('hg_profile_get', token=TOK['D']))
before = state()
load(SQL3); load(SQL3)
check('re-running g3 twice keeps every row, hg_alltime and every answer', state() == before)
load(SQL1, SQL2, SQL3)
check('re-running g1 + g2 + g3 keeps them too', state() == before)
check('re-running: still 19 hg_ functions, only the two alltime triggers on hg_rounds', q1("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
      "where n.nspname = 'public' and p.proname like 'hg\\_%%'") == 19
      and {r[0] for r in q("select tgname from pg_trigger where tgrelid = 'hg_rounds'::regclass and not tgisinternal")} == {'hg_rounds_alltime', 'hg_rounds_alltime_truncate'})
check('re-running: a scored submit still works', sub('F', god='anubis', banked=80, score=200).get('ok') is True and alltime_ok()[0])

# ================================================================ truncate
q('truncate hg_rounds')
check('truncate: hg_alltime empty, the all board empty', q1('select count(*) from hg_alltime') == 0 and P('hg_board', token=None, scope='all')['players'] == [])
ins('A', 100, recent, score=300); ins('A', 50, recent)
check('after truncate: inserts counted again (Ann 350)', alltime_ok()[0] and rows(P('hg_board', token=None, scope='all')) == [('Ann', 350, 300, 2)])
q('delete from hg_rounds')
print('g3:', 'ALL OK' if not fails else 'FAILED ' + str(len(fails)))
raise SystemExit(1 if fails else 0)
