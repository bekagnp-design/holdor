# FLEECE — პირველი კვირა (v10, 2026-12-03)

> ეს არის გეგმა და ტექსტები. ჯერ არაფერი დაპოსტილა: ყველაფერს შენ აკეთებ, დღეში თითო ნაბიჯი (`todo-mr-b.md`).
> ნაბიჯები ქართულადაა, პოსტების ტექსტები ინგლისურად (ქართულ ჯგუფებში ქართული ვარიანტიც არის).

## 0. მასალები (ამ საქაღალდეში)

| ფაილი | რისთვის |
|---|---|
| `fleece_reel_v2_1080x1920.mp4` | TikTok / Reels / Shorts. 15.5 წმ, ახლანდელი ბილდიდან ჩაწერილი, წარწერები ჩაშენებულია, ხმის გარეშეა (მუსიკა აპში დაამატე). **ქავერად** აირჩიე ძარცვის კადრი (~0.7 წმ, იგივეა, რაც `still_rob`). |
| `fleece_reel_v2_1080x1080.mp4` | Facebook / Instagram feed, Facebook-ის ჯგუფები. |
| `fleece_reel_v2_still_rob_1080x1920.png` | ძარცვის მომენტი (ჰუკი, `+58`). |
| `fleece_reel_v2_still_bank_1080x1920.png` | სალარო: `+219 banked. Tripled.` (73 ოქრო × 3.0). |
| `fleece_reel_v2_still_win_1080x1920.png` | ბოლო ეკრანი: `#1 of 8`, 219, „Won by 75“. |
| `fleece_tg_1280x720.png`, `fleece_sq_1080x1080.png`, `fleece_story_1080x1920.png` | ძველი ბრენდ-კიტი (posts.md). |

რილის სცენები: 0–2.4 წმ ძარცვა: „14 gold vs 330“, 0.63 წმ-ზე მსუბუქი Perun ძარცვავს Ares-ს (`+58`, ნახევრად შენელებული);
2.4–5.0 წმ სიხარბე ×1.0 → ×3.0 დიდი ციფრით (**აჩქარებულია, ეკრანზე წერია „9× SPEED“ / „5× SPEED“**); 5.0–6.9 წმ სალარო `+219` (73 × 3.0);
6.9–9.6 წმ Perun-ის ელვა Freya-ზე (`−81`, შენელებული და გაჩერებული კადრით; მეორე ძარცვა აღარ არის); 9.8–12.3 წმ `#1 of 8`, 219, „Won by 75“,
მონეტები და წარწერა „One round. 2½ minutes.“; 12.3–15.5 წმ ლოგო + „Play free in Telegram · @HoldorTDBot“.
რაუნდი ნამდვილია: ჩაწერამდე ბოტები 38 წამს თავისით თამაშობენ, ამიტომ დაფაზე ნამდვილი რბოლაა (მეორე ადგილი Odin, 144). მოწინააღმდეგეები ბოტები არიან
(თამაშიც ასე აწერს: „Ares · bot“). ტექსტში ცოცხალ მოწინააღმდეგეებს ნუ დავპირდებით. მხოლოდ ჩანაწერისთვის დამალულია: შეტყობინებები (toast), ზედმეტი
მცურავი ციფრები და ბოლო ეკრანზე ოფლაინ ჩიპი („Offline · not counted“: ჩანაწერი Telegram-ის გარეშე კეთდება, ნამდვილ რაუნდში ეს ჩიპი არ ჩანს), პერკის არჩევანი და ქვედა მენიუ.
ხელახლა ჩასაწერად: `python3 src/build_gold.py /tmp/v10.html && GOLD_HTML=/tmp/v10.html node docs/marketing/fleece/src/reel.js` (~2.5 წთ, ყოველ ჯერზე იგივე კადრები).

## 1. ბმულები: ერთი არხი = ერთი `startapp`

| არხი | კოდი | სად დგება ბმული |
|---|---|---|
| TikTok | `s_tt` | პროფილის ბმული, **როცა TikTok მოგცემს** (ახალ პირად ანგარიშს ბმული ~1 000 გამომწერამდე არ აქვს; Business-ანგარიშს აქვს, მაგრამ ტრენდული ხმების უმეტესობა ეკარგება). მანამდე ტექსტში: „Search @HoldorTDBot in Telegram“. |
| Instagram | `s_ig` | ბიო + სთორის ბმულის სტიკერი |
| YouTube Shorts | `s_yt` | **მხოლოდ** არხის პროფილის ბმულებში (Shorts-ის აღწერასა და კომენტარში ბმული 2023-დან არ იჭირება). ტექსტში: „Search @HoldorTDBot in Telegram“. |
| Facebook-ის გვერდი | `s_fb` | პოსტი, გვერდის ღილაკი |
| Facebook-ის ქართული ჯგუფები | `s_fbg` | პოსტი |
| Telegram: შენი არხი / ჩატები / Stories | `s_tgown` | პოსტი |
| Telegram: ფასიანი არხი #1, #2 (მხოლოდ დღე 8–10) | `s_tgp1`, `s_tgp2` | პოსტი |

ბმული ყოველთვის ასეა: `https://t.me/HoldorTDBot/play?startapp=<კოდი>`. **დაკავებული კოდები, ნუ გამოიყენებ:** `s_tg` და `s_ka` (ბოტის ავტომატური
არხის დაიჯესტები, `backend/holdor_v28.sql`), `s_bot`, `s_remind`, `s_refgift` (ბოტის /start და შეხსენებები, `backend/edge/stars/handler.js`).
ეს სქემა (`s_<კოდი>`) `plan.md`-შიც ასეა (იქ `src_<კოდი>` ეწერა, v10-ში გასწორდა).

**შემოწმებულია კოდში:** თამაში `start_param`-ს მხოლოდ `room_<code>`-ისთვის კითხულობს (`src/gold/js/90_online.js`, `65_hook.js`, regex `^room_…$`).
ყველა სხვა მნიშვნელობა უვნებელია: `s_tt`, `s_ig`, `s_fb`, `s_fbg`, `s_tg`, `s_tgown`, `s_tgp1`, `s_tgp2`, `s_yt` და უცნობი `zzz-unknown_1` v10 ბილდზე გაიხსნა მთავარ ეკრანზე,
შეცდომის, რაუნდის და ონლაინ ოთახის გარეშე. ბოტის `/start s_tt`-ს კოდს `startapp`-ში გადასცემს რეპოს `handler.js`-ის მიხედვით, **ბოტის deploy-ს შემდეგ**
(„გაუშვი ბოტი“; მანამდე ცოცხალი ბოტი შეიძლება ამას ჯერ არ აკეთებდეს).

**ყურადღება, არხების გაზომვა ჯერ არ მუშაობს და „ერთი ხაზით“ არ გასწორდება:**
1. FLEECE ამ კოდს **ჯერ არ ინახავს**: სერვერზე `src_set` და `players.src` არსებობს (`holdor_v17.sql`), მაგრამ კლიენტი მას არ იძახებს.
2. `src_set` კოდს წერს **მხოლოდ იმ მოთამაშეს, ვინც 2 დღეზე ნაკლები ხნის წინ შემოვიდა**. ვინც ოდესმე ძველ TD / RPG თამაშში შევიდა @HoldorTDBot-ით, არხს ვერასოდეს მიეწერება.
3. `v_sources` TD-ის ციფრებს ითვლის (ეტაპები, გადამხდელები), არა FLEECE-ის რაუნდებს და D1-ს.
გამოსავალი (`todo-mr-b.md`, „პირველი კვირა“, მე-3 ნაბიჯი): ჯერ SQL (FLEECE-ის წყაროს ხედი: `players.src` × `hg_rounds` → მოსვლა, რაუნდები, D1, ბოტების გარეშე;
ლოკალურად დატესტილი), მერე კლიენტი (`src_set` შესვლის შემდეგ). მანამდე არხებს მხოლოდ პლატფორმების საკუთარი სტატისტიკით ვადარებთ (ნახვები, ბმულზე დაჭერები).

## 2. სიმართლე პოსტებში (წესები)
- ნამდვილი ფაქტები: უფასოა, Telegram-შია, რაუნდი **2:30**-ია, 8 გმირი (შენ + 7 ბოტი, რომლებსაც აწერია, რომ ბოტები არიან), სიხარბე ×0.1 წამში ×3-მდე,
  სალარო 1.5 წამში ინახავს, ძარცვა მსხვერპლს 35%-ს აკარგვინებს, ყოველკვირეული ქვეყნების დუელი, 12 გმირი (4 ღმერთი + 8 ლეგენდა; ლეგენდები თამაშით იხსნება),
  Stars-ით მხოლოდ კოსმეტიკა იყიდება.
- **არ** ვწერთ: მოთამაშეების რაოდენობას, რეიტინგს, „#1 თამაშს“, „ათასობით მოთამაშეს“, „ცოცხალ მოწინააღმდეგეებს ყოველ რაუნდში“, „მოიგე ფული“.
- ladder-ის ციფრს (საქართველო #N) მხოლოდ იმ დღის თამაშის ეკრანიდან ვწერთ. თუ ციფრი არ გაქვს, ის ხაზი ამოშალე.
- რაუნდი 2:30-ია. `posts.md` v10-ში გასწორდა (2½ წუთი, BotFather-ის აღწერაც, მე-5 პუნქტი). ბოტის ტექსტები ჯერ კიდევ „2 წუთს“ წერს და „გაუშვი ბოტი“-სთან ერთად სწორდება:
  `backend/edge/stars/handler.js` სტრიქონები 25 (en `remind`), 27 (ka `remind`), 31–32 (en `short` / `long`), 33–34 (ka `short` / `long`).
  თამაშის ონლაინ ფანჯარაშიც წერია „Real players · 2-minute rounds“ (`src/gold/index.tpl.html:184`): ეს კოდის გასწორებაა, შემდეგ ვერსიაში.

## 3. კალენდარი (დღე 1 = ორშაბათი, 2026-12-07; დრო თბილისისაა, UTC+4)

ორშაბათით იწყება, რადგან ქვეყნების დუელის კვირა ორშაბათს 04:00-ზე (00:00 UTC) იწყება. თუ სხვა დღეს დაიწყებ, თანმიმდევრობა იგივე დატოვე.

| დღე | დრო | არხი | მასალა | ტექსტი |
|---|---|---|---|---|
| 1 ორშ | 19:30 | TikTok | `fleece_reel_v2_1080x1920.mp4` + ტრენდული ხმა | **T1** |
| 1 ორშ | 20:00 | Instagram Reels + YouTube Shorts | იგივე რილი | **T1** (Shorts-ს სათაური: **Y1**) |
| 2 სამ | 13:00 | Telegram: შენი არხი / ჩატები / Stories | რილი ან `still_rob` | **G1** (`s_tgown`) |
| 2 სამ | 20:30 | Facebook-ის ქართული ჯგუფი #1 (ადმინის ნებართვით) | `fleece_reel_v2_1080x1080.mp4` | **F1** (`s_fbg`) |
| 3 ოთხ | 19:30 | TikTok, ფოტო-კარუსელი | 3 კადრი (`still_rob`, `still_bank`, `still_win`) + `fleece_story_1080x1920.png` (ყველა 9:16) | **T2** |
| 3 ოთხ | 20:00 | Facebook-ის გვერდი + Instagram feed | `fleece_reel_v2_1080x1080.mp4` | **F2** (`s_fb` / `s_ig`) |
| 4 ხუთ | 19:30 | TikTok | შენი ჩანაწერი: ერთი ნამდვილი რაუნდი, ტელეფონის ეკრანის ჩაწერით, 15–25 წმ | **T3** |
| 5 პარ | 20:00 | Instagram + Facebook Stories | `fleece_reel_v2_still_win_1080x1920.png` + ბმულის სტიკერი | **S1** (`s_ig` / `s_fb`) |
| 6 შაბ | 13:00 | Facebook-ის ქართული ჯგუფი #2 | `fleece_reel_v2_still_bank_1080x1920.png` | **F3** (`s_fbg`) |
| 6 შაბ | 19:30 | Reels + Shorts | `fleece_reel_v2_1080x1920.mp4`-ის მეორე ვერსია, სხვა ტრენდული ხმით და სხვა ტექსტით | **T4** |
| 7 კვი | 18:00 | Telegram + Facebook-ის გვერდი | Ladder-ის სქრინშოტი (შენი, იმავე დღის) | **G3** (`s_tgown` / `s_fb`) |
| 7 კვი | 21:00 | — | მეტრიკა (ქვემოთ, §5) | — |

ფასიანი Telegram არხი (**G2**, `s_tgp1` / `s_tgp2`) პირველ კვირაში **არ არის**: მხოლოდ დღე 8–10, როცა ბოტის ტექსტები გასწორებულია და წყაროს გაზომვა ჩართულია (`plan.md` §5, ხაზი 1).

## 4. ტექსტები (EN; ქართული ვარიანტი იქ, სადაც ჯგუფი ქართულია)

**T1, TikTok / Reels / Shorts (აღწერა)** (Instagram-ზე ბოლო ხაზი შეგიძლია „Free in Telegram, link in bio.“-ით შეცვალო)
```
The lighter one robs the heavier one. Hold your gold and the multiplier climbs to ×3… if nobody catches you first. 🐏
Free in Telegram: search @HoldorTDBot.
#fleece #telegramgame #iogame #mobilegame #goldenfleece
```

**Y1, Shorts-ის სათაური** (≤ 100 სიმბოლო)
```
Hold the gold for ×3, or get robbed first? #fleece #shorts
```

**T2, TikTok-ის კარუსელი** (ფოტოებზე: 1. „He was heavy“, 2. „×3 banked“, 3. „#1 of 8“; აღწერა:)
```
3 steps: rob the heavy, hold for ×3, bank before they catch you. 2½-minute rounds, free in Telegram: search @HoldorTDBot.
#fleece #telegramgame #iogame
```

**T3, შენი ნამდვილი რაუნდი** (ეკრანზე წარწერა: „My real round, no edits“)
```
One real round of FLEECE. Did I bank in time? 👀 Free in Telegram: search @HoldorTDBot. #fleece #telegramgame
```

**T4, მეორე Reel / Short**
```
Greed is a timer. Every second you carry gold, it's worth more, and you're a bigger target. 🐏 Search @HoldorTDBot in Telegram.
#fleece #telegramgame #iogame
```

**G1, Telegram (შენი არხი / ჩატები)**
```
🐏 FLEECE is live in Telegram.
The lighter one robs the heavier one. Carry gold and your multiplier climbs to ×3. Bank it in a vault before someone catches you.
⏱ 2½-minute rounds · 12 heroes from myths · your country vs the world, every week
▶ Play free: https://t.me/HoldorTDBot/play?startapp=s_tgown
```

**G2, Telegram ფასიანი არხი** (დღე 8–10; `s_tgp1`, მეორე არხისთვის `s_tgp2`)
```
🐏 A Telegram game built on the Golden Fleece myth.
Grab gold, rob anyone heavier than you, and bank it in a vault before the lighter ones rob you.
Hold it longer for up to ×3 score. Rounds take 2½ minutes. Free, no install.
▶ https://t.me/HoldorTDBot/play?startapp=s_tgp1
```

**G3, კვირის შეჯამება** (მხოლოდ ნამდვილი ციფრით, Ladder-ის ეკრანიდან; ციფრი თუ არ გაქვს, მეორე ხაზი ამოშალე)
```
🇬🇪 Weekly country duel in FLEECE: Georgia is #__ on the ladder tonight.
The week closes Monday 04:00 Tbilisi time. One round is 2½ minutes. Help us climb 👇
https://t.me/HoldorTDBot/play?startapp=s_tgown
```

**F1, Facebook-ის ქართული ჯგუფი #1** (`s_fbg`)
```
EN: I made a small game in Telegram: FLEECE 🐏 The lighter player robs the heavier one. Bank your gold in a vault before someone catches you.
Free, 2½-minute rounds. Feedback welcome!
▶ https://t.me/HoldorTDBot/play?startapp=s_fbg

KA: Telegram-ში პატარა თამაში გავაკეთე, FLEECE 🐏 მსუბუქი ძარცვავს მძიმეს. ოქრო სალაროში შეინახე, სანამ ვინმე დაგეწევა.
უფასოა, რაუნდი 2½ წუთია. აზრი მომწერეთ!
▶ https://t.me/HoldorTDBot/play?startapp=s_fbg
```

**F2, Facebook-ის გვერდი / Instagram feed** (`s_fb` / IG-ზე „link in bio“)
```
EN: Colchis had the Golden Fleece. Now everyone wants a piece 🐏
Carry gold → your multiplier climbs to ×3 → bank it before the lighter ones rob you.
Free in Telegram: https://t.me/HoldorTDBot/play?startapp=s_fb

KA: კოლხეთს ოქროს საწმისი ჰქონდა. ახლა ყველას თავისი წილი უნდა 🐏
რაც დიდხანს ატარებ ოქროს, მით მეტია მამრავლი (×3-მდე). შეინახე, სანამ მსუბუქები გაგძარცვავენ.
უფასოდ Telegram-ში: https://t.me/HoldorTDBot/play?startapp=s_fb
```

**F3, Facebook-ის ქართული ჯგუფი #2** (`s_fbg`)
```
EN: Amirani and Dali are playable heroes in FLEECE, a free Telegram game where the lighter player robs the heavier one 🇬🇪
▶ https://t.me/HoldorTDBot/play?startapp=s_fbg

KA: ამირანი და დალი FLEECE-ის გმირები არიან. ეს უფასო Telegram-თამაშია, სადაც მსუბუქი ძარცვავს მძიმეს 🇬🇪
▶ https://t.me/HoldorTDBot/play?startapp=s_fbg
```

**S1, Stories** (სურათზე წარწერა: „Can you beat #1 of 8?“; ბმულის სტიკერი: „Play free“ → `s_ig` / `s_fb`)

## 5. მე-7 დღის მეტრიკა (მხოლოდ ნამდვილი ციფრები)
- ყოველი პლატფორმიდან: ნახვები, ბმულზე დაჭერები, პროფილის ვიზიტები (Insights / Analytics).
- სერვერიდან (მე ამოვიღებ, როცა მომწერ „მეტრიკა“): ახალი პროფილები, რაუნდები, D1, **ჯამში** (ბოტების გარეშე). არხების მიხედვით მხოლოდ მაშინ, როცა წყაროს გაზომვა (§1, `todo-mr-b.md` მე-3 ნაბიჯი) ჩართულია, და მხოლოდ ახალ მოთამაშეებზე (2 დღის წესი).
- გადაწყვეტილება `plan.md`-ის მე-6 თავით (GO / NO-GO). ფასიან არხზე ფულს ვხარჯავთ მხოლოდ დღე 8–10-დან და მხოლოდ მაშინ, როცა არხის D1 გაზომვადია; წესი: D1 ≥ 30%.
