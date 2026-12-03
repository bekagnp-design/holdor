// Telegram Stars for HOLDOR (game v1.0.60, backend v9) and the bot's own messages, now for FLEECE (2026-12-03). One Supabase Edge Function, four jobs:
//   POST {op:'invoice', token, seat, sku}  the app asks for an invoice link (the server records the order, Telegram makes the link)
//   POST <Telegram update>                 pre_checkout_query → "may I take the Stars?", successful_payment → credit, refunded_payment → take back
//   GET  ?setup=<one-time code>            points the bot's webhook at this function (the code lives in app_secrets and is deleted after use)
//   POST <Telegram update: /start /play /help in a private chat>   the welcome: the banner, two lines in the player's language
//        (Georgian for `ka`, English otherwise) and a ▶ Play button that opens the Mini App and carries the deep-link payload
//        (`t.me/HoldorTDBot?start=s_x` → `startapp=s_x`, so the source / duel / invitation code survives). Nothing is stored.
//   POST {op:'digest', kind:'day'|'war', code}  the schedule (pg_cron, backend v28) asks for the channel posts: the text is the database's
//        own (bot_digest), sent as plain text to the channels set in app_secrets (channel_en / channel_ka); the code is app_secrets digest_code.
//   POST {op:'remind', code}  (backend v29) the hourly schedule: ONE message, with a ▶ Play button, to each person who pressed /start
//        24–72 hours ago and never opened the game; whoever blocked the bot is marked and never written to again. /start notes the
//        person (bot_seen) for this; nothing else is kept.
//   POST {op:'refgift', code}  (backend v30) the hourly schedule: ONE message to each inviter whose friends (joined by his link) have
//        cleared the stages, naming them, with a ▶ Play button; the friends are marked so the same news never comes twice.
//   POST {op:'hg_invoice', token, sku}  (FLEECE, backend g4) the Stars shop: the server records the order (hg_shop_create: the
//        title, description and price are the server's), Telegram makes the link; the invoice payload is 'hg:' + the order id,
//        so the webhook below sends FLEECE payments to hg_pay_precheck / hg_pay_confirm / hg_pay_refund and every other payload
//        (a bare uuid: the tower defense's seats) to pay_* exactly as before. Cosmetics only: nothing bought changes a number.
// Money never moves here: every decision is a SQL function (pay_*) that only the service key may call. The bot token is read from
// app_secrets per request and is never logged or returned; error text is scrubbed of it.
const BOT = 'HoldorTDBot';
const ART = 'https://bekagnp-design.github.io/holdor/docs/marketing/fleece/fleece_tg_1280x720.png';
// FLEECE (2026-12-03): the bot speaks for the arena game now (the tower defense is an archive)
const TXT = {
  en: { gift: n => '🎁 Your friend' + (n.length > 1 ? 's ' : ' ') + n.join(', ') + (n.length > 1 ? ' have' : ' has') + ' joined FLEECE.\n\nRob them before they rob you.', remind: '🐏 The Golden Fleece is still up for grabs.\n\nOne round takes two minutes.', start: '🐏 Welcome to FLEECE!\n\nGrab gold. The lighter one robs the heavier one. Bank it in a vault before they catch you.\n\n2-minute rounds · legends of every country · your country vs the world.',
        help: '🐏 How to play\n\n1. Drag to move and grab gold coins.\n2. The longer you carry gold, the more it counts: up to ×3.\n3. Stand in a vault to bank it. Only banked gold counts.\n4. Lighter than a rival (green ring)? Touch to rob. Heavier (red ring)? Run.\n5. Tap the round button: your legend\'s power.', play: '▶ Play free' },
  ka: { gift: n => '🎁 შენი ' + (n.length > 1 ? 'მეგობრები ' : 'მეგობარი ') + n.join(', ') + ' FLEECE-ში ' + (n.length > 1 ? 'შემოვიდნენ' : 'შემოვიდა') + '.\n\nგაძარცვე, სანამ ისინი გაგძარცვავენ.', remind: '🐏 ოქროს საწმისი ჯერ ისევ შენ გელოდება.\n\nერთი რაუნდი ორი წუთია.', start: '🐏 კეთილი იყოს შენი მობრძანება FLEECE-ში!\n\nშეაგროვე ოქრო. მსუბუქი ძარცვავს მძიმეს. შეინახე სალაროში, სანამ დაგეწევიან.\n\n2-წუთიანი რაუნდები · ყველა ქვეყნის ლეგენდები · შენი ქვეყანა მსოფლიოს წინააღმდეგ.',
        help: '🐏 როგორ ვითამაშო\n\n1. გაასრიალე თითი და შეაგროვე ოქროს მონეტები.\n2. რაც დიდხანს ატარებ ოქროს, მით მეტი ღირს: ×3-მდე.\n3. დადექი სალაროში და შეინახე. ითვლება მხოლოდ შენახული ოქრო.\n4. მეტოქეზე მსუბუქი ხარ (მწვანე რგოლი)? შეეხე და გაძარცვე. მძიმე ხარ (წითელი რგოლი)? გაიქეცი.\n5. მრგვალი ღილაკი შენი ლეგენდის ძალაა.', play: '▶ თამაში უფასოა' } };
const GAME_URL = 'https://bekagnp-design.github.io/holdor/?v=fleece1';
const BRAND = { name: 'FLEECE',
  en: { short: 'Grab gold. Rob the heavy. Bank it before they catch you. 2-minute rounds, legends of every country.',
        long: '🐏 FLEECE\n\nThe lighter one robs the heavier one.\n\n💰 Grab gold: the longer you hold it, the more it counts (up to ×3)\n🏦 Bank it in a vault before someone fleeces you\n⚡ 12 legends: Thor, Hermes, Loki, Amirani, Robin Hood, Sun Wukong…\n🌍 Your country vs the world, every week\n\n2-minute rounds. Free to play. Tap PLAY.' },
  ka: { short: 'შეაგროვე ოქრო, გაძარცვე მძიმე, შეინახე სანამ დაგეწევიან. 2-წუთიანი რაუნდები, ყველა ქვეყნის ლეგენდები.',
        long: '🐏 FLEECE\n\nმსუბუქი ძარცვავს მძიმეს.\n\n💰 შეაგროვე ოქრო: რაც დიდხანს ატარებ, მით მეტი ღირს (×3-მდე)\n🏦 შეინახე სალაროში, სანამ ვინმე გაგძარცვავს\n⚡ 12 ლეგენდა: ამირანი, დალი, თორი, ჰერმესი, ლოკი, რობინ ჰუდი…\n🇬🇪 შენი ქვეყანა მსოფლიოს წინააღმდეგ, ყოველ კვირას\n\n2-წუთიანი რაუნდები. უფასოა. დააჭირე PLAY-ს.' } };
// a command in a private chat: which one, the payload to carry into the Mini App, the language
export function botCommand(m) {
  if (!m || typeof m.text !== 'string' || !m.chat || m.chat.type !== 'private') return null;
  const c = /^\/(start|play|help)(?:@\w+)?(?:\s+(\S+))?\s*$/.exec(m.text.trim());
  if (!c) return null;
  const arg = c[2] || '';
  const lang = /^ka/i.test((m.from && m.from.language_code) || '') ? 'ka' : 'en';
  return { cmd: c[1], start: /^[A-Za-z0-9_-]{1,64}$/.test(arg) ? arg : 's_bot', lang };
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const reply = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Rpc extends Error { constructor(m, status) { super(m); this.status = status; } }

export function makeHandler(env, f = fetch) {
  const tgBase = env.tgBase || 'https://api.telegram.org';
  const cache = new Map();
  async function rpc(fn, args) {
    let r;
    try { r = await f(env.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: env.key, Authorization: 'Bearer ' + env.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) }); }
    catch (e) { throw new Rpc('database unreachable', 503); }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not json */ }
    if (!r.ok) throw new Rpc((j && (j.message || j.error)) || ('rpc ' + r.status), r.status);
    return j;
  }
  async function secret(k) {
    const c = cache.get(k); if (c && Date.now() - c.t < 60000) return c.v;
    const v = await rpc('pay_secret', { k }); cache.set(k, { v, t: Date.now() }); return v;
  }
  async function tg(method, body) {
    const tok = await secret('bot_token');
    if (!tok || /^PASTE/.test(tok)) throw new Error('the bot token is not set');
    let r, j;
    try { r = await f(tgBase + '/bot' + tok + '/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); j = await r.json(); }
    catch (e) { throw new Error('telegram unreachable'); }
    if (!j || !j.ok) throw new Error('telegram: ' + String((j && j.description) || r.status).split(tok).join('***'));
    return j.result;
  }
  const HG = 'hg:', isHg = p => typeof p === 'string' && p.startsWith(HG);   // a FLEECE order's invoice payload
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const bad = e => e instanceof Rpc && e.status >= 400 && e.status < 500;   // the order is wrong: no use retrying
  const clean = e => String((e && e.message) || e).slice(0, 160);

  return async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    try {
      if (req.method === 'GET') {
        const code = url.searchParams.get('setup');
        if (!code) return reply({ ok: true, name: 'holdor-stars' });
        const want = await secret('setup_code');
        if (!want || code !== want) return reply({ ok: false, error: 'no' }, 403);
        const hook = await secret('webhook_secret');
        await tg('setWebhook', { url: env.url + '/functions/v1/stars', secret_token: hook, allowed_updates: ['pre_checkout_query', 'message'] });
        await rpc('pay_setup_done'); cache.delete('setup_code');
        return reply({ ok: true, webhook: 'set' });
      }
      if (req.method !== 'POST') return reply({ error: 'method' }, 405);
      let b; try { b = await req.json(); } catch (e) { return reply({ error: 'bad body' }, 400); }
      if (!b || typeof b !== 'object') return reply({ error: 'bad body' }, 400);

      // ---- the bot's own name, descriptions and menu button (FLEECE, 2026-12-03); the same code as the schedule ----
      if (b.op === 'brand') {
        const want = await secret('digest_code');
        if (!want || typeof b.code !== 'string' || b.code !== want) return reply({ ok: false, error: 'no' }, 403);
        const done = [], step = async (m, body) => { try { await tg(m, body); done.push(m + (body.language_code ? ':' + body.language_code : '') + ':ok'); } catch (e) { done.push(m + ':' + clean(e)); } };
        await step('setMyName', { name: BRAND.name });
        for (const lang of ['', 'ka']) {
          const L = BRAND[lang || 'en'], lc = lang ? { language_code: lang } : {};
          await step('setMyShortDescription', Object.assign({ short_description: L.short }, lc));
          await step('setMyDescription', Object.assign({ description: L.long }, lc));
        }
        await step('setMyCommands', { commands: [{ command: 'play', description: 'Play FLEECE' }, { command: 'help', description: 'How to play' }] });
        await step('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Play', web_app: { url: GAME_URL } } });
        return reply({ ok: true, done });
      }

      // ---- the schedule: real results into the channels ----
      if (b.op === 'digest') {
        const want = await secret('digest_code');
        if (!want || typeof b.code !== 'string' || b.code !== want) return reply({ ok: false, error: 'no' }, 403);
        if (b.kind !== 'day' && b.kind !== 'war') return reply({ error: 'bad kind' }, 400);
        const sent = [];
        for (const lang of ['en', 'ka']) {
          const chat = await secret('channel_' + lang); if (!chat) continue;
          let d; try { d = await rpc('bot_digest', { kind: b.kind, lang }); } catch (e) { sent.push({ lang, error: clean(e) }); continue; }
          if (!d || !d.ok) { sent.push({ lang, skipped: (d && d.why) || 'nothing' }); continue; }
          try { await tg('sendMessage', { chat_id: chat, text: String(d.text).slice(0, 4000), disable_web_page_preview: true }); sent.push({ lang, ok: true }); }
          catch (e) { sent.push({ lang, error: clean(e) }); }
        }
        return reply({ ok: true, sent });
      }

      // ---- the schedule: one reminder to those who started the bot and never played ----
      if (b.op === 'remind') {
        const want = await secret('digest_code');
        if (!want || typeof b.code !== 'string' || b.code !== want) return reply({ ok: false, error: 'no' }, 403);
        const due = (await rpc('bot_remind_due', { lim: 50 })) || [];
        let sent = 0, blocked = 0, failed = 0;
        for (const d of due) {
          const t = TXT[d.lang === 'ka' ? 'ka' : 'en'];
          try { await tg('sendMessage', { chat_id: d.tg, text: t.remind, reply_markup: { inline_keyboard: [[{ text: t.play, url: 'https://t.me/' + BOT + '/play?startapp=s_remind' }]] } });
                await rpc('bot_reminded', { tg: d.tg, blocked: false }); sent++; }
          catch (e) {
            if (/blocked|deactivated|chat not found|403/i.test(String(e && e.message))) { await rpc('bot_reminded', { tg: d.tg, blocked: true }); blocked++; }
            else failed++;   // Telegram is busy: the next hour tries again
          }
        }
        return reply({ ok: true, due: due.length, sent, blocked, failed });
      }

      // ---- the schedule: tell an inviter that a friend's gift is ready (backend v30) ----
      if (b.op === 'refgift') {
        const want = await secret('digest_code');
        if (!want || typeof b.code !== 'string' || b.code !== want) return reply({ ok: false, error: 'no' }, 403);
        const due = (await rpc('bot_ref_due', { lim: 50 })) || [];
        let sent = 0, blocked = 0, failed = 0;
        for (const d of due) {
          const t = TXT[d.lang === 'ka' ? 'ka' : 'en'], names = (d.names || []).slice(0, 5).map(String);
          if ((d.names || []).length > 5) names.push('…');
          try { await tg('sendMessage', { chat_id: d.tg, text: t.gift(names), reply_markup: { inline_keyboard: [[{ text: t.play, url: 'https://t.me/' + BOT + '/play?startapp=s_refgift' }]] } });
                await rpc('bot_ref_notified', { tg: d.tg, friends: d.friends, blocked: false }); sent++; }
          catch (e) {
            // blocked, or never started the bot (Telegram does not let a bot write first): mark, so it is not tried every hour
            if (/blocked|deactivated|chat not found|initiate|403/i.test(String(e && e.message))) { await rpc('bot_ref_notified', { tg: d.tg, friends: d.friends, blocked: /blocked|deactivated/i.test(String(e && e.message)) }); blocked++; }
            else failed++;
          }
        }
        return reply({ ok: true, due: due.length, sent, blocked, failed });
      }

      // ---- the app: an invoice for one item on one seat ----
      if (b.op === 'invoice') {
        if (typeof b.token !== 'string' || typeof b.sku !== 'string' || !Number.isInteger(b.seat)) return reply({ error: 'bad request' }, 400);
        let it;
        try { it = await rpc('pay_create', { token: b.token, seat: b.seat, sku: b.sku }); }
        catch (e) { return bad(e) ? reply({ error: clean(e) }, 400) : reply({ error: 'the server is busy, try again' }, 503); }
        try {
          const link = await tg('createInvoiceLink', { title: String(it.title).slice(0, 32), description: String(it.description).slice(0, 255), payload: it.id, currency: 'XTR', prices: [{ label: String(it.title).slice(0, 32), amount: it.stars }] });
          return reply({ ok: true, link, id: it.id, stars: it.stars });
        } catch (e) { return reply({ error: 'Telegram could not make the invoice: ' + clean(e) }, 502); }
      }

      // ---- the app (FLEECE): an invoice for one look of the Stars shop (backend g4) ----
      if (b.op === 'hg_invoice') {
        if (typeof b.token !== 'string' || !UUID.test(b.token) || typeof b.sku !== 'string' || !/^[a-z][a-z0-9_]{1,31}$/.test(b.sku)) return reply({ error: 'bad request' }, 400);
        let it;
        try { it = await rpc('hg_shop_create', { token: b.token, sku: b.sku }); }
        catch (e) { return bad(e) ? reply({ error: clean(e) }, 400) : reply({ error: 'the server is busy, try again' }, 503); }
        if (!it || it.error || !it.id) return reply({ error: String((it && it.error) || 'no order') }, (it && it.error === 'auth') ? 401 : 400);
        try {
          const title = String(it.title).slice(0, 32);
          const link = await tg('createInvoiceLink', { title, description: String(it.description).slice(0, 255), payload: HG + it.id, currency: 'XTR', prices: [{ label: title, amount: it.stars }] });
          return reply({ ok: true, link, id: it.id, sku: it.sku, stars: it.stars });
        } catch (e) { return reply({ error: 'Telegram could not make the invoice: ' + clean(e) }, 502); }
      }

      // ---- Telegram ----
      if ('update_id' in b) {
        const hook = await secret('webhook_secret');
        if (!hook || req.headers.get('x-telegram-bot-api-secret-token') !== hook) return reply({ error: 'no' }, 401);
        const q = b.pre_checkout_query;
        if (q) {
          let r = { ok: false, why: 'unknown order' };
          try { r = isHg(q.invoice_payload) ? await rpc('hg_pay_precheck', { id: q.invoice_payload.slice(HG.length), tg: q.from && q.from.id, stars: q.total_amount, currency: q.currency })
                                            : await rpc('pay_precheck', { id: q.invoice_payload, tg: q.from && q.from.id, stars: q.total_amount, currency: q.currency }); }
          catch (e) { if (!bad(e)) return reply({ error: 'retry' }, 503); }
          await tg('answerPreCheckoutQuery', r && r.ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: String((r && r.why) || 'This order cannot be paid').slice(0, 200) });
          return reply({ ok: true });
        }
        const m = b.message;
        const cmd = botCommand(m);
        if (cmd) {   // the welcome never fails the update: Telegram must not retry a greeting
          try { await rpc('bot_seen', { tg: m.from && m.from.id, lang: cmd.lang, start: cmd.start }); } catch (e) { /* a note for the reminder: not worth failing for */ }
          const t = TXT[cmd.lang], kb = { inline_keyboard: [[{ text: t.play, url: 'https://t.me/' + BOT + '/play?startapp=' + cmd.start }]] };
          try {
            if (cmd.cmd === 'help') await tg('sendMessage', { chat_id: m.chat.id, text: t.help, reply_markup: kb });
            else {
              try { await tg('sendPhoto', { chat_id: m.chat.id, photo: ART, caption: t.start, reply_markup: kb }); }
              catch (e) { await tg('sendMessage', { chat_id: m.chat.id, text: t.start, reply_markup: kb }); }   // the picture could not be fetched
            }
          } catch (e) { /* the player blocked the bot, or Telegram is down: nothing to do */ }
          return reply({ ok: true });
        }
        if (m && m.successful_payment) {
          const p = m.successful_payment;
          try { if (isHg(p.invoice_payload)) await rpc('hg_pay_confirm', { id: p.invoice_payload.slice(HG.length), tg: m.from && m.from.id, stars: p.total_amount, currency: p.currency, charge: p.telegram_payment_charge_id });
                else await rpc('pay_confirm', { id: p.invoice_payload, tg: m.from && m.from.id, stars: p.total_amount, currency: p.currency, charge: p.telegram_payment_charge_id }); }
          catch (e) { if (!bad(e)) return reply({ error: 'retry' }, 503); }   // a wrong order is dropped; a database problem is retried by Telegram
          return reply({ ok: true });
        }
        if (m && m.refunded_payment) {
          const rp = m.refunded_payment, charge = rp.telegram_payment_charge_id;
          try {
            if (isHg(rp.invoice_payload)) await rpc('hg_pay_refund', { charge });
            else if (typeof rp.invoice_payload === 'string' && rp.invoice_payload) await rpc('pay_refund', { charge });
            else { const h = await rpc('hg_pay_refund', { charge }); if (!h || !h.ok) await rpc('pay_refund', { charge }); }   // no payload: FLEECE's own charges first, else the TD's
          }
          catch (e) { if (!bad(e)) return reply({ error: 'retry' }, 503); }
          return reply({ ok: true });
        }
        return reply({ ok: true });   // any other update is not ours
      }
      return reply({ error: 'bad request' }, 400);
    } catch (e) {
      return reply({ error: 'failed: ' + clean(e) }, 500);
    }
  };
}
