# FLEECE — პირველი კვირა (v10, 2026-12-03)

> ეს არის გეგმა და ტექსტები. ჯერ არაფერი დაპოსტილა: ყველაფერს შენ აკეთებ, დღეში თითო ნაბიჯი (`todo-mr-b.md`).
> ნაბიჯები ქართულადაა, პოსტების ტექსტები ინგლისურად (ქართულ ჯგუფებში ქართული ვარიანტიც არის).

## 0. მასალები (ამ საქაღალდეში)

| ფაილი | რისთვის |
|---|---|
| `fleece_reel_v2_1080x1920.mp4` | TikTok / Reels / Shorts. 18.8 წმ, ახლანდელი ბილდიდან ჩაწერილი, წარწერები ჩაშენებულია, ხმა ჩუმია (მუსიკა აპში დაამატე). |
| `fleece_reel_v2_1080x1080.mp4` | Facebook / Instagram feed, Facebook-ის ჯგუფები. |
| `fleece_reel_v2_still_rob_1080x1920.png` | ძარცვის მომენტი (ჰუკი). |
| `fleece_reel_v2_still_bank_1080x1920.png` | `+287 ×3.0` სალაროში. |
| `fleece_reel_v2_still_win_1080x1920.png` | ბოლო ეკრანი `#1 of 8`. |
| `fleece_tg_1280x720.png`, `fleece_sq_1080x1080.png`, `fleece_story_1080x1920.png` | ძველი ბრენდ-კიტი (posts.md). |

რილის სცენები: 0–2 წმ ძარცვა (`+58 from Ares`), 2–8 წმ სიხარბე ×1.0 → ×3.0 (**აჩქარებულია, ეკრანზე წერია „4× SPEED“**), 8–10 წმ სალარო `+287 ×3.0`,
10–13 წმ Perun-ის Strike (`−74`) და მეორე ძარცვა, 13–16 წმ `#1 of 8` და მონეტების აფეთქება, 16–19 წმ ლოგო + „Play free in Telegram · @HoldorTDBot“.
მოწინააღმდეგეები ბოტები არიან (თამაშიც ასე აწერს მათ: „Ares · bot“). ტექსტში ცოცხალ მოწინააღმდეგეებს ნუ დავპირდებით.
ხელახლა ჩასაწერად: `python3 src/build_gold.py /tmp/v10.html && GOLD_HTML=/tmp/v10.html node docs/marketing/fleece/src/reel.js` (~2 წთ, ყოველ ჯერზე ერთსა და იმავე კადრებს იძლევა).

## 1. ბმულები: ერთი არხი = ერთი `startapp`

| არხი | ბმული |
|---|---|
| TikTok (ბიოში) | `https://t.me/HoldorTDBot/play?startapp=s_tt` |
| Instagram (ბიოში, სთორის ბმულის სტიკერში) | `https://t.me/HoldorTDBot/play?startapp=s_ig` |
| YouTube Shorts (არხის აღწერაში, მიმაგრებულ კომენტარში) | `https://t.me/HoldorTDBot/play?startapp=s_yt` |
| Facebook-ის გვერდი | `https://t.me/HoldorTDBot/play?startapp=s_fb` |
| Facebook-ის ქართული ჯგუფები | `https://t.me/HoldorTDBot/play?startapp=s_fbg` |
| Telegram: შენი არხი / ჩატები | `https://t.me/HoldorTDBot/play?startapp=s_tg` |
| Telegram: ფასიანი არხი #1, #2 | `https://t.me/HoldorTDBot/play?startapp=s_tg1`, `…=s_tg2` |

**შემოწმებულია კოდში:** თამაში `start_param`-ს მხოლოდ `room_<code>`-ისთვის კითხულობს (`src/gold/js/90_online.js`, `65_hook.js`, regex `^room_…$`).
ყველა სხვა მნიშვნელობა უვნებელია: `s_tt`, `s_ig`, `s_fb`, `s_tg`, `s_yt` და უცნობი `zzz-unknown_1` v10 ბილდზე გაიხსნა მთავარ ეკრანზე,
შეცდომის, რაუნდის და ონლაინ ოთახის გარეშე. ბოტის `/start s_tt` ტექსტსაც გადასცემს (`backend/edge/stars/handler.js`).

**ყურადღება, აქ ნამდვილი ხარვეზია:** FLEECE ამ კოდს **ჯერ არ ინახავს**. სერვერზე ამისთვის ყველაფერი არსებობს (`src_set` და `players.src`,
`holdor_v17.sql`; შენი ხედი `v_sources`), მაგრამ კლიენტი `src_set`-ს არ იძახებს. ამიტომ პირველ კვირაში არხებს ჯერ თითოეული პლატფორმის
საკუთარი სტატისტიკით შევადარებთ (ბმულზე დაჭერები: TikTok / Instagram / YouTube / Facebook Insights). ქვემოთ, „იდეა“: ერთი ხაზი `10_net.js`-ში
ამას ასწორებს, და ჯობია, ფასიან პოსტამდე გაკეთდეს.

## 2. სიმართლე პოსტებში (წესები)
- ნამდვილი ფაქტები: უფასოა, Telegram-შია, რაუნდი **2:30**-ია, 8 გმირი (შენ + 7 ბოტი, რომლებსაც აწერია, რომ ბოტები არიან), სიხარბე ×0.1 წამში ×3-მდე,
  სალარო 1.5 წამში ინახავს, ძარცვა მსხვერპლს 35%-ს აკარგვინებს, ყოველკვირეული ქვეყნების დუელი, 12 გმირი (4 ღმერთი + 8 ლეგენდა; ლეგენდები თამაშით იხსნება),
  Stars-ით მხოლოდ კოსმეტიკა იყიდება.
- **არ** ვწერთ: მოთამაშეების რაოდენობას, რეიტინგს, „#1 თამაშს“, „ათასობით მოთამაშეს“, „ცოცხალ მოწინააღმდეგეებს ყოველ რაუნდში“, „მოიგე ფული“.
- ladder-ის ციფრს (საქართველო #N) მხოლოდ იმ დღის თამაშის ეკრანიდან ვწერთ. თუ ციფრი არ გაქვს, ის ხაზი ამოშალე.
- `posts.md` და ბოტის `/start` ტექსტი „2-minute rounds“-ს წერს, რაუნდი კი 2:30-ია. აქ ყველგან „2½-minute“ წერია. ბოტის ტექსტი „გაუშვი ბოტი“-სთან ერთად გასასწორებელია.

## 3. კალენდარი (დღე 1 = ორშაბათი, 2026-12-07; დრო თბილისისაა, UTC+4)

ორშაბათით იწყება, რადგან ქვეყნების დუელის კვირა ორშაბათს 04:00-ზე (00:00 UTC) იწყება. თუ სხვა დღეს დაიწყებ, თანმიმდევრობა იგივე დატოვე.

| დღე | დრო | არხი | მასალა | ტექსტი |
|---|---|---|---|---|
| 1 ორშ | 19:30 | TikTok | `fleece_reel_v2_1080x1920.mp4` + ტრენდული ხმა | **T1** |
| 1 ორშ | 20:00 | Instagram Reels + YouTube Shorts | იგივე რილი | **T1** (Shorts-ს სათაური: **Y1**) |
| 2 სამ | 13:00 | Telegram: შენი არხი / ჩატები / Stories | რილი ან `still_rob` | **G1** (`s_tg`) |
| 2 სამ | 20:30 | Facebook-ის ქართული ჯგუფი #1 (ადმინის ნებართვით) | `fleece_reel_v2_1080x1080.mp4` | **F1** (`s_fbg`) |
| 3 ოთხ | 19:30 | TikTok, ფოტო-კარუსელი | 3 სთილი + `fleece_sq_1080x1080.png` | **T2** |
| 3 ოთხ | 20:00 | Facebook-ის გვერდი + Instagram feed | `fleece_reel_v2_1080x1080.mp4` | **F2** (`s_fb` / `s_ig`) |
| 4 ხუთ | 12:00 | Telegram ფასიანი არხი #1, **მხოლოდ თუ ბოტის ტექსტები უკვე გასწორებულია** და `src_set` ჩართულია; თუ არა, გადაიტანე მე-8–10 დღეზე | `fleece_tg_1280x720.png` ან რილი | **G2** (`s_tg1`) |
| 4 ხუთ | 19:30 | TikTok | შენი ჩანაწერი: ერთი ნამდვილი რაუნდი, ტელეფონის ეკრანის ჩაწერით, 15–25 წმ | **T3** |
| 5 პარ | 20:00 | Instagram + Facebook Stories | `fleece_reel_v2_still_win_1080x1920.png` + ბმულის სტიკერი | **S1** (`s_ig` / `s_fb`) |
| 6 შაბ | 13:00 | Facebook-ის ქართული ჯგუფი #2 | `fleece_reel_v2_still_bank_1080x1920.png` | **F3** (`s_fbg`) |
| 6 შაბ | 19:30 | Reels + Shorts | `fleece_reel_v2_1080x1920.mp4`-ის მეორე ვერსია, სხვა ტრენდული ხმით და სხვა ტექსტით | **T4** |
| 7 კვი | 18:00 | Telegram + Facebook-ის გვერდი | Ladder-ის სქრინშოტი (შენი, იმავე დღის) | **G3** (`s_tg` / `s_fb`) |
| 7 კვი | 21:00 | — | მეტრიკა (ქვემოთ, §5) | — |

## 4. ტექსტები (EN; ქართული ვარიანტი იქ, სადაც ჯგუფი ქართულია)

**T1, TikTok / Reels (აღწერა)**
```
The lighter one robs the heavier one. Hold your gold and the multiplier climbs to ×3… if nobody catches you first. 🐏
Free in Telegram, link in bio.
#fleece #telegramgame #iogame #mobilegame #goldenfleece
```

**Y1, Shorts-ის სათაური** (≤ 100 სიმბოლო)
```
Hold the gold for ×3, or get robbed first? #fleece #shorts
```

**T2, TikTok-ის კარუსელი** (ფოტოებზე: 1. „He was heavy“, 2. „×3 banked“, 3. „#1 of 8“; აღწერა:)
```
3 steps: rob the heavy, hold for ×3, bank before they catch you. 2½-minute rounds, free in Telegram. Link in bio.
#fleece #telegramgame #iogame
```

**T3, შენი ნამდვილი რაუნდი** (ეკრანზე წარწერა: „My real round, no edits“)
```
One real round of FLEECE. Did I bank in time? 👀 Free in Telegram, link in bio. #fleece #telegramgame
```

**T4, მეორე Reel / Short**
```
Greed is a timer. Every second you carry gold, it's worth more, and you're a bigger target. 🐏 Link in bio.
#fleece #telegramgame #iogame
```

**G1, Telegram (შენი არხი / ჩატები)**
```
🐏 FLEECE is live in Telegram.
The lighter one robs the heavier one. Carry gold and your multiplier climbs to ×3. Bank it in a vault before someone catches you.
⏱ 2½-minute rounds · 12 heroes from myths · your country vs the world, every week
▶ Play free: https://t.me/HoldorTDBot/play?startapp=s_tg
```

**G2, Telegram ფასიანი არხი** (`s_tg1`; მეორე არხისთვის `s_tg2`)
```
🐏 A Telegram game built on the Golden Fleece myth.
Grab gold, rob anyone heavier than you, and bank it in a vault before the lighter ones rob you.
Hold it longer for up to ×3 score. Rounds take 2½ minutes. Free, no install.
▶ https://t.me/HoldorTDBot/play?startapp=s_tg1
```

**G3, კვირის შეჯამება** (მხოლოდ ნამდვილი ციფრით, Ladder-ის ეკრანიდან; ციფრი თუ არ გაქვს, მეორე ხაზი ამოშალე)
```
🇬🇪 Weekly country duel in FLEECE: Georgia is #__ on the ladder tonight.
The week closes Monday 04:00 Tbilisi time. One round is 2½ minutes. Help us climb 👇
https://t.me/HoldorTDBot/play?startapp=s_tg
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
ოქრო ატარე → მამრავლი ×3-მდე იზრდება → შეინახე, სანამ მსუბუქები გაგძარცვავენ.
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
- სერვერიდან (მე ამოვიღებ, როცა მომწერ „მეტრიკა“): ახალი პროფილები, რაუნდები, D1. თუ `src_set` უკვე ჩართულია, `v_sources` არხების მიხედვით.
- გადაწყვეტილება `plan.md`-ის მე-6 თავით (GO / NO-GO). ფასიან არხზე მეტ ფულს მხოლოდ მაშინ ვხარჯავთ, თუ D1 ≥ 30%.
