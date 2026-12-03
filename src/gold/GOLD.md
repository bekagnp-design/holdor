# Heavy Gold — module contract

The core game is `src/gold/index.tpl.html`, owned by the integrator. Modules are `src/gold/js/NN_name.js`, one plain script each, and
talk to the core only through `window.G`. `python3 src/build_gold.py [out]` inlines every module, sorted by name, into one HTML file
(default `beta/index.html`). Each module is wrapped in a try/catch, so a module that throws shows in `#err` and the game still runs.
The tests are `tests/gold/t_*.js` (Playwright, `GOLD_HTML` = the built file; Chromium at `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`).
In a test, route `/telegram\.org|supabase\.co/` to abort unless the test mocks it. `t_gold.js` must stay ALL OK.

## The game (rules the owner chose, 2026-11-23)
- 8 heroes: you and 7 bots. Bots are always labelled "bot" and are never counted as players.
- The map is 4000×4000. A round is 150 s.
- Coins appear one a second, worth 8, then 4 after 50 s, then 2 after 100 s.
- On contact the lighter hero robs the heavier one: 35% of the victim's carry, half to the thief, half spilled.
- 2 vaults move every 20 s. Standing 1.5 s in one banks your carry, and a hero in a vault cannot be robbed. Only banked gold scores.
- Gods: Hermes (dash), Thor (thunder: richer rivals in reach spill), Loki (vanish + decoy), Amirani (chains: unrobbable 3 s).
- Gold is conserved: `G.total() === G.S.minted` at all times. A module that moves gold must keep that true (spill gold as coins, never delete it).

## UI rules (the owner, 2026-11-23: "too much text")
Every screen must read in one glance. These rules hold for the core and for every module.
- **Icons and numbers, not sentences.** A label is 1–3 words. No line explains a rule (the core's Rules screen does that, once).
  No breakdowns, no "why" lines, no repeated facts (the map number, the bots, the round length are not repeated on every screen).
- **One dominant primary button per screen** (`.pri`). Other actions are icon buttons.
- **Icon buttons** in the link rows (`#titleLinks` on the title, `#endLinks` on the end screen):
  `<button class="ib"><i>ICON</i><span>Word</span></button>`: one emoji or symbol, one word under it, ≥ 52 px. `.ib.on` = a toggle that is on.
  No `.sec` text buttons in those rows. A module may add a dot or a small number badge to its icon.
- **Toasts** ≤ 6 words and start with the number or an icon: `+12 from Ares`, `−20 · Odin robbed you`, `🏦 +40`, `⚡ −8 · Thor`,
  `Vaults move · 3 s`, `Halving · a coin is worth 4`, `20 s left · bank it or lose it`, `No richer rival near`.
- **The end screen**: `#eRank` (#2 of 8), `#eGold` (🏦 banked, big), `#eLines` (three tiles: robs, stolen, unbanked, and the winner line).
  A module adds at most **one short line** to `#endExtra` (e.g. `Week #3 · 240 🪙`, an XP bar), or an icon to `#endLinks`.
- **Server state** in one short line: `Offline · saved on this phone`, never a paragraph.
- **A module's own screen** (boards, ladder, chat, card, online lobby): a 1–2 word title, the rows (flag, name, number), one primary
  button or Close, at most one short hint line.
- **HUD**: `#hTL` 💰 carry / 🏦 banked; `#hTC` the clock, the coin's worth (`.coin`) and `½ in N s`; `#hTR` the top 4; `#sk` the god's
  sign (a canvas) with the seconds left while it recharges. A HUD chip says at most 2 words.
- Core elements: `#gdesc` (the picked god's one line), `#help` (the Rules screen) opened by `#helpB` (the last icon of `#titleLinks`),
  `#endLinks` (the core's `#share` "Invite" and `#change` "God" icons; modules may append), `.coin`, `.tiles` / `.tile`, `.ib`.
  The first 3 rounds show two tips (`hg_tips` in localStorage), later rounds none.

## Design (the owner, 2026-11-28: "a refined, super modern iPhone look")
- **Font:** `var(--f)` (SF Pro on Apple, Inter / Roboto / system-ui elsewhere). No serif anywhere (no Georgia), canvas text too
  (`-apple-system, system-ui, sans-serif`). Weights: 400 body, 500-600 labels, 700-800 titles and numbers. Numbers are tabular.
- **Colours (tokens on :root):** `--bg` #000, `--card` #1c1c1e, `--card2` #2c2c2e, `--fill` / `--fill2` (grey tints for controls),
  `--sep` hairlines, `--ink` #fff, `--muted` 60 % white, `--dim` 30 % white, `--gold` #f5c451 (the only accent), `--green`, `--red`,
  `--blue`. Never invent a new grey; never use the old beige ink.
- **Surfaces:** `.scr` is frosted black; cards are `--card` with radius `--r2` (16 px) and a 0.5 px inner highlight; HUD pieces,
  chips and toasts are glass (`--glass` + `backdrop-filter: var(--blur)`), pills radius 999 px.
- **Components (core CSS, reuse them):** `.pri` (the one gold primary), `.sec` (grey filled), `.ib` (icon tile),
  `.seg` (iOS segmented control: `<div class="seg"><button class="on">Week</button>…</div>`), `.list` (inset grouped list:
  rows ≥ 48 px, hairline separators inset 16 px, `.mine` row tinted gold), `.sheetH` (a sheet header: `<h2>` 28 px bold +
  `.xbtn` round close), `.chip` (glass pill), `.tile` (a stat tile), `.coin`.
- **Type scale:** large title 28-40 px / 700-800 / -0.02em; headline 17 px / 600; body 15-16 px / 400; caption 11-13 px / 500.
  Sentence case for labels; the primary button may stay upper case.
- **Motion:** `:active` scale .97; 150-250 ms transitions; nothing blinks.
- A module screen = `.scr` + `.sheetH` + its content as `.seg` / `.list` / tiles + at most one `.pri`. No borders drawn as boxes
  (use fills and hairlines), no text shadows on UI (only over the game canvas), no emoji as decoration beyond one per control.

## window.G
- State: `G.S` (round state: `t, ps[], me, coins[], vaults[], minted, over`; a hero has `name, god, bot, x, y, carry, bank, robs, lost, cd, imm, inv`),
  `G.god` (the picked god), `G.GODS` (`{n, c, sk, d, cd}` by key), `G.WORLD`, `G.ROUND`, `G.HALVE_T`, `G.BANK_T`, `G.ROB`, `G.BOTS`, `G.W` / `G.H` (viewport).
- Calls: `G.start(god)`, `G.step(n)` (n fixed 1/60 s steps, for tests), `G.useSkill(p)`, `G.toast(text, ms)`, `G.haptic(kind)`, `G.sym(ctx, god, x, y, size)`,
  `G.radius(p)`, `G.dist(a, b)`, `G.nearestVault(p)`, `G.fx({kind:'ring'|'text', x, y, r|s, c, life})`, `G.total()`, `G.rnd()`, `G.$(id)`, `G.showErr(msg)`, `G.TG` (Telegram.WebApp or null).
- `G.profile = { name, country }`: the profile module fills it in; `country` is an ISO 3166-1 alpha-2 code.
- `G.beforePlay = () => false` holds PLAY back (the profile module uses it until a name and a country are chosen).
- Events, `G.on(event, fn)`:
  - `start(S)`, `step(dt)` (every fixed step), `pickup(p, coin)`, `rob(thief, victim, take, loss)`, `bank(p, amount)`, `skill(p)`;
  - `end(S, res)`, where `res = {rank, of, bank, god, robs, lost, carry, minted, best}`;
  - `draw(ctx, k, ox, oy)`: world drawing; world→screen is `x*k + ox`;
  - `under(ctx, k, ox, oy)`: the same, drawn after the ground and vaults but before coins and heroes (ground light, shadows);
  - `hud(S)` (10 times a second during a round), `title()` (the title screen shows again).
- Modifiers, `G.addMod(name, (p, value) => newValue)`:
  - per hero: `speed`, `cd` (skill cooldown s), `dash` (s), `thorR` (radius), `thorShare`, `lokiT` (s), `chainT` (s), `rob` (the share a victim loses), `bankT` (s);
  - legends: `hasteT` (Dali, s), `outlawT` (Robin Hood, s), `leapD` (Sun Wukong, units), `webR` / `webT` (Anansi), `foxT` (Kitsune, s), `judgeT` (Anubis, s), `strikeShare` (Perun); Koroglu uses `dash`;
  - `coinValue` (p = null; the worth of the next coin);
  - `view` (p = me; camera scale).
- Slots, empty `<div>`s you may fill:
  - title screen: `#titleExtra` (above PLAY), `#titleLinks` (below PLAY: put `.sec` buttons there);
  - end screen: `#endExtra` (one short line per module) and `#endLinks` (icon buttons);
  - HUD: `#hudExtra` (an absolutely positioned layer; give your element `pointer-events:auto` only if it is tapped).
- Screens: a module that needs a full screen adds its own `<div class="scr">` to `document.body` and toggles `.on`. Use the core classes
  `.pri` (one per screen), `.sec`, `.small`, `.big`, `.lines`. The UI is English, every target is ≥ 44 px, and the palette is dark with gold `#e8b84a`.

## Server (Supabase, `backend/holdor_g1.sql`)
- Project URL: `https://acimxvnupgpronpohheb.supabase.co`. Publishable key: `sb_publishable_IdiZ6FC3GwAEZ8AkBeBg0g_doDtulMB`.
- Call a function with `POST {url}/rest/v1/rpc/{name}`, headers `apikey` and `Authorization: Bearer {key}`, a JSON body.
- Login: the existing `tg_login(init_data text) → {token, tg_id, ...}`, with `init_data` = `Telegram.WebApp.initData`. Without Telegram the game is offline: everything local, and the boards say "Open in Telegram".
- New functions:
  - `hg_profile_get(token uuid) → {name, country}`, or `{}` when there is no profile yet.
  - `hg_profile_set(token uuid, name text, country text) → {ok:true, name, country}`, or `{error: 'bad_name'|'name_taken'|'bad_country'}`.
    The name is 3–16 characters: letters (any script), digits, space, `_` or `-`. It is unique ignoring case.
  - `hg_round_submit(token uuid, r jsonb) → {ok:true, week:{total, best, rounds, rank}}`, or `{error:'too_fast'|'bad_round'|'no_profile'}`.
    `r = {god, banked, rank, heroes, robs, lost, minted, day}`. The server refuses:
    - a round less than 140 s after the same player's previous one, or a 101st round within 24 h;
    - heroes other than 8;
    - minted above 812 (1218 with day 'freya' on a UTC Friday);
    - banked outside 0..minted, or banked × rank > minted.
    Names are NFKC-normalised, with no invisible fillers, no Latin mixed with Cyrillic or Greek, and no word from `chat_words`. The country must be in the ISO list.
  - `hg_board(token uuid, scope text) → {scope, since, players:[{name, country, total, best, rounds, mine}], me:{rank, total, best, rounds} | null,
    countries:[{country, players, rounds, gold}], totals:{players, rounds}}`.
    `scope` is `'week'` (since Monday 00:00 UTC), `'last'` (the previous full week, Monday to Monday UTC, with `until`) or `'all'`. The list holds the top 20 players by total banked, and every country. The token may be null, giving `me` = null.
- The owner's request: the title screen shows LAST WEEK'S CHAMPIONS, the top 3 players big, each with the flag next to the name. It falls back to "THIS WEEK SO FAR", and shows nothing when there are no rounds.
- Never show a Telegram id. Every number shown is real server data or the player's own save; nothing is invented.

## Ownership
| Module | Files |
|---|---|
| core | `src/gold/index.tpl.html`, `src/build_gold.py`, `tests/gold/t_gold.js` (integrator) |
| backend | `backend/holdor_g1.sql`, `backend/test/g1_test.py` |
| net + profile + boards | `src/gold/js/10_net.js`, `src/gold/js/20_profile.js`, `src/gold/js/30_board.js`, `tests/gold/t_profile.js`, `tests/gold/t_board.js` |
| day god | `src/gold/js/40_daygod.js`, `tests/gold/t_daygod.js` |
| training | `src/gold/js/50_training.js`, `tests/gold/t_training.js` |
| sound + minimap | `src/gold/js/60_sfx.js`, `src/gold/js/70_minimap.js`, `tests/gold/t_sfx_minimap.js` |

## Wave 5 (the owner's answers, 2026-11-23)
The owner chose:
- a share card with Telegram Stories;
- the daily map (done in the core: `G.mapNo`, `G.setMap(n)`; `res.map` in the `end` event);
- a country ladder with weekly duels;
- world and country chat;
- a champion's crown in the game and on the boards;
- online play over Supabase Realtime, with PLAY ONLINE matching players automatically;
- Telegram login only;
- bot notifications later, not now.

### Server (`backend/holdor_g2.sql`, additive on top of g1; the same session and token rules)
- **Chat:**
  - `hg_chat_send(token uuid, channel text, body text) → {ok:true, msg}`, or `{error:'auth'|'no_profile'|'bad_channel'|'too_long'|'empty'|'rate'}`.
  - `channel` is `'world'` or `'c:XX'`, and XX must be the caller's own profile country.
  - The body is trimmed, 1–200 characters, with control characters removed.
  - Rate limit: 10 messages a minute and 1 per 2 s per player, serialised with an advisory lock.
  - `hg_chat_list(token uuid, channel text, since bigint default 0) → {msgs:[{id, name, country, body, at, mine, crown}]}`: the last 50 with id > since, oldest first.
    The caller's blocked names are hidden. A country channel can only be read by its own members.
  - `hg_chat_block(token uuid, name text) → {ok}`, and `hg_chat_report(token uuid, id bigint) → {ok}`. A message with 3 or more reports from different players is hidden for everyone.
- **Country ladder:** weekly duels, Monday 00:00 UTC to Monday.
  - **The ladder** is a persistent order of countries.
  - **Joining:** a country enters at the bottom the first week one of its players banks a round.
  - **Pairs:** each week the countries are paired by position. Weeks alternate, counted from Monday 2026-11-23 (ISO week 48, even): on even weeks the pairs are (1-2) (3-4)…; on odd weeks (2-3) (4-5)…, and position 1 rests.
    So a country meets the one above it one week and the one below it the next. It cannot reach #1 without beating #1.
  - **Score** = gold banked that week by the country's real players ÷ max(5, active real members). Bots count as members but never add gold. Shown and stored at 2 decimals; the winner is decided on exact values.
  - **Winner:** the higher score wins. If they tie, the higher position stays. The winner takes the higher of the two positions.
  - **Rollover:** the week closes lazily: the first `hg_ladder` call after Monday 00:00 UTC closes every pending week, under an advisory lock, and stores the results.
  - `hg_ladder(token uuid) → {iso_week, week_start, week_end, ladder:[{pos, country, real, bots, score, rounds, opp, opp_score, side}], mine:{country, pos, opp, score, opp_score, ends_at} | null, last:[{week, a, b, a_score, b_score, winner}]}`.
    - `side` is `'up'`, `'down'` or `'rest'`.
    - `bots` = the filler members shown with the country: `max(0, 5 - real)`, named `bot1`…`botN` by the client. They count as members but never as gold.
- **Crowns:**
  - The champion is last week's #1 player (the `'last'` board).
  - `hg_board` rows gain `crown: true` for him. `hg_profile_get` gains `crown: true` when the caller is the champion.
  - `hg_ladder` marks pos 1 as the champion country.
- **Share card:**
  - `hg_card_put(token uuid, png text) → {id, url}`, or `{error:'auth'|'too_big'|'rate'|'bad_png'}`.
    `png` is base64 PNG data, at most 400 KB decoded, and must start with the PNG signature. Limit: 6 an hour per player.
  - The Edge Function `hg-card` (in `backend/edge/hg-card/index.ts`): `GET /functions/v1/hg-card?id=<uuid>` returns `image/png` (cache 1 day, 404 when missing).
    It reads with the service role from the table `hg_cards(id uuid, tg_id, png bytea, at)`. A card lives 1 day; a player keeps the images of his newest 3; all cards together stay under 50 MB (a put past that answers 'rate'); the PNG frame (IHDR first, IEND last) is checked.
    `url` is that public function URL. Telegram's `shareToStory(url, {text, widget_link})` needs a public https image.
- **Online:** no tables. The game uses Supabase Realtime broadcast and presence channels with the publishable key (public channels).
  Results still go through `hg_round_submit`, with `r.mode = 'online'` and `r.map`; the server ignores keys it does not know.

### Client modules (wave 5)
| Module | Files |
|---|---|
| chat | `src/gold/js/35_chat.js`, `tests/gold/t_chat.js` |
| ladder + crowns | `src/gold/js/36_ladder.js`, `tests/gold/t_ladder.js`; may also change `src/gold/js/30_board.js` (crowns in rows, the podium) |
| share card | `src/gold/js/80_card.js`, `tests/gold/t_card.js` |
| online | `src/gold/js/90_online.js`, `tests/gold/t_online.js`; may change the core `src/gold/index.tpl.html` only to add hooks for remote heroes (documented in this file) |
| backend | `backend/holdor_g2.sql`, `backend/test/g2_test.py`, `backend/edge/hg-card/index.ts` |

### Online hooks (the core, for `90_online.js`)
Solo play is unchanged: `G.start(god)` with no second argument builds the same round as before, and `t_gold.js` passes as it is.
- **`G.start(god, o)`**, with `o = {seats, client, map}`, starts an online round.
  - `seats` = `[{u, name, god, flag, me}]`: the real players first. The hero id is the seat index. The rest are filled with the same 7 bots as in solo (`BOTN`, `GK[(i+1)%4]`).
  - A hero gets `p.u` (the player's id in the room), `p.flag` (an emoji) and `p.net` (true for every real player who is not me).
  - `map` is the host's map number, for this round only (`G.setMap` is not touched). Spawns and vaults come from it, so every page starts alike.
  - `client: true` sets `S.client`, and `S.online` is set either way.
- **On a client (`S.client`)** the core step:
  - still runs the clock, the halving and 20-second toasts, the hero's own movement, and the push-apart between the hero and the others (no `contact()`), then emits `step`;
  - does **not** mint coins, move vaults, run bots or decoys, pick up coins, bank, rob, or end the round. The module brings all of that from the host's state and ends the round with **`G.finish()`**;
  - a client gets no start coins and has `S.minted = 0` until the first state.
- **`useSkill(me)` on a client** sets the cooldown and the local feel: Hermes's dash moves him, Loki's `inv` and Amirani's `imm` show at once, and a ring is drawn. It emits `skill`, and the module sends the press to the host, which runs the real skill.
- **The host** runs the core as in solo. Remote heroes (`p.net`) are not moved by the core (the module places them from their inputs). A touch with a remote hero counts **`NET_REACH` = 12** units farther than the bodies' edge, because a remote position is a little old. The push itself starts only at the edge, as in solo.
- **A new event:** `thunder(thor, victim, loss)`, once for each rival that Thor's strike hits.
- **`end` / `res`:** in an online round `res` also has `mode: 'online'` and `players` (the real players).
  - The end lines name a winner as "(bot)" only when he is a bot, and say "N other players and M bots".
  - The winner's name and the HUD board names are HTML-escaped (`esc`), because online names come from other players.
  - The HUD board marks bots "(bot)" in an online round and shows the players' flags.
- **Drawing:** a hero's label is `flag + name`, then `· bot` for a bot or `· <p.tag>` (the module sets `p.tag = 'left'` for a player who has gone).
- **Also on `G`:** `finish`, `NET_REACH`, `VAULT_MOVE`, `VAULT_WARN`, `COIN_T`.

### Online play (`90_online.js`, over Supabase Realtime)
- **The socket:**
  - The URL is `wss://acimxvnupgpronpohheb.supabase.co/realtime/v1/websocket?apikey=<publishable key>&vsn=1.0.0`. `G.online.url` (or `window.HG_ONLINE_URL`) overrides it for tests.
  - It speaks Phoenix JSON (`topic, event, payload, ref, join_ref`): `phx_join` with `config {broadcast:{self:false, ack:false}, presence:{enabled, key}, postgres_changes:[], private:false}`, broadcast, presence track, and a heartbeat on `phoenix` every 20 s.
  - It reconnects after 1, 2, 5 and 10 s, then rejoins every channel and tracks again.
  - `phx_error` / `phx_close` count only for the channel's current join ref (Phoenix closes the old join of a duplicate with the old ref); a channel then rejoins once, 1.5 s later.
  - It is opened only after PLAY ONLINE is tapped and closed after the round.
- **The channels:**
  - `hg-lobby`: presence. Only the host of a forming room tracks there, with `{r: code, n, o: 1, e: deadline}`.
  - `hg-r-<code>`: the room. Presence holds one key per player, `0|1 + time36 + uid`, with the meta `{u, n, c, g}`. Broadcasts: `room` (the countdown), `go` (the seats), `s` (the state), `hold`, `mv`.
  - `hg-u-<code>-<uid>`: a player's own inputs (`i`). Only the host joins it, so an input costs 2 messages instead of N.
- **The host** is the lowest key that is not passed over. It changes only when the host leaves the presence or is silent (no `room` message for 4.5 s while waiting, no state for 2.5 s during play).
  - Messages carry `{hk, ep}`. A newer epoch wins; in the same epoch the lower key wins. A host that hears a newer one steps down to a client.
  - The next host goes on from its last state. Its coins come from the coin map, and every carry, bank and `minted` from the same message, so the gold stays conserved. If a lost message opened a gap, the missing gold is kept as one coin, never invented.
- **The state** goes out 4 times a second: `{t, mi, vn, p: [[id, x, y, vx, vy, carry, bank, robs, lost, best, imm, inv, bankT, flags]], v, d, e, ca/cr | cf, seats, map, fin}`.
  - Coins go as deltas, with a full list every 8th state.
  - The events: `r` robbery, `b` bank, `k` skill, `t` thunder, `m` Thor missed, `l` lightning.
  - Clients draw the others 0.3 s in the past. A client's own coin pickups hide at once, and their gold counts in his carry until the host decides, so `G.total() === G.S.minted` holds on a client too.
- **Inputs** are `{sq, x, y, vx, vy, sk, m}`: 5 a second while moving (4 a second with 6 or more players) and 1 a second standing still.
  - `m` holds the player's own numbers (his day god and his training) for the host's `cd`, `thorR`, `thorShare`, `lokiT`, `chainT`, `rob`, `bankT`, clamped there to the legal range for his god:
    `cd` 0.595–1 × the god's, `thorR` 170–195.5, `thorShare` 0.25–0.28, `lokiT` and `chainT` 3–3.45, `rob` 0.3185–0.5, `bankT` 0.6375–1.5 (the day god's ×0.7 / ×0.5 / 0.5 with training's ±15 %).
  - `sk` is the player's running count of skill presses. The host plays one skill each time it grows; a new host adopts it from the first input it hears, so no press is replayed after a hand-over.
  - The host clamps the positions to the map and caps the move: a budget that fills at 1100 units a second up to 1200 (about the fastest legal hero, Hermes's dash on Sol's day with training), so a console edit cannot teleport a hero.
- **The round submit:** `G.net.rpc` is wrapped so that `hg_round_submit` for a round that ended online carries `r.mode = 'online'` and `r.map`.
- **The UI:**
  - PLAY ONLINE is a gold-edged `.sec`, first in `#titleLinks`, shown only when `G.net.on` inside Telegram. PLAY stays the one primary button. In a short landscape window it shares one row with the other title links.
  - PLAY ONLINE keeps PLAY's profile gate: a name and a country, and no name the server refused (`G.profileUI.needFix`).
  - Robbery and thunder toasts from the host's events name a bot "(bot)".
  - The wait screen `#hgOn` shows the countdown, the players (flag and name, YOU) and "N bots fill the empty seats". INVITE A FRIEND is the primary button; Start now (the host, 2 or more players) and Leave are secondary.
  - INVITE A FRIEND opens `t.me/share/url` with `https://t.me/HoldorTDBot/play?startapp=room_<code>` and holds the room 45 s longer (90 s at most).
  - The HUD chip `#onChip`, bottom left, says "ONLINE · N players" (or "waiting for the host…").
  - After an online round PLAY AGAIN becomes PLAY ONLINE AGAIN.
- **The Free plan:** 200 connections, 100 messages a second, 2 M messages a month, 5 presence calls per client per 30 s, 20 presence messages a second.
  - With N real players a round costs about 4N + 10(N−1) messages a second: 18 for 2 players, 46 for 4, and about 88 for 8 with the slower inputs.
  - A round of 2 costs about 2,700 messages, so 2 M a month is about 740 such rounds.
  - A player alone sends nothing during the round.

## The owner's decisions, 2026-11-28 (legends + home screen)
- **Legends (option B):** every country gets a legend from its own mythology or folklore; the player's own country's legend is
  free, the others unlock with levels. Only mythology and folk heroes nobody worships today (no deities of living religions).
  Each legend: a portrait, a 2-line original story, one skill born from the myth and fitted to the robbery rules.
- **Art style:** Georgian cloisonné enamel (მინანქარი): gold outlines, jewel colours on black. **Drawn in code by Claude**
  (vector / canvas, $0), replaceable by AI art later if the game takes off.
- **Home screen:** the chosen hero big in the centre (swipe or ‹ › to change), name + skill + level under it, PLAY (+ PLAY ONLINE),
  an iOS tab bar at the bottom (Home, Boards, Chat, Ladder, Profile). Replaces the 2×2 god grid and the icon row.
- **The game is FLEECE** (2026-12-03, shortened from FLEECE of 2026-11-28; "Heavy Gold" is taken on itch.io by a game with the same weight idea). Brand kit and the first
  posts: `docs/marketing/fleece/`. Channels first: Telegram channels, TikTok / Reels / Shorts, Georgian Facebook / Instagram.
- **Greed multiplier (the owner's pick, inspired by Aviator's cash-out tension, with no money involved):** gold you carry gains
  ×0.1 per second unbanked, up to ×3; banking locks in carry × multiplier as **score**; being robbed resets the multiplier to ×1.
  Gold itself stays conserved (`G.total() === minted`); only the score is multiplied. The server needs a g3 change: the score cap
  becomes minted × 3 (and banked × rank ≤ minted × 3). Until g3 is applied the client sends the plain gold.

## The heroes page and the meaning of levels (the owner, 2026-12-03)
- **`src/gold/js/45_heroes.js`** (+ `tests/gold/t_heroes.js`): the sheet `#hgHero` (`.scr` + `.sheetH`: the name, the land's flag
  (the own country's only, else two + "+N"; "Your legend"), ✕). Ways in: the 44 px **"Lv N ›" capsule** under the home medallion
  (`#hgStLv`, a pulsing gold dot when a gift waits; at Lv 10 "the Golden ›"), a tap on the medallion or the name, a long press or a double
  tap on a picker card, the lock tile. Picker cards get a gold dot when that hero has a gift to pick (`.trn-pend`, 50_training.js).
- The sheet, top to bottom (portrait): ‹ medallion (the level looks) · "Lv N" + XP bar (MAX at 10) · "🎁 N gifts" pill (scrolls to the gifts) ›;
  **the skill video** (one scene per hero, 2.8-4 s each, `G.heroes.scene(g) → {T, cast}`; a ghost of the HUD skill button bottom right is
  tapped at the cast moment and refills its cooldown; the canvas backing store follows `clientWidth × min(3, DPR)`), its caption (skill word,
  ⏱ cooldown chip, one line without the repeated skill word); **the level road** card: "170 XP → Lv 6 · Gold ring at Lv 7", Lv 1..10 (each
  done level shows its gift as "Reach +5%", pending ones "Pick", the next level its two choices from `G.train.upcoming(g)`, the four looks
  drawn in their nodes at Lv 3/5/7/10, greyed until reached; edge fade mask), the trained numbers "Reach 179 · Strike 26%"; the gifts to pick;
  a two-line story (muted; hidden below 720 px and in landscape). A locked hero: "🔒 N rounds", no road but "Play N more rounds to unlock" +
  a bar, the button "Locked". Landscape: the video (caption on the picture) left, the rest right, a 44 px header. ‹ ›, a swipe or a tab bar
  tab; switching slides the video and medallion in (220 ms; none under `prefers-reduced-motion`, which also freezes the sweep and sparks).
- **Levels show:** Lv 3 an aura, Lv 5 sparks behind the moving hero, Lv 7 a gold enamel ring, Lv 10 a crown on the disc's top edge and
  "the Golden". Drawn for the human hero only (`G.on('draw')`, the level read once per round); the core lifts the hero's "You" and gold
  labels above the crown through the mod **`lift`** (px; 0 for everyone else). On the home medallion: an overlay canvas `#hgStFx` (looks +
  a shine sweep), drawn only while the bare home screen shows (any other `.scr.on` stops it) and, at Lv 1-2, only during the sweep.
- **Training (`50_training.js`):** every legend has two gifts of his own (Dali hasteT/speed, Robin outlawT/cd, Koroğlu dash/cd, Wukong
  leapD/cd, Anansi webR/webT, Kitsune foxT/cd, Anubis judgeT/cd, Perun strikeShare/cd), plus `bank` / `purse`; same rules (3 takes,
  ±15 %, the human hero only). The save keeps the order of the gifts (`r.h`). Hooks: `G.train.history(g)`, `G.train.pick(g, id)`,
  `G.train.order(g)`, `G.train.upcoming(g)`.
- **Online (`90_online.js`):** a remote hero sends his legend number too (hasteT, outlawT, leapD, webR/webT, foxT, judgeT, strikeShare,
  dash), and the host clamps each to its legal range (base .. +15 %, the strike +12 %; dash per god: Hermes 0.3-0.345, Koroğlu 0.5-0.575).
- Test hooks: `G.heroes = { open, close, shift, list, locked, level, looks, scene, frameAt, frames, drawn, god, on, playing, sparks, COS, STORY, medal }`.

## v8: the Stars shop (cosmetics only; 2026-12-03)
- **Server (`backend/holdor_g4.sql`, additive; test `backend/test/g4_test.py`):** the catalogue `hg_shop_items` (8 looks: 3 auras,
  3 trails, a gold name frame, an enamel medallion; 25–150 Stars; the server is the only price source), `hg_orders` (pending → paid |
  failed | orphan | refunded, the charge id unique), `hg_owned` (one row per look, `equipped`, one per kind).
  - App (anon): `hg_shop(token) → {items:[{sku, kind, title, description, stars}], owned:[sku], equipped:[sku]}`;
    `hg_shop_equip(token, sku, wear) → {ok, equipped} | {error:'auth'|'not_owned'}`.
  - Service role only: `hg_shop_create(token, sku) → {id, sku, title, description, stars} | {error:'auth'|'bad_item'|'owned'|'too_many'}`,
    `hg_pay_precheck`, `hg_pay_confirm` (idempotent on the charge id), `hg_pay_refund` (the look leaves `hg_owned`).
  - The TD's `pay_*` of `holdor_v9.sql` are untouched.
- **Edge Function `stars`:** `POST {op:'hg_invoice', token, sku} → {ok, link, id, sku, stars}` (the invoice payload is `'hg:' + order id`);
  the webhook sends `hg:` payloads to `hg_pay_*`, every other payload to `pay_*` as before.
- **Client (`src/gold/js/95_shop.js`, test `tests/gold/t_shop.js`):** a 🛍 Shop row in Me, the sheet `#hgShop` (cards with canvas
  previews, "⭐ 50" / Equip / Equipped), buying with `Telegram.WebApp.openInvoice` inside Telegram only. The worn looks are drawn on the
  player's own hero (`G.on('draw')`) and on the home overlay `#hgShopFx`; they never touch `G.S`, `G.rnd` or a modifier. `G.shop` = test hooks.

## Light and motion on the menu pages (the owner, 2026-12-03: "polish every detail: lighting and animations")
- **`src/gold/js/12_menufx.js`** (+ `tests/gold/t_menufx.js`), decor only: every layer is `pointer-events:none`, behind the content; no id,
  text or layout box changes (the test compares every core box and scroll with its CSS on and off at 6 window sizes).
- `#mfxBg` (fixed, z 9) shows while `#title`, `#onlineScr`, `#meScr` or `#help` is the page (`html.mfx-on`); those four drop their own
  frosted backdrop then, and the frozen game canvas `#c` is `visibility:hidden` under it (`G.menufx.on` is true then: the draw owner may
  skip redrawing it). Inside: light pools (a 1/6-scale canvas, 10 fps), gold dust (≤ 28 sprite motes, 24 fps; the big soft ones only in
  the upper half), a vignette, and a halo at the home medallion (`#stCv`: a breathing glow + 9 soft CSS rays, a masked
  `repeating-conic-gradient` in `--mfx-rgb`, turned by the compositor) or the Online picture. A hero change only swaps the colour
  variable; the halo is placed on resize / scroll / a ResizeObserver on the pages' children, never by polling. The loop stops in a
  round, when the page is hidden, or under any other `.scr.on` (`html.mfx-paused` pauses the CSS motion too).
- PLAY is the dominant button (core CSS in `index.tpl.html`, the owner: "PLAY in the middle and bigger"): 68 px tall (62 / 58 on shorter
  upright phones, 62 / 54 sideways), 24 px letter-spaced word; on a ≤ 600 px upright window `#title` keeps 92 px clear at the bottom so the
  tab bar's raised disc never sits over PLAY. Where the disc's glow would still touch PLAY, `html.mfx-tight` turns its ring off.
- The picker's selected card has an inset glow only (the `#gods` scroller clipped the old outer blur into a dark square box).
- A hero change spins the medallion (`#stCv`, `#hgStFx`) in with a flash (300 ms). FLEECE glints; PLAY / PLAY AGAIN / PLAY ONLINE get a
  light sweep (`::after`) and a press flash (`::before`). The tab bar: a light slides to the current tab (`#titleLinks::before`,
  `--mfx-ix`), the Play disc breathes (`::after`) and pulses (`::before`); its old box-shadow animation is off.
- Pages rise in (220 ms), Me rows stagger, Rules captions fade. End screen: rank and gold pop in; the gold counts up on an overlay
  (`#eGold.mfx-counting::after`, `data-mfx-v`): `#eGold`'s own text is the final number from the first moment, `#eRank` is never
  touched. A top-3 finish throws ≤ 32 small coins in from the sides on `#mfxBurst` (a canvas inside `#end`, z −1), 240 ms after the page
  rose, ~1.2 s, a soft flash instead of a ring; coins over the rank and the gold fade to 12 %.
- A round that starts from PLAY / PLAY AGAIN / PLAY ONLINE / the disc opens with a soft gold light growing from the tapped button
  (`#mfxIris`, z 9 under the HUD, 300 ms, transform + opacity only).
- `prefers-reduced-motion`: the light stays, every motion stops. Hooks: `G.menufx = { on, running, frames, bursting, bursts, tight, still, curTab, motes, sync }`.
- Rule for animations: no overshoot past scale 1 on anything a test measures; no infinite transform on a tapped button (pseudo-elements only).

## In-round light and motion (the owner, 2026-12-03: "lighting and animations ... in the game too")
- **`src/gold/js/15_gamefx.js`** (+ `tests/gold/t_gamefx.js`): draw only, through `under` and `draw`; no rule, number, timer or gold
  changes, no `G.rnd()` (looks use `Math.random`), nothing written into game objects. Big glows are gradient sprites cached at their exact
  device size and blitted unscaled (about 4x cheaper than gradient fills or upscaled bitmaps on a CPU rasteriser; sizes stay fixed while a
  glow lives, LRU past 20 MB); no shadowBlur, no filters; at most 240 particles and 48 bursts; nothing runs while hidden or after the round.
- Under (so names and numbers stay on top): vault rim light (breathes, flares on a bank, brightens while you bank), the rotating ring
  before vaults move, your bank arc glowing and thickening as it fills (progress from `mod('bankT')`, like the core's arc), the greed
  heat (gold → deep orange, a white-hot rim past ×2.4; rivals only from ×2: worth robbing), speed streaks, and every light flash.
- Over: coin glints, pickup sparks and one "+N" counter above your name that adds up through a spill (re-pops, fades 0.4 s after the
  last coin), the bank (a ring, coins flying from you into the vault centre), the robbery (coins flying to the thief; to the spot where
  a vanished thief stood, never following him; a ≤ 4 px / 150 ms canvas shake when it is you), each skill's rings / bolts / web / column,
  embers past ×1.9, chain and outlaw glows. The core's floating texts scale-pop and rise eased (no pop under reduced motion).
- DOM: `#hgVig` (a warm centre, darker edges), `#hgTint` (`.on.red|gold|blue` flash) and `#hgDanger` (the screen edge toward the nearest
  lighter rival within 250 units pulses faintly red; not in a vault, not while chained or vanished yourself, not for a vanished rival) are the first children
  of `#hud`, pointer-events none. HUD: the ×N chip heats (gold → deep orange-gold with a white-hot glow; red stays for threat) and pulses,
  carry and score bounce when they grow, the clock ticks red in the last 10 s (`#hTC.hgHot`), `#sk` breathes when ready through
  `::after` / `::before` only (the button never moves).
- `prefers-reduced-motion`: no shake, no flying coins, no embers, sparks fade in place, the vault ring stands and pulses, no CSS pulses;
  the light stays.
- Test hooks: `G.gamefx = { CF, parts, flying, bursts, texts, pk, danger, follows(p), moving, drawn, shake, reduced, MAXP, MAXB, heatRgb }`
  (`CF` switches the layers off for profiling).

## Friends (the owner, 2026-12-03: "add friends so I can invite, keep it simple; also show whether a player is active")
- **Server (`backend/holdor_g6.sql`, additive on g1 + g3, independent of g2 / g4 / g5; test `backend/test/g6_test.py`):** tables
  `hg_friend_codes` (one random 8-sign code per player, a-z / 2-9 without i l o 0 1, never derived from the Telegram id), `hg_friends`
  (a friendship = two rows sharing one opaque uuid `fid`; cap 100 per player), `hg_seen` (the heartbeat: `at`, `in_round`),
  `hg_friend_tries` (the add rate limit: 30 an hour, at most 10 wrong codes), `hg_friend_blocks` (a removal lasts: the removed one cannot
  re-add with the remover's code). RLS on, no table rights, security definer + `search_path = public, pg_temp`.
  - `hg_friend_code(token, renew default false) → {code} | {error:'auth'|'no_profile'|'rate'}`; `renew` = a new code at most once per 10 min
    (every old link dies; the player's removal blocks are lifted, so his new link can re-invite anyone).
  - `hg_friend_add(token, code, peek default false) → {ok, friend:{fid, name, country, flag}, already?} | {ok, peek, already, friend:{name, country,
    flag, god}} | {error:'auth'|'no_profile'|'bad_code'|'self'|'full'|'rate'}`: `peek` only says whose code it is (allowed without a profile;
    counts towards the limit). Mutual at once, idempotent, the code may carry its `f_` prefix, any case; a code whose owner removed the caller
    answers `bad_code`. Advisory locks 7106 (player) and 7107 (the pair, lower id first).
  - `hg_friend_remove(token, fid) → {ok, removed}` (both rows + a block remover → removed; a stranger's or malformed fid removes nothing).
  - `hg_seen(token, playing default false) → {ok, saved}`: written at most once per 50 s, or per 3 s when `playing` changed.
  - `hg_friends(token) → {friends:[{fid, name, country, flag, god, status, ago_min, best_week}], max:100}`. `status`: `playing` (seen < 2 min
    with a round running and no round submitted since that beat), `online` (seen < 2 min), then by the newer of the beat and the last round:
    `today` (< 24 h), `week` (< 7 d), `away`. `ago_min`: whole minutes under an hour, rounded to 15 after; null past 7 days. `god` = the
    last round's hero; `best_week` = the best round score since Monday 00:00 UTC. Order: online, playing, today, week, away, recent first.
- **Client (`src/gold/js/67_friends.js`, test `tests/gold/t_friends.js`; no core edit):** on the 🌐 Online page (`#onlineScr`) under
  PLAY ONLINE: `#frBox` = a "Friends · N online" header with **＋ Add friends** (`#frAdd`, a compact `.sec`) and `#frList` (`.list`, its own scroll):
  an avatar disc (the last god's colour and sign; a letter before any round), flag + name, a status dot and word (green Online, gold
  Playing, grey "2 h ago" / "3 d ago" / "Away"). Empty: "No friends yet". Outside Telegram: "Open in Telegram" and nothing is sent.
  The module adds `frOn` to `#onlineScr`: a short upright window shrinks `#onCv` and hides `.onTag`; a low landscape window becomes a grid
  (PLAY ONLINE left, friends right). The page never scrolls, only the list; nothing under the tab bar or its raised disc.
  - **Add friends** opens Telegram's share sheet: `https://t.me/share/url?url=` + `https://t.me/HoldorTDBot/play?startapp=f_<code>` and one
    short line (copied when `openTelegramLink` is missing). A player without a profile gets the profile sheet first. The button waits
    (disabled) while the code loads. A long press = a new code (`renew`): "🔗 New invite link · old ones stopped".
  - **The link:** start_param `f_<code>` is kept in localStorage `hg_fr_pend` (7 days) until the server answers; after login the app peeks
    and shows the invite in `#frSheet` ("<flag> <name> · Invites you", **ADD FRIEND** `.pri`, ✕ drops it). ADD adds and toasts
    "🤝 <name> added"; without a profile it opens the profile sheet first and adds on the `profile` event. Already friends: "Already
    friends"; bad / dead code: "Invite link not valid"; own link: nothing. Once per launch (sessionStorage `hg_fr_sp`).
    `90_online.js` / `65_hook.js` read only `room_<code>`: no collision.
  - **A friend's sheet `#frSheet`** (z-index 29: it covers the tab bar, ✕ closes it; a tap or a long press on a row): avatar, status,
    "🏆 N this week"; a Playing friend: "In a round now" and no button; for an Online friend **PLAY TOGETHER** (`.pri`): `G.online.play(<new 6-sign room code>)` + `G.online.invite()` inside the tap (the room also joins
    `G.hook.friendRooms`); the hint "Pick <name> in Telegram" says the truth (an app cannot message him). "Remove friend" asks a second tap.
  - **Refresh:** `hg_friends` when the Online page opens and 30 s after the last answer while it is open. **Heartbeat:** `hg_seen` at login,
    every 60 s while visible and active (`Telegram.WebApp.isActive !== false`: a minimised app is not Online), when the app comes back
    (`visibilitychange`, Telegram `activated`), at a round's start / end (≥ 12 s apart).
  - Test hooks `G.friends = { state, list, refresh, beat, code, renew, add, remove, together, open, close, shareUrl, status, startCode, invite,
    pending, paint }`;
    `window.HG_FRIENDS_MS` / `HG_SEEN_MS` shorten the periods in tests.

## v9: the Golden Hero and the streak gift (server-backed; 2026-12-03)
- **Server (`backend/holdor_g5.sql`, additive on g1..g4; test `backend/test/g5_test.py`):**
  - The Golden Hero of a week (Monday 00:00 – Monday 00:00 UTC) = the best single-round score (`coalesce(hg_rounds.score, banked)`)
    of the PREVIOUS full week; a tie goes to the earlier round. **The score is the client's claim** (g3 bounds it, it cannot prove
    it): a round at the theoretical maximum (`banked >= minted`) never counts (`hg_gold_best`), and the owner voids a forged round by
    deleting it from `hg_rounds` (the trigger `hg_rounds_golden` forgets that week's cached row; the next call names the runner-up).
    Cached lazily in `hg_golden_weeks` (one row per closed week), filled only from one minute after Monday 00:00 UTC.
  - `hg_golden(token) → {week, until, hero:{name, flag, country, god, score} | null, mine, me_best_this_week, leader_this_week:{name, flag, score} | null}`
    (null token: mine false; never a Telegram id).
  - Two gift looks, `active = false` (never sold; `stars` = 1 is only the column's nominal value, never a price):
    `crown_golden` (kind `crown`, new) — no `hg_owned` row: `hg_shop` reports it in items (sold false), owned and equipped for the current
    holder while his week lasts, `hg_shop_equip` answers ok for it; `trail_laurel` (kind `trail`) — the 7-day streak gift.
  - `hg_streak(token) → {days, claimed, can_claim}` (days = consecutive UTC days ending today or yesterday with a round);
    `hg_streak_claim(token) → {ok, sku:'trail_laurel', days} | {error:'auth'|'not_yet'|'claimed'}`, once per player: an `hg_orders` row with
    status `gift` (new; no charge id) + the `hg_owned` row. g4's revenue view counts `paid` only and the refund view `orphan` only, so a
    gift is never revenue and never refundable; precheck / confirm refuse a non-pending order. Re-running g4 after g5: re-run g5 after it.
- **Client (`src/gold/js/66_golden.js`, test `tests/gold/t_golden.js`):** the chip `#gdChip` (👑, a "GOLDEN HERO" caption over
  "<flag> <name>" or "You") beside the day-god chip in the same row (65_hook's `#hkRow`, `G.hook.row()`), so it adds no row and never
  moves PLAY; a narrow row hides the name (👑 + caption), the narrowest (≤ 330 px upright, ≤ 520 px sideways) shows a 44 px 👑 alone;
  only with a hero whose week still runs. The sheet `#gdSheet` (the hero and his score, this week's leader, my best, "Best round this
  week wins the crown · ends in N d" from the server's `until`). When I am the hero (`G.golden.mine()`: mine and until > now): a
  laurel-gold wreath on my hero's upper rim, open at the top (never over the Lv 10 crown or the labels), in rounds (`G.on('draw')`, my
  hero only, on my screen only: other players do not see it) and on the home medallion (`#gdFx`, under the ‹ › buttons). Streak: 65_hook's
  🔥 chip shows the server's UTC days online (`G.hook.setServer(days, {claimed})`; its tap says "(UTC)" and the gift, a 🎁 badge at 6+
  days while unclaimed); offline it keeps the last server answer (`hg_streak_srv`), the local count only if the server never answered; at 7 days a
  "🎁 Streak gift · Claim" row in Me (`#gdClaim`) and the shop's laurel card ("🔥 N/7" → "🎁 Claim"); once owned, the card shows a
  "Gift" tag and Equip (95_shop.js: `GIFT`, `trail_laurel` in `LOOKS`, laurel-leaf particles). `G.golden = { load, claim, open, close,
  state, crown, drawn, paint, mine, streak }`.
