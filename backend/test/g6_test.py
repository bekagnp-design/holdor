# g6 (FLEECE, Friends): the friend code (random, 8 signs, kept, never the Telegram id), hg_friend_add (mutual at once, idempotent,
# the 'f_' prefix and any case, bad_code / self / full / no_profile / auth, the rate limit of 30 an hour and 10 wrong codes),
# hg_friend_remove (both sides, by the opaque fid only, a stranger's or malformed fid removes nothing), hg_seen (the server-side
# throttle: 50 s, 3 s when `playing` changes), hg_friends (status online / playing / today / week / away from the heartbeat and
# the last round (a round submitted after the last beat ends 'playing'), ago_min rounded and null past 7 days, the last god, best_week, the order), rights (RLS, no table rights,
# grants, security definer, search_path with pg_temp), no Telegram id in any answer, re-running g6; peek (whose code, nothing added,
# allowed without a profile), renew (a new code at most once per 10 min, the old one dead), a removal that lasts (the removed one
# cannot re-add with the remover's old code; the remover's renew or own add lifts it), the generator's alphabet.
# Loads g1, g3 and g6 itself on a database prepared like run_all.sh (players + sessions of holdor_supabase.sql); g2, g4, g5 not needed.
# Local database only (HG_DB picks another local database); never a Supabase project.
import os, json, uuid, re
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
SQL = {f: open(os.path.join(here, '..', f'holdor_{f}.sql'), encoding='utf-8').read() for f in ('g1', 'g3', 'g6')}
def load(*names):
    for n in names:
        db.autocommit = False
        try:
            with db.cursor() as c: c.execute(SQL[n])
            db.commit()
        finally: db.autocommit = True
if not q1("select to_regclass('hg_profiles')"): load('g1')
if not q1("select 1 from information_schema.columns where table_name = 'hg_rounds' and column_name = 'score'"): load('g3')
load('g6'); load('g6')   # safe to re-run
check('g6 loads twice (safe to re-run)', q1("select to_regclass('hg_friends')") is not None)

BASE = 996600000
NAMES = {'A': 'Nino', 'B': 'Giorgi', 'C': 'Ana', 'D': 'Luka', 'E': 'Mariam', 'N': None}   # N: no profile
PID = {k: BASE + i + 1 for i, k in enumerate(NAMES)}
ALL = tuple(PID.values())
CROWD = tuple(BASE + 100 + i for i in range(101))   # for the cap
EVERY = ALL + CROWD
q('delete from hg_friends where tg_id in %s or friend_id in %s', EVERY, EVERY)
for t in ('hg_friend_codes', 'hg_seen', 'hg_friend_tries', 'hg_friend_blocks'): q(f'delete from {t} where tg_id in %s', EVERY)
q('delete from hg_rounds where tg_id in %s', EVERY); q('delete from hg_profiles where tg_id in %s', EVERY)
q('delete from sessions where tg_id in %s', EVERY); q('delete from players where tg_id in %s', EVERY)
for pid in EVERY: q('insert into players (tg_id, name) values (%s, %s)', pid, f'tg{pid}')
CC = {'A': 'GE', 'B': 'GE', 'C': 'UA', 'D': 'DE', 'E': 'FR'}
for k, n in NAMES.items():
    if n: q('insert into hg_profiles (tg_id, name, country) values (%s, %s, %s)', PID[k], n + 'T6', CC[k])
for i, pid in enumerate(CROWD): q('insert into hg_profiles (tg_id, name, country) values (%s, %s, %s)', pid, f'Crowd{i:03d}', 'GE')
TOK = {k: q1('insert into sessions (tg_id) values (%s) returning token::text', PID[k]) for k in PID}
CTOK = [q1('insert into sessions (tg_id) values (%s) returning token::text', p) for p in CROWD]
seen = []
def A(fn, **kw):
    r = call('anon', fn, **kw); seen.append(r); return r
BAD = str(uuid.uuid4())

# ---- the code ----
ca = A('hg_friend_code', token=TOK['A'])
check('hg_friend_code: 8 signs of a-z / 2-9 without i l o 0 1', isinstance(ca, dict) and re.fullmatch(r'[a-hjkmnp-z2-9]{8}', ca.get('code', '')), ca)
check('the code is kept (the same on the next call)', A('hg_friend_code', token=TOK['A']) == ca)
codes = {k: A('hg_friend_code', token=TOK[k])['code'] for k in 'ABCDE'}
check('every player has his own code', len(set(codes.values())) == 5, codes)
check('the code is not derived from the Telegram id (no digits of it)', all(str(PID[k])[-4:] not in c for k, c in codes.items()))
many = {A('hg_friend_code', token=t)['code'] for t in CTOK[:40]}
check('40 more players: 40 different codes', len(many) == 40)
check('an unknown token: {error:auth}', A('hg_friend_code', token=BAD) == {'error': 'auth'})
check('no profile: {error:no_profile}', A('hg_friend_code', token=TOK['N']) == {'error': 'no_profile'})
gen = ''.join(q1('select hg_fr_gen()') for _ in range(400))
check('the generator: 3200 signs use all 31 of the alphabet and nothing else', set(gen) == set('abcdefghjkmnpqrstuvwxyz23456789'), sorted(set(gen)))

# ---- peek: whose code, nothing added ----
pk = A('hg_friend_add', token=TOK['N'], code='f_' + codes['A'], peek=True)
check('peek without a profile: ok + peek + friend {name, country, flag, god}, not already', pk.get('ok') is True and pk.get('peek') is True and pk.get('already') is False
      and set(pk['friend']) == {'name', 'country', 'flag', 'god'} and pk['friend']['name'] == 'NinoT6', pk)
check('peek adds nothing', q1('select count(*) from hg_friends where tg_id = %s or friend_id = %s', PID['N'], PID['N']) == 0)
check('peek: a bad code {error:bad_code}, self {error:self}', A('hg_friend_add', token=TOK['N'], code='qqqqqqqq', peek=True) == {'error': 'bad_code'}
      and A('hg_friend_add', token=TOK['A'], code=codes['A'], peek=True) == {'error': 'self'})
q('delete from hg_friend_tries where tg_id = %s', PID['N'])

# ---- adding ----
r = A('hg_friend_add', token=TOK['A'], code=codes['B'])
check('A adds B: ok + friend {fid, name, country, flag}', r.get('ok') is True and set(r['friend']) == {'fid', 'name', 'country', 'flag'} and r['friend']['name'] == 'GiorgiT6'
      and r['friend']['country'] == 'GE' and r['friend']['flag'] == '\U0001F1EC\U0001F1EA' and 'already' not in r, r)
fid_ab = r['friend']['fid']
check('mutual at once: two rows sharing one fid', q1('select count(*) from hg_friends where fid = %s', fid_ab) == 2
      and q1('select count(*) from hg_friends where tg_id = %s and friend_id = %s', PID['B'], PID['A']) == 1)
fa = A('hg_friends', token=TOK['A']); fb = A('hg_friends', token=TOK['B'])
check('A sees B and B sees A, with the same fid', [f['name'] for f in fa['friends']] == ['GiorgiT6'] and [f['name'] for f in fb['friends']] == ['NinoT6']
      and fa['friends'][0]['fid'] == fb['friends'][0]['fid'] == fid_ab and fa['max'] == 100, (fa, fb))
r2 = A('hg_friend_add', token=TOK['B'], code=codes['A'])
check('idempotent: B adds A again: ok + already, the same fid, still two rows', r2.get('ok') and r2.get('already') is True and r2['friend']['fid'] == fid_ab
      and q1('select count(*) from hg_friends where tg_id in %s and friend_id in %s', (PID['A'], PID['B']), (PID['A'], PID['B'])) == 2, r2)
r3 = A('hg_friend_add', token=TOK['A'], code='F_' + codes['C'].upper() + '  ')
check("the code with its 'f_' prefix, upper case and spaces: accepted", r3.get('ok') and r3['friend']['name'] == 'AnaT6' and r3['friend']['flag'] == '\U0001F1FA\U0001F1E6', r3)
fid_ac = r3['friend']['fid']
check('self: {error:self}', A('hg_friend_add', token=TOK['A'], code=codes['A']) == {'error': 'self'})
for bad in ('', None, 'zzzzzzzz', 'abc', 'f_', "x' or 1=1 --", codes['B'] + 'x', 'ABCDEFGI'):
    check(f'a bad code {bad!r}: {{error:bad_code}}', A('hg_friend_add', token=TOK['D'], code=bad) == {'error': 'bad_code'})
check('an unknown token: {error:auth}', A('hg_friend_add', token=BAD, code=codes['A']) == {'error': 'auth'})
check('no profile: {error:no_profile}', A('hg_friend_add', token=TOK['N'], code=codes['A']) == {'error': 'no_profile'})
check('D made no friend with the bad codes', q1('select count(*) from hg_friends where tg_id = %s', PID['D']) == 0)
# the rate limit: D has 8 wrong codes; 2 more pass as bad_code, the 11th is 'rate', and a good code too then
check('9th and 10th wrong code: bad_code', A('hg_friend_add', token=TOK['D'], code='qqqqqqqq') == {'error': 'bad_code'} and A('hg_friend_add', token=TOK['D'], code='qqqqqqqq') == {'error': 'bad_code'})
check('11th wrong code within the hour: {error:rate}', A('hg_friend_add', token=TOK['D'], code='qqqqqqqq') == {'error': 'rate'})
check('rate also refuses a good code (no guessing round it)', A('hg_friend_add', token=TOK['D'], code=codes['E']) == {'error': 'rate'})
q("update hg_friend_tries set at = at - interval '61 minutes' where tg_id = %s", PID['D'])
check('an hour later: a good code works again', A('hg_friend_add', token=TOK['D'], code=codes['E']).get('ok') is True)
q("delete from hg_friend_tries where tg_id = %s", PID['E'])
for i in range(30): q("insert into hg_friend_tries (tg_id, ok, at) values (%s, true, now() - interval '5 minutes')", PID['E'])
check('30 adds in an hour: the 31st is {error:rate}', A('hg_friend_add', token=TOK['E'], code=codes['C']) == {'error': 'rate'})
q("update hg_friend_tries set at = now() - interval '2 days' where tg_id = %s", PID['E'])
check('the tries of the last day only are kept (older ones pruned on the next call)', A('hg_friend_add', token=TOK['E'], code=codes['C']).get('ok')
      and q1("select count(*) from hg_friend_tries where tg_id = %s and at < now() - interval '1 day'", PID['E']) == 0)

# ---- the cap: 100 friends ----
for t in CTOK[:100]:
    r = A('hg_friend_add', token=t, code=codes['B'])
    if not r.get('ok'): break
nb = q1('select count(*) from hg_friends where tg_id = %s', PID['B'])
check('B fills up to 100 friends (A + 99 of the crowd)', nb == 100, nb)
c100 = A('hg_friend_code', token=CTOK[100])['code']
check('a 101st friend for B: {error:full} (B adding)', A('hg_friend_add', token=TOK['B'], code=c100) == {'error': 'full'})
check('a 101st friend for B: {error:full} (the other adding)', A('hg_friend_add', token=CTOK[100], code=codes['B']) == {'error': 'full'})
check('an existing friend of a full player: still ok + already', A('hg_friend_add', token=TOK['A'], code=codes['B']).get('already') is True)
fbl = A('hg_friends', token=TOK['B'])
check('hg_friends of B: 100 rows', len(fbl['friends']) == 100, len(fbl['friends']))
check('the answer stays small for 100 friends (< 20 KB)', len(json.dumps(fbl)) < 20000, len(json.dumps(fbl)))

# ---- removing ----
q('delete from hg_friends where tg_id in %s or friend_id in %s', CROWD, CROWD)
check('a malformed fid: ok, removed false', A('hg_friend_remove', token=TOK['A'], fid='nope') == {'ok': True, 'removed': False})
check('a null fid: ok, removed false', A('hg_friend_remove', token=TOK['A'], fid=None) == {'ok': True, 'removed': False})
check("someone else's fid (D removing A-B): nothing removed", A('hg_friend_remove', token=TOK['D'], fid=fid_ab) == {'ok': True, 'removed': False}
      and q1('select count(*) from hg_friends where fid = %s', fid_ab) == 2)
check('an unknown token: {error:auth}', A('hg_friend_remove', token=BAD, fid=fid_ab) == {'error': 'auth'})
check('C removes A: both rows go', A('hg_friend_remove', token=TOK['C'], fid=fid_ac) == {'ok': True, 'removed': True}
      and q1('select count(*) from hg_friends where fid = %s', fid_ac) == 0 and [f['name'] for f in A('hg_friends', token=TOK['A'])['friends']] == ['GiorgiT6'])
check('removing again: removed false', A('hg_friend_remove', token=TOK['C'], fid=fid_ac) == {'ok': True, 'removed': False})
check("the removed one (A) cannot re-add with the remover's (C's) old code: bad_code", A('hg_friend_add', token=TOK['A'], code=codes['C']) == {'error': 'bad_code'}
      and A('hg_friend_add', token=TOK['A'], code=codes['C'], peek=True) == {'error': 'bad_code'} and q1('select count(*) from hg_friends where tg_id = %s and friend_id = %s', PID['A'], PID['C']) == 0)
r = A('hg_friend_add', token=TOK['C'], code=codes['A'])
check('the remover re-adds himself: a new fid, his block lifted', r.get('ok') and 'already' not in r and r['friend']['fid'] != fid_ac
      and q1('select count(*) from hg_friend_blocks where tg_id = %s', PID['C']) == 0, r)
fid_ac = r['friend']['fid']
check('C removes A again', A('hg_friend_remove', token=TOK['C'], fid=fid_ac)['removed'] is True)
check('renew within 10 min of the code: {error:rate}', A('hg_friend_code', token=TOK['C'], renew=True) == {'error': 'rate'})
q("update hg_friend_codes set at = now() - interval '11 minutes' where tg_id = %s", PID['C'])
nc = A('hg_friend_code', token=TOK['C'], renew=True)
check('renew after 10 min: a new valid code, kept on the next call', re.fullmatch(r'[a-hjkmnp-z2-9]{8}', nc.get('code', '')) and nc['code'] != codes['C']
      and A('hg_friend_code', token=TOK['C']) == nc, nc)
check('renew lifts the blocks of the removals', q1('select count(*) from hg_friend_blocks where tg_id = %s', PID['C']) == 0)
check('the old code is dead (bad_code for anyone)', A('hg_friend_add', token=TOK['E'], code=codes['C'], peek=True) == {'error': 'bad_code'})
r = A('hg_friend_add', token=TOK['A'], code=nc['code'])
check('the new link re-invites the removed one: a new fid', r.get('ok') and 'already' not in r and r['friend']['fid'] != fid_ac, r)
fid_ac = r['friend']['fid']; codes['C'] = nc['code']

# ---- the heartbeat ----
check('hg_seen: an unknown token {error:auth}', A('hg_seen', token=BAD, playing=False) == {'error': 'auth'})
s1 = A('hg_seen', token=TOK['B'], playing=False)
check('the first beat is saved', s1 == {'ok': True, 'saved': True}, s1)
s2 = A('hg_seen', token=TOK['B'], playing=False)
check('a second beat at once: not written (the 50 s throttle)', s2 == {'ok': True, 'saved': False}, s2)
check('playing changed at once (< 3 s): not written', A('hg_seen', token=TOK['B'], playing=True) == {'ok': True, 'saved': False})
q("update hg_seen set at = now() - interval '4 seconds' where tg_id = %s", PID['B'])
check('playing changed after 4 s: written', A('hg_seen', token=TOK['B'], playing=True) == {'ok': True, 'saved': True} and q1('select in_round from hg_seen where tg_id = %s', PID['B']) is True)
q("update hg_seen set at = now() - interval '30 seconds' where tg_id = %s", PID['B'])
check('the same flag after 30 s: not written', A('hg_seen', token=TOK['B'], playing=True)['saved'] is False)
q("update hg_seen set at = now() - interval '51 seconds' where tg_id = %s", PID['B'])
check('after 51 s: written', A('hg_seen', token=TOK['B'], playing=True)['saved'] is True)
check('hg_seen works without the second argument (playing = false)', call('anon', 'hg_seen', token=TOK['E'])['ok'] is True and q1('select in_round from hg_seen where tg_id = %s', PID['E']) is False)

# ---- statuses ----
# A's friends now: B, C, (D? no) — make A friends with D and E too
A('hg_friend_add', token=TOK['A'], code=codes['D']); A('hg_friend_add', token=TOK['A'], code=codes['E'])
def setseen(k, ago, inr=False):
    q('insert into hg_seen (tg_id, at, in_round) values (%s, now() - %s::interval, %s) on conflict (tg_id) do update set at = excluded.at, in_round = excluded.in_round', PID[k], ago, inr)
def round_(k, ago, god='thor', banked=40, score=None):
    q('insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, at, country, score) values (%s, %s, %s, 2, 8, 0, 0, 400, now() - %s::interval, %s, %s)',
      PID[k], god, banked, ago, CC[k], score)
q('delete from hg_seen where tg_id in %s', ALL); q('delete from hg_rounds where tg_id in %s', ALL)
setseen('B', '30 seconds', True)       # B: in a round
setseen('C', '70 seconds')            # C: online at the menu
setseen('D', '5 hours'); round_('D', '6 hours', 'loki', 30)   # D: today, 5 h ago
setseen('E', '3 days')                # E: this week
def fl(k='A'):
    return {f['name'][:-2]: f for f in A('hg_friends', token=TOK[k])['friends']}
F = fl()
check('B (seen 30 s ago in a round): playing, ago 0', F['Giorgi']['status'] == 'playing' and F['Giorgi']['ago_min'] == 0, F['Giorgi'])
check('C (seen 70 s ago, no round): online, ago 1', F['Ana']['status'] == 'online' and F['Ana']['ago_min'] == 1, F['Ana'])
check('D (seen 5 h ago): today, ago 300, god loki (his last round)', F['Luka']['status'] == 'today' and F['Luka']['ago_min'] == 300 and F['Luka']['god'] == 'loki', F['Luka'])
check('E (seen 3 days ago): week, ago 4320, god null', F['Mariam']['status'] == 'week' and F['Mariam']['ago_min'] == 4320 and F['Mariam']['god'] is None, F['Mariam'])
order = [f['name'] for f in A('hg_friends', token=TOK['A'])['friends']]
check('the order: online, playing, today, week', order == ['AnaT6', 'GiorgiT6', 'LukaT6', 'MariamT6'], order)
setseen('B', '150 seconds', True)
check('seen 150 s ago in a round: no longer playing (2 min), today, ago 2 (whole minutes, floored)', fl()['Giorgi']['status'] == 'today' and fl()['Giorgi']['ago_min'] == 2, fl()['Giorgi'])
round_('B', '30 seconds', 'hermes', 50, 120)
check('a round submitted 30 s ago, no beat since: not playing (the round is over), today, god hermes', fl()['Giorgi']['status'] == 'today' and fl()['Giorgi']['god'] == 'hermes', fl()['Giorgi'])
setseen('B', '20 seconds', True)
check('a beat in a round after that round: playing again', fl()['Giorgi']['status'] == 'playing', fl()['Giorgi'])
q("update hg_rounds set at = now() - interval '5 seconds' where tg_id = %s", PID['B'])
check('a round submitted after the last in-round beat: online, not playing (no stuck Playing)', fl()['Giorgi']['status'] == 'online', fl()['Giorgi'])
setseen('B', '150 seconds', True); q("update hg_rounds set at = now() - interval '4 minutes' where tg_id = %s", PID['B'])
check('the round 4 min ago and the beat 150 s ago: today', fl()['Giorgi']['status'] == 'today')
setseen('E', '8 days')
check('E seen 8 days ago: away, ago_min null', fl()['Mariam']['status'] == 'away' and fl()['Mariam']['ago_min'] is None, fl()['Mariam'])
q('delete from hg_seen where tg_id = %s', PID['E'])
check('E never seen and no round: away, ago null, god null, best_week null', fl()['Mariam']['status'] == 'away' and fl()['Mariam']['ago_min'] is None and fl()['Mariam']['best_week'] is None)
setseen('D', '97 minutes')
check('ago_min past an hour is rounded to 15 min (97 → 90)', fl()['Luka']['ago_min'] == 90, fl()['Luka'])
setseen('D', '50 minutes')
check('under an hour: whole minutes (50)', fl()['Luka']['ago_min'] == 50, fl()['Luka'])
# best_week: the best score this week (coalesce(score, banked)); a round before Monday does not count
q('delete from hg_rounds where tg_id = %s', PID['D'])
round_('D', '1 minute', 'thor', 40, 100); round_('D', '20 minutes', 'thor', 70)
mon = q1("select date_trunc('week', now() at time zone 'utc') at time zone 'utc'")
q('insert into hg_rounds (tg_id, god, banked, rank, heroes, robs, lost, minted, at, country, score) values (%s, %s, 500, 1, 8, 0, 0, 800, %s - interval %s, %s, 999)', PID['D'], 'thor', mon, '1 hour', 'DE')
check('best_week = the best score this week (100 over 70, last week\'s 999 not counted)', fl()['Luka']['best_week'] == 100, fl()['Luka'])
check('every friend row: exactly fid, name, country, flag, god, status, ago_min, best_week', all(set(f) == {'fid', 'name', 'country', 'flag', 'god', 'status', 'ago_min', 'best_week'} for f in fl().values()))
check('hg_friends: an unknown token {error:auth}', A('hg_friends', token=BAD) == {'error': 'auth'})
check('hg_friends: a player with no friends: []', A('hg_friends', token=TOK['N']) == {'friends': [], 'max': 100})
# a friend's statuses are seen only by his friends: N (no friends) sees nothing; A does not see C-only data of others
check('D sees only his friends (A and E, not B)', sorted(f['name'] for f in A('hg_friends', token=TOK['D'])['friends']) == ['MariamT6', 'NinoT6'],
      [f['name'] for f in A('hg_friends', token=TOK['D'])['friends']])

# ---- rights ----
for t in ('hg_friend_codes', 'hg_friends', 'hg_seen', 'hg_friend_tries', 'hg_friend_blocks'):
    check(f'{t}: RLS on, anon / authenticated have no rights', q1('select relrowsecurity from pg_class where relname = %s', t)
          and not any(q1('select has_table_privilege(%s, %s, %s)', r, t, p) for r in ('anon', 'authenticated') for p in ('select', 'insert', 'update', 'delete')))
PUB = {'hg_friend_code(uuid,boolean)', 'hg_friend_add(uuid,text,boolean)', 'hg_friend_remove(uuid,text)', 'hg_seen(uuid,boolean)', 'hg_friends(uuid)'}
INT = {'hg_fr_who(uuid)', 'hg_fr_flag(text)', 'hg_fr_gen()'}
def ex(role, sig): return q1('select has_function_privilege(%s, %s, %s)', role, sig.replace(',', ', '), 'execute')
check('anon / authenticated execute the five public functions', all(ex(r, f) for r in ('anon', 'authenticated') for f in PUB))
check('anon / authenticated cannot execute the internal ones', not any(ex(r, f) for r in ('anon', 'authenticated') for f in INT))
try:
    with db.cursor() as c:
        c.execute('set role anon')
        try: c.execute('select * from hg_friend_codes'); got = 'read'
        except psycopg2.Error: got = 'refused'
        finally: c.execute('reset role')
except psycopg2.Error: got = 'refused'
check('anon: select from hg_friend_codes is refused', got == 'refused', got)
check('anon: the internal hg_fr_gen() is refused', refused('hg_fr_gen') is not None)
defs = q("select p.proname, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace "
         "where n.nspname = 'public' and (p.proname like 'hg_friend%%' or p.proname like 'hg_fr_%%' or p.proname = 'hg_seen') order by 1")
check('8 g6 functions; the public five and hg_fr_who security definer; every one with pg_temp last in search_path',
      len(defs) == 8 and all((sd or n in ('hg_fr_flag', 'hg_fr_gen')) and cfg.endswith('pg_temp') for n, sd, cfg in defs), defs)

# ---- no Telegram id in any answer ----
blob = json.dumps(seen)
check('no answer holds a Telegram id', not any(str(p) in blob for p in EVERY), [str(p) for p in EVERY if str(p) in blob][:3])

q('delete from hg_friends where tg_id in %s or friend_id in %s', EVERY, EVERY)
for t in ('hg_friend_codes', 'hg_seen', 'hg_friend_tries', 'hg_friend_blocks'): q(f'delete from {t} where tg_id in %s', EVERY)
q('delete from hg_rounds where tg_id in %s', EVERY); q('delete from hg_profiles where tg_id in %s', EVERY)
q('delete from sessions where tg_id in %s', EVERY); q('delete from players where tg_id in %s', EVERY)
print('g6:', 'ALL OK' if not fails else f'{len(fails)} FAILED')
raise SystemExit(1 if fails else 0)
