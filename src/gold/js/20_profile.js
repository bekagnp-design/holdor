/* Heavy Gold — profile (20_profile.js): the player's name and country (src/gold/GOLD.md).
   - G.beforePlay: PLAY opens the profile screen until a valid name and country exist (a gate set earlier is chained after it,
     a module loading later must chain this one: `const prev = G.beforePlay; G.beforePlay = () => mine() && (!prev || prev() !== false)`).
     After SAVE the screen closes and taps #play again, so every gate runs once more.
   - Name: 3–16 characters, letters (any script), digits, space, _ or -; prefilled from Telegram's first_name when there is one.
   - Country: every ISO 3166-1 alpha-2 code, its flag emoji (regional indicator letters) and English name, with a search field;
     Georgia is suggested at the top only when Telegram's language_code is 'ka'.
   - Saved to localStorage 'hg_profile' {name, country} and, online, to hg_profile_set. When the game comes online
     (G.on('net')), hg_profile_get first: a server profile wins; with none on the server, the local one is sent.
   - Fills G.profile (the same object) and emits G.emit('profile', G.profile). An icon button in #titleLinks edits it:
     .ib #hgMe = <i>flag</i><span>name</span> (👤 "You" with no profile; a red "!" badge when the server refused the name).
   - The screen (UI rules: no explanations; GOLD.md "Design": an iOS sheet): .sheetH "Profile" + the round ✕ (.xbtn #hgBack), one inset
     grouped card (.list) with the Name field and, once picked, the Country row (#hgSel: "Country · 🇬🇪 Georgia ›"), SAVE (the only .pri).
     A tap on the Country row opens an iOS search field (#hgSearch) over the countries as inset grouped rows (flag, name, a gold check on
     the pick); a pick folds them again.
     The name rule ("3–16 letters, digits, _ -") shows only as an error after a bad try.
   - Also public: G.COUNTRIES ([code, name] sorted by name), G.flag(code), G.countryName(code), G.profileUI {open, close, valid, sync}. */
(function () {
  const LS = 'hg_profile';
  const RAW = 'AD:Andorra|AE:United Arab Emirates|AF:Afghanistan|AG:Antigua and Barbuda|AI:Anguilla|AL:Albania|AM:Armenia|AO:Angola|AQ:Antarctica|' +
    'AR:Argentina|AS:American Samoa|AT:Austria|AU:Australia|AW:Aruba|AX:Åland Islands|AZ:Azerbaijan|BA:Bosnia and Herzegovina|BB:Barbados|' +
    'BD:Bangladesh|BE:Belgium|BF:Burkina Faso|BG:Bulgaria|BH:Bahrain|BI:Burundi|BJ:Benin|BL:Saint Barthélemy|BM:Bermuda|BN:Brunei|BO:Bolivia|' +
    'BQ:Caribbean Netherlands|BR:Brazil|BS:Bahamas|BT:Bhutan|BV:Bouvet Island|BW:Botswana|BY:Belarus|BZ:Belize|CA:Canada|CC:Cocos (Keeling) Islands|' +
    'CD:Congo (DRC)|CF:Central African Republic|CG:Congo (Republic)|CH:Switzerland|CI:Côte d’Ivoire|CK:Cook Islands|CL:Chile|CM:Cameroon|CN:China|' +
    'CO:Colombia|CR:Costa Rica|CU:Cuba|CV:Cape Verde|CW:Curaçao|CX:Christmas Island|CY:Cyprus|CZ:Czechia|DE:Germany|DJ:Djibouti|DK:Denmark|' +
    'DM:Dominica|DO:Dominican Republic|DZ:Algeria|EC:Ecuador|EE:Estonia|EG:Egypt|EH:Western Sahara|ER:Eritrea|ES:Spain|ET:Ethiopia|FI:Finland|' +
    'FJ:Fiji|FK:Falkland Islands|FM:Micronesia|FO:Faroe Islands|FR:France|GA:Gabon|GB:United Kingdom|GD:Grenada|GE:Georgia|GF:French Guiana|' +
    'GG:Guernsey|GH:Ghana|GI:Gibraltar|GL:Greenland|GM:Gambia|GN:Guinea|GP:Guadeloupe|GQ:Equatorial Guinea|GR:Greece|' +
    'GS:South Georgia and the South Sandwich Islands|GT:Guatemala|GU:Guam|GW:Guinea-Bissau|GY:Guyana|HK:Hong Kong|HM:Heard and McDonald Islands|' +
    'HN:Honduras|HR:Croatia|HT:Haiti|HU:Hungary|ID:Indonesia|IE:Ireland|IL:Israel|IM:Isle of Man|IN:India|IO:British Indian Ocean Territory|IQ:Iraq|' +
    'IR:Iran|IS:Iceland|IT:Italy|JE:Jersey|JM:Jamaica|JO:Jordan|JP:Japan|KE:Kenya|KG:Kyrgyzstan|KH:Cambodia|KI:Kiribati|KM:Comoros|' +
    'KN:Saint Kitts and Nevis|KP:North Korea|KR:South Korea|KW:Kuwait|KY:Cayman Islands|KZ:Kazakhstan|LA:Laos|LB:Lebanon|LC:Saint Lucia|' +
    'LI:Liechtenstein|LK:Sri Lanka|LR:Liberia|LS:Lesotho|LT:Lithuania|LU:Luxembourg|LV:Latvia|LY:Libya|MA:Morocco|MC:Monaco|MD:Moldova|' +
    'ME:Montenegro|MF:Saint Martin|MG:Madagascar|MH:Marshall Islands|MK:North Macedonia|ML:Mali|MM:Myanmar|MN:Mongolia|MO:Macao|' +
    'MP:Northern Mariana Islands|MQ:Martinique|MR:Mauritania|MS:Montserrat|MT:Malta|MU:Mauritius|MV:Maldives|MW:Malawi|MX:Mexico|MY:Malaysia|' +
    'MZ:Mozambique|NA:Namibia|NC:New Caledonia|NE:Niger|NF:Norfolk Island|NG:Nigeria|NI:Nicaragua|NL:Netherlands|NO:Norway|NP:Nepal|NR:Nauru|' +
    'NU:Niue|NZ:New Zealand|OM:Oman|PA:Panama|PE:Peru|PF:French Polynesia|PG:Papua New Guinea|PH:Philippines|PK:Pakistan|PL:Poland|' +
    'PM:Saint Pierre and Miquelon|PN:Pitcairn Islands|PR:Puerto Rico|PS:Palestine|PT:Portugal|PW:Palau|PY:Paraguay|QA:Qatar|RE:Réunion|' +
    'RO:Romania|RS:Serbia|RU:Russia|RW:Rwanda|SA:Saudi Arabia|SB:Solomon Islands|SC:Seychelles|SD:Sudan|SE:Sweden|SG:Singapore|SH:Saint Helena|' +
    'SI:Slovenia|SJ:Svalbard and Jan Mayen|SK:Slovakia|SL:Sierra Leone|SM:San Marino|SN:Senegal|SO:Somalia|SR:Suriname|SS:South Sudan|' +
    'ST:São Tomé and Príncipe|SV:El Salvador|SX:Sint Maarten|SY:Syria|SZ:Eswatini|TC:Turks and Caicos Islands|TD:Chad|' +
    'TF:French Southern Territories|TG:Togo|TH:Thailand|TJ:Tajikistan|TK:Tokelau|TL:Timor-Leste|TM:Turkmenistan|TN:Tunisia|TO:Tonga|' +
    'TR:Türkiye|TT:Trinidad and Tobago|TV:Tuvalu|TW:Taiwan|TZ:Tanzania|UA:Ukraine|UG:Uganda|UM:U.S. Outlying Islands|US:United States|' +
    'UY:Uruguay|UZ:Uzbekistan|VA:Vatican City|VC:Saint Vincent and the Grenadines|VE:Venezuela|VG:British Virgin Islands|' +
    'VI:U.S. Virgin Islands|VN:Vietnam|VU:Vanuatu|WF:Wallis and Futuna|WS:Samoa|YE:Yemen|YT:Mayotte|ZA:South Africa|ZM:Zambia|ZW:Zimbabwe';
  /* other names people search for */
  const ALIAS = { TR: 'turkey', CZ: 'czech republic', CI: 'ivory coast', SZ: 'swaziland', MM: 'burma', NL: 'holland', GB: 'uk great britain britain england scotland wales northern ireland',
    US: 'usa america united states of america', MK: 'macedonia', CV: 'cabo verde', TL: 'east timor', VA: 'holy see', CD: 'democratic republic kinshasa drc', CG: 'brazzaville',
    AE: 'uae emirates', RU: 'russian federation', KR: 'korea', KP: 'korea dprk', BQ: 'bonaire saba sint eustatius', FK: 'malvinas', PS: 'gaza west bank', BN: 'brunei darussalam' };
  const COUNTRIES = RAW.split('|').map(s => [s.slice(0, 2), s.slice(3)]).sort((a, b) => a[1].localeCompare(b[1], 'en'));
  const CC = {}; for (const [c, n] of COUNTRIES) CC[c] = n;
  const flag = c => /^[A-Z]{2}$/.test(String(c || '')) ? String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '';
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').toLowerCase();
  G.COUNTRIES = COUNTRIES; G.flag = flag; G.countryName = c => CC[c] || '';

  /* ---- the name rules ---- */
  const OK_CH = /^[\p{L}\p{M}\p{Nd} _-]+$/u, BAD_CH = /[^\p{L}\p{M}\p{Nd} _-]/gu;
  const tidy = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const nlen = s => [...s].length;
  const valid = s => { const n = tidy(s); return nlen(n) >= 3 && nlen(n) <= 16 && OK_CH.test(n); };
  const cleanName = s => tidy([...tidy(String(s || '').replace(BAD_CH, ''))].slice(0, 16).join(''));
  const MSG = { name_taken: 'Name taken', bad_name: '3–16 letters, digits, _ -', bad_country: 'Pick a country' };

  const tgUser = () => { try { const u = G.TG && G.TG.initDataUnsafe && G.TG.initDataUnsafe.user; return u || null; } catch (e) { return null; } };
  const read = () => { try { const o = JSON.parse(localStorage.getItem(LS) || 'null'); if (o && valid(o.name) && CC[o.country]) return { name: tidy(o.name), country: o.country }; } catch (e) {} return null; };
  const write = p => { try { localStorage.setItem(LS, JSON.stringify({ name: p.name, country: p.country })); } catch (e) {} };
  let needFix = '';    // the server refused the local profile when it synced ('name_taken' …): PLAY asks again
  const has = () => !!(G.profile && valid(G.profile.name) && CC[G.profile.country]);
  const apply = (name, country) => {
    G.profile = G.profile || {}; G.profile.name = tidy(name); G.profile.country = country; write(G.profile);
    paintBtn(); try { G.emit('profile', G.profile); } catch (e) {}
  };

  /* ---- styles (GOLD.md "Design": an iOS dark sheet built from the core's tokens, .sheetH + .xbtn, .list, .pri) ---- */
  const SRCH = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ebebf5' stroke-opacity='.6' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='10.5' cy='10.5' r='6.5'/%3E%3Cpath d='M15.5 15.5 20 20'/%3E%3C/svg%3E\")";
  const css = document.createElement('style');
  css.textContent = [
    '.hgScr{z-index:20}',
    '.hgP{flex:1 1 auto;min-height:0;width:min(100%,560px);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"top" "head" "list" "foot";gap:12px}',
    '.hgPtop{grid-area:top}',
    '.hgPhead{grid-area:head;display:flex;flex-direction:column;gap:12px;min-width:0}',
    /* the form: one inset grouped card: Name, and Country once one is picked */
    '.hgPf>*{min-height:50px;padding:0 16px}',
    '.hgPf .lb{flex:none;width:76px;font:400 17px var(--f);color:var(--ink);text-align:left}',
    '.hgIn{flex:1 1 auto;min-width:0;width:100%;min-height:50px;border:0;border-radius:0;background:transparent;color:var(--ink);font:400 17px var(--f);padding:0;outline:none;caret-color:var(--gold);user-select:text;-webkit-user-select:text;touch-action:manipulation;-webkit-appearance:none;appearance:none}',
    '.hgIn::placeholder{color:var(--dim)}',
    '.hgSel{width:100%;border:0;background:transparent;color:var(--ink);cursor:pointer;text-align:left;font:400 17px var(--f)}.hgSel:active{background:var(--fill2)}',
    /* both values start at the same inset after the 76 px label (the Name field and the country) */
    '.hgSel .v{flex:1 1 auto;min-width:0;display:flex;align-items:center;justify-content:flex-start;gap:8px;color:var(--ink)}',
    '.hgSel .f{font-size:22px;line-height:1;flex:none}.hgSel .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.hgSel::after{content:"";flex:none;width:8px;height:8px;margin:0 2px 0 -2px;border:solid var(--dim);border-width:2px 2px 0 0;transform:rotate(45deg)}',
    '.hgP:not(.pk) .hgSel{display:none}.hgP.pk .hgPlist{display:none}',
    '.hgMsg{font:500 13px/1.3 var(--f);color:var(--red);padding:0 16px;margin-top:-4px}.hgMsg:empty{display:none}',
    /* the country picker: an iOS search field over an inset grouped list (flags; a gold check marks the pick) */
    '.hgPlist{grid-area:list;display:flex;flex-direction:column;gap:10px;min-height:0}',
    '.hgSw{flex:none;display:flex}',
    '#hgSearch{flex:1 1 auto;min-height:44px;border-radius:10px;background:var(--fill) ' + SRCH + ' no-repeat 10px 50%/18px 18px;padding:0 12px 0 36px}',
    '#hgSearch::-webkit-search-cancel-button{-webkit-appearance:none}',
    '.hgList{flex:1 1 auto;min-height:92px;position:relative;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;border-radius:var(--r1);display:flex;flex-direction:column;gap:6px}',
    '.hgGrp{flex:none}',
    '.hgC{width:100%;border:0;background:transparent;color:var(--ink);text-align:left;cursor:pointer;touch-action:pan-y}.hgC:active{background:var(--fill2)}',
    '.hgC .f{font-size:22px;line-height:1;flex:none}.hgC span+span{flex:1 1 auto;min-width:0}',
    '.hgC.sel::after{content:"";flex:none;width:6px;height:12px;margin:-4px 6px 0 0;border:solid var(--gold);border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}',
    '.hgC[hidden],.hgLbl[hidden],.hgGrp[hidden],.hgNone[hidden]{display:none}',
    '.hgLbl{flex:none;font:600 13px var(--f);color:var(--muted);padding:6px 16px 0}',
    '.hgNone{flex:none;font:400 15px var(--f);color:var(--muted);text-align:center;padding:16px}',
    '.hgPfoot{grid-area:foot;display:flex;flex-direction:column;align-items:center;gap:8px}',
    /* the title icon: the flag, the name under it; a red badge when the server refused the name */
    '#hgMe span{max-width:46px}',
    '#hgMe.bad::after{content:"!";position:absolute;top:-4px;right:-4px;width:18px;height:18px;border-radius:50%;background:var(--red);color:#fff;font:700 12px/18px var(--f);text-align:center;box-shadow:0 0 0 2px var(--bg)}',
    '@media (orientation:landscape) and (max-height:540px){.hgP{width:min(100%,760px);grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);grid-template-rows:auto auto minmax(0,1fr);grid-template-areas:"top top" "head list" "foot list";gap:10px 20px;align-content:start}' +
      '.hgP.pk{width:min(100%,480px);grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto;grid-template-areas:"top" "head" "foot"}.hgPtop h2{font-size:24px}.hgPfoot{justify-content:flex-start}}',
    /* ---- light and motion (the owner, 2026-12-03). Only opacity / transform move; the light is on pseudo-elements with
       pointer-events:none (the Name field and every row keep their taps); entrances end within 350 ms. ---- */
    '@keyframes hpRise{from{opacity:.35;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '@keyframes hpIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '@keyframes hpSheen{0%,58%{transform:translateX(-140%) skewX(-18deg)}86%,100%{transform:translateX(380%) skewX(-18deg)}}',
    '@keyframes hpNudge{0%,100%{transform:none}25%{transform:translateX(-4px)}60%{transform:translateX(3px)}}',
    '#hgProf.on .hgP{animation:hpRise .28s cubic-bezier(.2,.8,.2,1) both}',
    /* the name / flag card: an enamel top light and a slow shine sweep across it */
    '.hgPf{position:relative;isolation:isolate;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,0) 55%),var(--card);box-shadow:inset 0 .5px 0 rgba(255,255,255,.14)}',
    '.hgPf::after{content:"";position:absolute;top:0;bottom:0;left:0;width:34%;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(255,240,205,0),rgba(255,240,205,.08) 45%,rgba(245,196,81,.10) 55%,rgba(255,240,205,0));transform:translateX(-140%) skewX(-18deg);animation:hpSheen 6s ease-in-out .6s infinite}',
    '.hgNm:focus-within{background:linear-gradient(90deg,rgba(245,196,81,.08),rgba(245,196,81,0) 70%)}',
    '.hgSel .f,.hgC.sel .f{filter:drop-shadow(0 0 6px rgba(245,196,81,.35))}',
    /* the countries: the picker rises in when it unfolds; a press lights the row in gold; the pick keeps a soft gold tint */
    '.hgP:not(.pk) .hgPlist{animation:hpIn .24s cubic-bezier(.2,.8,.2,1) backwards}',
    '.hgC{transition:background .15s}.hgC:active{background:linear-gradient(90deg,rgba(245,196,81,.18),rgba(245,196,81,.05) 70%)}.hgC.sel{background:rgba(245,196,81,.08)}',
    '@media (hover:hover){.hgC:hover:not(:active){background:rgba(255,255,255,.05)}.hgC.sel:hover:not(:active){background:rgba(245,196,81,.12)}}',
    '.hgMsg.bad{animation:hpNudge .3s ease-out}',
    'body:has(.scr.on:not(#hgProf):not(#title)) .hgPf::after{animation-play-state:paused}',
    '@media (prefers-reduced-motion:reduce){#hgProf.on .hgP,.hgPf::after,.hgP:not(.pk) .hgPlist,.hgMsg.bad{animation:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---- the screen ---- */
  const scr = document.createElement('div'); scr.className = 'scr hgScr'; scr.id = 'hgProf';
  scr.innerHTML = '<div class="hgP"><div class="sheetH hgPtop"><h2 class="hgH">Profile</h2><button class="xbtn" id="hgBack" type="button" aria-label="Close"></button></div><div class="hgPhead">' +
    '<div class="list hgPf"><label class="hgNm"><span class="lb">Name</span><input id="hgName" class="hgIn" type="text" maxlength="16" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="Your name" aria-label="Name"></label>' +
    '<button class="hgSel" id="hgSel" type="button" aria-label="Change country"><span class="lb">Country</span><span class="v"><span class="f"></span><span class="n"></span></span></button></div>' +
    '<div class="hgMsg" id="hgPErr" role="alert"></div></div>' +
    '<div class="hgPlist" id="hgPlist"><div class="hgSw"><input id="hgSearch" class="hgIn" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="Search" aria-label="Search a country"></div>' +
    '<div class="hgList" id="hgList"></div></div>' +
    '<div class="hgPfoot"><button class="pri" id="hgSave">SAVE</button></div></div>';
  document.body.appendChild(scr);
  const $q = id => scr.querySelector('#' + id);
  const boxP = scr.querySelector('.hgP'), plist = $q('hgPlist'), nameIn = $q('hgName'), searchIn = $q('hgSearch'), list = $q('hgList'), errEl = $q('hgPErr'), selEl = $q('hgSel'), saveB = $q('hgSave'), backB = $q('hgBack');
  /* the core's keydown (space / J = skill, WASD) must not eat the letters typed here */
  for (const el of [nameIn, searchIn]) for (const t of ['keydown', 'keyup', 'keypress']) el.addEventListener(t, e => e.stopPropagation());

  let sel = '', pendingPlay = false, busy = false, touched = false, built = false;
  const suggestGE = () => { const u = tgUser(); return !!(u && String(u.language_code || '').toLowerCase().split(/[-_]/)[0] === 'ka'); };
  const mkBtn = (c, n, extra) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'hgC' + (extra ? ' ' + extra : ''); b.dataset.cc = c;
    const f = document.createElement('span'); f.className = 'f'; f.textContent = flag(c); const t = document.createElement('span'); t.textContent = n; b.append(f, t);
    b._k = fold(n + ' ' + c + ' ' + (ALIAS[c] || '')); return b; };
  /* inset grouped cards (.list) inside the scroller: Suggested (Georgia for 'ka') and All */
  const grp = cls => { const g = document.createElement('div'); g.className = 'list hgGrp' + (cls ? ' ' + cls : ''); list.appendChild(g); return g; };
  function build() {
    if (built) return; built = true; list.textContent = '';
    let all;
    if (suggestGE()) {
      const l1 = document.createElement('div'); l1.className = 'hgLbl hgSugL'; l1.textContent = 'Suggested'; list.appendChild(l1);
      grp('hgSugL').appendChild(mkBtn('GE', CC.GE, 'hgSug'));
      const l2 = document.createElement('div'); l2.className = 'hgLbl hgSugL'; l2.textContent = 'All'; list.appendChild(l2);
    }
    all = grp('hgAll');
    for (const [c, n] of COUNTRIES) all.appendChild(mkBtn(c, n));
    const none = document.createElement('div'); none.className = 'hgNone'; none.id = 'hgNone'; none.hidden = true; none.textContent = 'No match'; list.appendChild(none);
  }
  list.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.hgC'); if (!b) return; pick(b.dataset.cc); });
  function pick(c) {
    if (!CC[c]) return; sel = c; touched = true;
    for (const b of list.querySelectorAll('.hgC')) b.classList.toggle('sel', b.dataset.cc === c);
    paintSel(); fold_(true); if (errEl.dataset.code === 'bad_country') msg('');
  }
  /* the chosen country as the form's second row (Country · 🇬🇪 Georgia ›); hidden before one is picked */
  const selF = selEl.querySelector('.f'), selN = selEl.querySelector('.n');
  function paintSel() { selF.textContent = sel ? flag(sel) : ''; selN.textContent = sel ? CC[sel] : ''; selEl.setAttribute('aria-label', sel ? 'Country: ' + CC[sel] : 'Change country'); }
  /* folded: the chip only; unfolded: the search + grid (the chip hidden: the grid marks the pick) */
  function fold_(on) {
    on = !!(on && sel); plist.classList.toggle('pk', on); boxP.classList.toggle('pk', on);
    if (!on) { searchIn.value = ''; filter(); scrollToSel(); }
  }
  function scrollToSel() {
    list.scrollTop = 0;
    if (sel) { const b = list.querySelector('.hgC:not(.hgSug)[data-cc="' + sel + '"]'); if (b) { try { const br = b.getBoundingClientRect(), lr = list.getBoundingClientRect(); list.scrollTop = Math.max(0, br.top - lr.top - lr.height / 2 + br.height / 2); } catch (e) {} } }
  }
  selEl.addEventListener('click', () => fold_(false));
  function filter() {
    const q = fold(tidy(searchIn.value)); let n = 0;
    for (const b of list.querySelectorAll('.hgC')) { const show = !q ? true : (b.classList.contains('hgSug') ? false : (b._k.indexOf(q) >= 0)); b.hidden = !show; if (show && !b.classList.contains('hgSug')) n++; }
    for (const l of list.querySelectorAll('.hgSugL')) l.hidden = !!q;
    const none = list.querySelector('#hgNone'); if (none) none.hidden = n > 0;
    return n;
  }
  searchIn.addEventListener('input', () => { filter(); list.scrollTop = 0; });
  searchIn.addEventListener('keydown', e => { if (e.key === 'Enter') { const vis = [...list.querySelectorAll('.hgC:not(.hgSug)')].filter(b => !b.hidden); if (vis.length === 1) pick(vis[0].dataset.cc); searchIn.blur(); } });
  nameIn.addEventListener('input', () => { touched = true; if (errEl.classList.contains('bad') && errEl.dataset.code !== 'bad_country') msg(''); });
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') nameIn.blur(); });
  function msg(code, text) {
    errEl.dataset.code = code || '';
    if (!code) { errEl.classList.remove('bad'); errEl.textContent = ''; return; }
    errEl.classList.add('bad'); errEl.textContent = text || MSG[code] || 'Not saved · try again';
  }

  function open(forPlay) {
    build(); pendingPlay = !!forPlay; busy = false; touched = false; saveB.disabled = false; saveB.textContent = 'SAVE';
    const p = has() ? G.profile : read();
    const u = tgUser();
    nameIn.value = p ? p.name : (u && u.first_name ? cleanName(u.first_name) : '');
    sel = p && CC[p.country] ? p.country : '';
    for (const b of list.querySelectorAll('.hgC')) b.classList.toggle('sel', b.dataset.cc === sel);
    searchIn.value = ''; filter(); paintSel(); msg(needFix ? needFix : '');
    scr.classList.add('on');
    fold_(true); scrollToSel();
  }
  function close() { scr.classList.remove('on'); try { nameIn.blur(); searchIn.blur(); } catch (e) {} pendingPlay = false; }

  async function save() {
    if (busy) return;
    const name = tidy(nameIn.value);
    if (!valid(name)) { msg('bad_name'); return; }
    if (!CC[sel]) { msg('bad_country'); return; }
    const country = sel, go = pendingPlay;
    busy = true; saveB.disabled = true; saveB.textContent = 'SAVING…';
    let res = null, online = false;
    try { if (G.net && G.TG) online = await G.net.login(); } catch (e) { online = false; }
    if (online) res = await G.net.rpc('hg_profile_set', { token: null, name, country });
    busy = false; saveB.disabled = false; saveB.textContent = 'SAVE';
    if (res && res.error) { msg(res.error); return; }
    if (res && res.ok) { needFix = ''; apply(res.name || name, CC[res.country] ? res.country : country); }
    else { needFix = ''; apply(name, country); if (online) G.toast('⚠️ Server error · saved on phone', 2400); }
    close();
    if (go) { const b = G.$('play'); if (b) b.click(); }
  }
  saveB.addEventListener('click', save);
  backB.addEventListener('click', close);

  /* ---- the title button ---- */
  const btn = document.createElement('button'); btn.className = 'ib'; btn.id = 'hgMe'; btn.type = 'button';
  const btnI = document.createElement('i'), btnS = document.createElement('span'); btn.append(btnI, btnS);
  function paintBtn() {
    const ok = has();
    btnI.textContent = ok ? (flag(G.profile.country) || '👤') : '👤'; btnS.textContent = ok ? G.profile.name : 'You';
    btn.classList.toggle('bad', !!(ok && needFix));
    btn.setAttribute('aria-label', ok ? (needFix ? (MSG[needFix] || 'Name refused') + ': ' : '') + G.profile.name + ' · ' + G.countryName(G.profile.country) : 'Name & country');
  }
  btn.addEventListener('click', () => open(false));
  const links = G.$('titleLinks'), helpB = G.$('helpB');   // before Rules: Rules stays the last icon
  if (links) { if (helpB && helpB.parentNode === links) links.insertBefore(btn, helpB); else links.appendChild(btn); }

  /* ---- the gate ---- */
  const prevGate = G.beforePlay;
  G.beforePlay = () => {
    if (!has() || needFix) { open(true); return false; }
    return typeof prevGate === 'function' ? prevGate() : true;
  };

  /* ---- sync when the game is online: the server's profile wins; with none there, the local one goes up ---- */
  let syncing = null;
  function sync() {
    if (syncing) return syncing;
    syncing = (async () => {
      if (!G.net || !G.net.on) return false;
      const r = await G.net.rpc('hg_profile_get', { token: null });
      if (!r || typeof r !== 'object' || r.error) return false;
      if (r.name && CC[r.country]) {
        needFix = ''; apply(r.name, r.country);
        if (scr.classList.contains('on') && !touched && !busy) { nameIn.value = G.profile.name; pick(G.profile.country); touched = false; }
        return true;
      }
      const loc = has() ? { name: G.profile.name, country: G.profile.country } : read();
      if (!loc) return false;
      const s = await G.net.rpc('hg_profile_set', { token: null, name: loc.name, country: loc.country });
      if (s && s.ok) { needFix = ''; apply(s.name || loc.name, CC[s.country] ? s.country : loc.country); return true; }
      if (s && s.error) { needFix = s.error; paintBtn(); if (!(G.S && !G.S.over)) G.toast('⚠️ ' + (MSG[s.error] || 'Name refused') + ' · tap your name', 3000); }
      return false;
    })().catch(() => false).then(v => { syncing = null; return v; });
    return syncing;
  }
  G.on('net', on => { if (on) sync(); });
  G.on('title', paintBtn);

  /* ---- start ---- */
  const p0 = read(); if (p0) { G.profile = G.profile || {}; G.profile.name = p0.name; G.profile.country = p0.country; }
  paintBtn();
  if (G.net && G.net.on) sync();
  G.profileUI = { open, close, valid, sync, get needFix() { return needFix; } };
})();
