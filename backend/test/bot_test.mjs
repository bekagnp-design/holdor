// The bot's own messages (backend/edge/stars/handler.js): /start, /play and /help in a private chat, with a fake database and a fake
// Telegram. No network, no token: the fake answers pay_secret with test values and records every Telegram call.
import { makeHandler, botCommand } from '../edge/stars/handler.js';
const TOKEN = '123456789:TESTTOKENabcDEFghiJKLmnoPQRstuVWXyz', HOOK = 'hook-secret-1';
let rpcs = [], RPC = {}, dbDown = false;   // the FLEECE shop: every rpc call recorded, canned answers by name
let calls = [], photoFails = false, tgDown = false, digests = [], seen = [], reminded = [], DUE = [], RDUE = [], rnote = [];
const SECRETS = { bot_token: TOKEN, webhook_secret: HOOK, digest_code: 'dig-1', channel_en: '@holdor_news', channel_ka: '@holdor_ge' };
const DIG = { 'day:en': { ok: true, text: "⚔️ Yesterday's Hold top-2\n\n1. Arya — 41 🌊\n2. Bran — 30 🌊" }, 'day:ka': { ok: true, text: '⚔️ გუშინდელი Hold-ის ტოპ-2' }, 'war:en': { ok: false, why: 'no realm fought last week' } };
const f = async (url, init) => {
  const body = init && init.body ? JSON.parse(init.body) : {};
  if (url.includes('/rest/v1/rpc/pay_secret')) return new Response(JSON.stringify(SECRETS[body.k] === undefined ? null : SECRETS[body.k]), { status: 200 });
  if (url.includes('/rest/v1/rpc/bot_digest')) { digests.push(body); return new Response(JSON.stringify(DIG[body.kind + ':' + body.lang] || { ok: false, why: 'nothing' }), { status: 200 }); }
  if (url.includes('/rest/v1/rpc/bot_seen')) { seen.push(body); return new Response('null', { status: 200 }); }
  if (url.includes('/rest/v1/rpc/bot_remind_due')) return new Response(JSON.stringify(DUE), { status: 200 });
  if (url.includes('/rest/v1/rpc/bot_reminded')) { reminded.push(body); return new Response('null', { status: 200 }); }
  if (url.includes('/rest/v1/rpc/bot_ref_due')) return new Response(JSON.stringify(RDUE), { status: 200 });
  if (url.includes('/rest/v1/rpc/bot_ref_notified')) { rnote.push(body); return new Response('null', { status: 200 }); }
  if (url.includes('/rest/v1/rpc/')) { const fn = url.split('/rest/v1/rpc/')[1]; rpcs.push({ fn, body });
    if (dbDown) throw new Error('down');
    const a = RPC[fn]; const v = typeof a === 'function' ? a(body) : a; return new Response(JSON.stringify(v === undefined ? {} : v), { status: 200 }); }
  const m = /\/bot([^/]+)\/(\w+)$/.exec(url);
  if (tgDown) throw new Error('down');
  calls.push({ method: m[2], tokOk: m[1] === TOKEN, body });
  if (m[2] === 'sendMessage' && body.chat_id === 777) return new Response(JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }), { status: 403 });
  if (m[2] === 'sendMessage' && body.chat_id === 888) return new Response(JSON.stringify({ ok: false, error_code: 429, description: 'Too Many Requests: retry after 5' }), { status: 429 });
  if (m[2] === 'createInvoiceLink') return new Response(JSON.stringify({ ok: true, result: 'https://t.me/$test_' + body.payload }), { status: 200 });
  if (m[2] === 'sendPhoto' && photoFails) return new Response(JSON.stringify({ ok: false, description: 'Bad Request: wrong file identifier/HTTP URL specified' }), { status: 400 });
  return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
};
const handle = makeHandler({ url: 'http://db', key: 'svc' }, f);
const upd = (text, o = {}) => ({ update_id: Math.floor(Math.random() * 1e9), message: { message_id: 1, text, chat: { id: 555, type: o.type || 'private' }, from: { id: 555, language_code: o.lang || 'en' } } });
const post = async (b, secret = HOOK) => { const r = await handle(new Request('http://fn/', { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify(b) })); return { status: r.status, body: await r.json() }; };
const fails = []; const check = (name, cond, info = '') => { console.log((cond ? 'OK  ' : 'FAIL'), name, cond ? '' : JSON.stringify(info)); if (!cond) fails.push(name); };
const last = () => calls[calls.length - 1];
const url = c => c && c.body.reply_markup && c.body.reply_markup.inline_keyboard[0][0].url;

calls = []; let r = await post(upd('/start'));
check('/start: one photo with the welcome and a Play button (English for an English user)', r.status === 200 && calls.length === 1 && last().method === 'sendPhoto' && last().tokOk && /Welcome to FLEECE/.test(last().body.caption) && /fleece_tg_1280x720\.png$/.test(last().body.photo) && last().body.chat_id === 555, calls);
check('the button opens the Mini App with startapp=s_bot (a plain /start)', url(last()) === 'https://t.me/HoldorTDBot/play?startapp=s_bot', url(last()));
calls = []; await post(upd('/start s_x', { lang: 'ka' }));
check('a deep link carries its payload into the Mini App (s_x) and a Georgian user gets Georgian', url(last()) === 'https://t.me/HoldorTDBot/play?startapp=s_x' && /კეთილი იყოს/.test(last().body.caption) && /თამაში უფასოა/.test(last().body.reply_markup.inline_keyboard[0][0].text), last());
calls = []; await post(upd('/start d_ab12cd34')); const d1 = url(last()); calls = []; await post(upd('/start r_0011aabb')); const d2 = url(last());
check('a duel code and an invitation code survive the same way', d1.endsWith('startapp=d_ab12cd34') && d2.endsWith('startapp=r_0011aabb'), [d1, d2]);
calls = []; await post(upd('/start <script>'));
check('a payload with odd characters becomes s_bot (nothing unsafe in the link)', url(last()).endsWith('startapp=s_bot'), url(last()));
calls = []; await post(upd('/play@HoldorTDBot'));
check('/play (also with @bot) answers like /start', last().method === 'sendPhoto' && url(last()).endsWith('startapp=s_bot'));
calls = []; await post(upd('/help'));
check('/help: a short how-to as text, with the same Play button', last().method === 'sendMessage' && /How to play/.test(last().body.text) && url(last()).endsWith('startapp=s_bot'));
calls = []; await post(upd('/start', { type: 'group' })); await post(upd('hello there'));
check('a group chat and a plain message get no answer', calls.length === 0, calls);
calls = []; r = await post(upd('/start'), 'wrong');
check('an update without the webhook secret is refused (401) and nothing is sent', r.status === 401 && calls.length === 0);
photoFails = true; calls = []; r = await post(upd('/start'));
check('if Telegram cannot fetch the picture, the welcome goes as text', r.status === 200 && calls.map(c => c.method).join() === 'sendPhoto,sendMessage' && /Welcome/.test(last().body.text), calls.map(c => c.method));
photoFails = false; tgDown = true; r = await post(upd('/start'));
check('Telegram down: the update still answers 200 (no retry storm)', r.status === 200 && r.body.ok === true);
tgDown = false;
check('botCommand: only private chats, only the three commands', botCommand({ text: '/start', chat: { type: 'private' } }).cmd === 'start' && botCommand({ text: '/shop', chat: { type: 'private' } }) === null && botCommand({ text: '/start', chat: { type: 'supergroup' } }) === null && botCommand(null) === null);
// the schedule's digests (backend v28)
const dpost = async (b) => { const r = await handle(new Request('http://fn/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })); return { status: r.status, body: await r.json() }; };
calls = []; r = await dpost({ op: 'digest', kind: 'day', code: 'wrong' });
check('a digest without the right code is refused (403) and nothing is posted', r.status === 403 && calls.length === 0);
calls = []; r = await dpost({ op: 'digest', kind: 'day', code: 'dig-1' });
check('the day digest goes to both channels as plain text, the database\'s own text', r.status === 200 && calls.length === 2 && calls[0].body.chat_id === '@holdor_news' && /Arya — 41/.test(calls[0].body.text) && calls[1].body.chat_id === '@holdor_ge' && !calls[0].body.parse_mode && calls[0].body.disable_web_page_preview === true, calls);
calls = []; r = await dpost({ op: 'digest', kind: 'war', code: 'dig-1' });
check('nothing to report (no realm fought): nothing is posted, the answer says why', calls.length === 0 && r.body.sent[0].skipped === 'no realm fought last week', r.body);
delete SECRETS.channel_ka; calls = [];   // a fresh handler: the secrets are cached for a minute
{ const h2 = makeHandler({ url: 'http://db', key: 'svc' }, f); await h2(new Request('http://fn/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'digest', kind: 'day', code: 'dig-1' }) })); }
check('a channel that is not set is skipped', calls.length === 1 && calls[0].body.chat_id === '@holdor_news');
r = await dpost({ op: 'digest', kind: 'other', code: 'dig-1' });
check('an unknown kind is refused', r.status === 400);
// the reminder (backend v29)
seen = []; calls = []; await post(upd('/start s_yt1', { lang: 'ka' }));
check('/start notes the person for the reminder (id, language, payload)', seen.length === 1 && seen[0].tg === 555 && seen[0].lang === 'ka' && seen[0].start === 's_yt1', seen);
seen = []; await post(upd('/help')); await post(upd('hello'));
check('/help notes too; a plain message does not', seen.length === 1);
DUE = [{ tg: 101, lang: 'en' }, { tg: 102, lang: 'ka' }, { tg: 777, lang: 'en' }, { tg: 888, lang: 'en' }]; calls = []; reminded = [];
r = await dpost({ op: 'remind', code: 'wrong' });
check('the reminder without the code is refused (403)', r.status === 403 && calls.length === 0);
r = await dpost({ op: 'remind', code: 'dig-1' });
const sentTo = calls.filter(c => c.method === 'sendMessage').map(c => c.body.chat_id);
check('one message to each person due, in his language, with a Play button (startapp=s_remind)', sentTo.join() === '101,102,777,888' && /Golden Fleece is still up for grabs/.test(calls[0].body.text) && /ოქროს საწმისი ჯერ ისევ/.test(calls[1].body.text) && url(calls[0]).endsWith('startapp=s_remind'), calls.map(c => c.body.text));
check('sent ones are marked; a blocked bot is marked blocked; a busy Telegram is left for the next hour', JSON.stringify(reminded) === JSON.stringify([{ tg: 101, blocked: false }, { tg: 102, blocked: false }, { tg: 777, blocked: true }]) && r.body.sent === 2 && r.body.blocked === 1 && r.body.failed === 1, [reminded, r.body]);
// the invitation gift news (backend v30)
RDUE = [{ tg: 201, lang: 'en', friends: [11], names: ['Bob'] }, { tg: 202, lang: 'ka', friends: [12, 13], names: ['Dee', 'Ed'] },
        { tg: 203, lang: 'en', friends: [1, 2, 3, 4, 5, 6, 7], names: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }, { tg: 777, lang: 'en', friends: [14], names: ['Fay'] }, { tg: 888, lang: 'en', friends: [15], names: ['Gus'] }];
calls = [];
r = await dpost({ op: 'refgift', code: 'nope' });
check('the gift news without the code is refused (403)', r.status === 403 && calls.length === 0);
r = await dpost({ op: 'refgift', code: 'dig-1' });
const gm = calls.filter(c => c.method === 'sendMessage');
check('one message per inviter naming the friends, in his language, with a Play button (startapp=s_refgift)', gm.map(c => c.body.chat_id).join() === '201,202,203,777,888' && /Your friend Bob has joined FLEECE/.test(gm[0].body.text) && /მეგობრები Dee, Ed FLEECE-ში შემოვიდნენ/.test(gm[1].body.text) && url(gm[0]).endsWith('startapp=s_refgift'), gm.map(c => c.body.text));
check('at most five names, then …', /a, b, c, d, e, …/.test(gm[2].body.text) && !/\bf\b/.test(gm[2].body.text.split('.')[0]), gm[2].body.text);
check('sent and blocked ones are marked with their friends; a busy Telegram is left for the next hour', JSON.stringify(rnote) === JSON.stringify([{ tg: 201, friends: [11], blocked: false }, { tg: 202, friends: [12, 13], blocked: false }, { tg: 203, friends: [1, 2, 3, 4, 5, 6, 7], blocked: false }, { tg: 777, friends: [14], blocked: true }]) && r.body.sent === 3 && r.body.blocked === 1 && r.body.failed === 1, [rnote, r.body]);
// ---- the FLEECE Stars shop (backend g4): op hg_invoice and the webhook's routing by payload ----
const TOKU = '6f0c2a9e-1b7d-4c3e-9a51-0d2e8f4b7c11', OID = '0b1c2d3e-4f50-4617-8899-aabbccddeeff', TDID = '11111111-2222-4333-8444-555555555555';
RPC.hg_shop_create = b => b.token !== TOKU ? { error: 'auth' } : b.sku === 'aura_ember' ? { error: 'owned' } : { id: OID, sku: b.sku, title: 'Spark trail', description: 'Sparks follow your hero as he runs. A look only: it changes no number in the game.', stars: 40 };
RPC.hg_pay_precheck = b => b.id === OID ? { ok: true } : { ok: false, why: 'unknown order' };
RPC.pay_precheck = { ok: true }; RPC.hg_pay_confirm = { ok: true, sku: 'trail_sparks' }; RPC.pay_confirm = { ok: true }; RPC.pay_refund = { ok: true };
RPC.hg_pay_refund = b => b.charge === 'hg_ch' ? { ok: true } : { ok: false, why: 'unknown' };
rpcs = []; calls = []; r = await dpost({ op: 'hg_invoice', token: TOKU });
check('hg_invoice without a sku: 400, nothing asked', r.status === 400 && rpcs.length === 0 && calls.length === 0, r);
r = await dpost({ op: 'hg_invoice', token: 'not-a-uuid', sku: 'trail_sparks' });
check('hg_invoice with a malformed token or sku: 400, nothing asked', r.status === 400 && (await dpost({ op: 'hg_invoice', token: TOKU, sku: 'Bad Sku!' })).status === 400 && rpcs.length === 0);
r = await dpost({ op: 'hg_invoice', token: TOKU, sku: 'trail_sparks', stars: 1, title: 'free' });
const inv = calls.filter(c => c.method === 'createInvoiceLink');
check('hg_invoice: hg_shop_create with the token and sku only (no client price)', rpcs.length === 1 && rpcs[0].fn === 'hg_shop_create' && JSON.stringify(rpcs[0].body) === JSON.stringify({ token: TOKU, sku: 'trail_sparks' }), rpcs);
check('the invoice: the server\'s title, description and price in Stars (XTR), payload hg:<order id>', inv.length === 1 && inv[0].body.title === 'Spark trail' && /A look only/.test(inv[0].body.description)
      && inv[0].body.currency === 'XTR' && inv[0].body.prices.length === 1 && inv[0].body.prices[0].amount === 40 && inv[0].body.payload === 'hg:' + OID && inv[0].tokOk, inv);
check('the answer: ok, the link, the order id, the price', r.status === 200 && r.body.ok === true && r.body.link === 'https://t.me/$test_hg:' + OID && r.body.id === OID && r.body.stars === 40, r.body);
rpcs = []; calls = []; r = await dpost({ op: 'hg_invoice', token: TOKU, sku: 'aura_ember' });
check('an owned look: 400 {error:owned}, no invoice made', r.status === 400 && r.body.error === 'owned' && calls.length === 0, r);
r = await dpost({ op: 'hg_invoice', token: '7a1d3b0f-2c8e-4d4f-8b62-1e3f905c8d22', sku: 'trail_sparks' });
check('an unknown session: 401 {error:auth}', r.status === 401 && r.body.error === 'auth', r);
dbDown = true; r = await dpost({ op: 'hg_invoice', token: TOKU, sku: 'trail_sparks' }); dbDown = false;
check('the database unreachable: 503, no invoice', r.status === 503 && !calls.some(c => c.method === 'createInvoiceLink'), r);
const pcq = (payload, amount = 40) => ({ update_id: 9001, pre_checkout_query: { id: 'pcq1', from: { id: 555 }, currency: 'XTR', total_amount: amount, invoice_payload: payload } });
rpcs = []; calls = []; r = await post(pcq('hg:' + OID));
check('pre_checkout of a FLEECE order → hg_pay_precheck with the bare order id; Telegram told ok', rpcs.map(x => x.fn).join() === 'hg_pay_precheck' && rpcs[0].body.id === OID && rpcs[0].body.tg === 555 && rpcs[0].body.stars === 40 && rpcs[0].body.currency === 'XTR'
      && last().method === 'answerPreCheckoutQuery' && last().body.ok === true && last().body.pre_checkout_query_id === 'pcq1', [rpcs, last()]);
rpcs = []; calls = []; await post(pcq('hg:' + TDID));
check('pre_checkout of an unknown FLEECE order → Telegram told no, with the reason', last().method === 'answerPreCheckoutQuery' && last().body.ok === false && last().body.error_message === 'unknown order', last());
rpcs = []; calls = []; await post(pcq(TDID, 50));
check('pre_checkout of a TD order (a bare uuid) → pay_precheck as before, the payload untouched', rpcs.map(x => x.fn).join() === 'pay_precheck' && rpcs[0].body.id === TDID && last().body.ok === true, rpcs);
check('pre_checkout without the webhook secret: 401, nothing asked', (await post(pcq('hg:' + OID), 'nope')).status === 401);
const paid = (payload, charge) => ({ update_id: 9002, message: { message_id: 2, chat: { id: 555, type: 'private' }, from: { id: 555 }, successful_payment: { currency: 'XTR', total_amount: 40, invoice_payload: payload, telegram_payment_charge_id: charge } } });
rpcs = []; r = await post(paid('hg:' + OID, 'hg_ch'));
check('successful_payment of a FLEECE order → hg_pay_confirm (bare id, payer, Stars, charge)', r.status === 200 && rpcs.map(x => x.fn).join() === 'hg_pay_confirm'
      && JSON.stringify(rpcs[0].body) === JSON.stringify({ id: OID, tg: 555, stars: 40, currency: 'XTR', charge: 'hg_ch' }), rpcs);
rpcs = []; await post(paid(TDID, 'td_ch'));
check('successful_payment of a TD order → pay_confirm as before', rpcs.map(x => x.fn).join() === 'pay_confirm' && rpcs[0].body.id === TDID && rpcs[0].body.charge === 'td_ch', rpcs);
dbDown = true; r = await post(paid('hg:' + OID, 'hg_ch')); dbDown = false;
check('the database down at confirm: 503, so Telegram retries (the confirm is idempotent)', r.status === 503, r);
const refd = (payload, charge) => ({ update_id: 9003, message: { message_id: 3, chat: { id: 555, type: 'private' }, from: { id: 555 }, refunded_payment: Object.assign({ currency: 'XTR', total_amount: 40, telegram_payment_charge_id: charge }, payload === undefined ? {} : { invoice_payload: payload }) } });
rpcs = []; await post(refd('hg:' + OID, 'hg_ch'));
check('refunded_payment of a FLEECE order → hg_pay_refund only', rpcs.map(x => x.fn).join() === 'hg_pay_refund' && rpcs[0].body.charge === 'hg_ch', rpcs);
rpcs = []; await post(refd(TDID, 'td_ch'));
check('refunded_payment of a TD order → pay_refund only, as before', rpcs.map(x => x.fn).join() === 'pay_refund' && rpcs[0].body.charge === 'td_ch', rpcs);
rpcs = []; await post(refd(undefined, 'hg_ch')); const r1 = rpcs.map(x => x.fn).join(); rpcs = []; await post(refd(undefined, 'td_ch'));
check('a refund without a payload: FLEECE\'s own charge first; an unknown one goes on to pay_refund', r1 === 'hg_pay_refund' && rpcs.map(x => x.fn).join() === 'hg_pay_refund,pay_refund', [r1, rpcs]);
const flat = JSON.stringify(calls);
check('the token never appears in what is sent', !flat.includes(TOKEN));
console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'all bot checks OK'); process.exit(fails.length ? 1 : 0);
