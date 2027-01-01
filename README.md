# VieBet WhatsApp Bot 🤖⚽

Baileys WhatsApp bot: inaunda mikeka VieBet kwa API, inatuma booking image + caption kwenye WhatsApp channel, mechi zikiisha inatuma WON/LOST image. **Data yote Supabase** (sessions, slips, posts, settings, logs) — hakuna disk, hakuna Firebase. Groq AI inaandika headlines fupi (bila key inatumia template). Stickers zinatumika.

## Setup
1. Supabase mpya ya bot: run `sql/001_bot_schema.sql` kwenye SQL Editor.
2. Weka env muhimu tu: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WHATSAPP_CHANNEL_INVITE`, `GROQ_API_KEY`, `MAX_ODDS`.
3. Pair WhatsApp kwenye `/pair` (weka namba hapo). Bot number = namba iliyopairiwa, owner = namba hiyo hiyo (hakuna BOT_NUMBER/OWNER_NUMBER env).
4. **VieBet inaunganishwa automatically:** bot ya kwanza kujisajili inakuwa trusted + locked, token inatolewa yenyewe na kuhifadhiwa Supabase. Hakuna key ya kuandika, hakuna approval. Admin anaweza Revoke/Reset: VieBet Admin → API Keys → WhatsApp Bot Integration.
4. Bot number lazima iwe **admin wa channel**.

## Run (one command)
```bash
npm install && npm start
```
Pairing: fungua `/pair`, weka namba ya bot, ingiza code WhatsApp → Linked devices. Session inahifadhiwa Supabase, restart hailazimishi kupair tena.

## Env
| Name | Maana |
|---|---|
| SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY | Bot Supabase project (mpya, tofauti na VieBet) |
| WHATSAPP_CHANNEL_JID | `120363...@newsletter` au tumia WHATSAPP_CHANNEL_INVITE link |
| GROQ_API_KEY / GROQ_MODEL | AI headlines (optional) |
| MAX_ODDS | Max total odds, default 100. Kila mkeka odds ni RANDOM chini ya max (si 55 fixed), Correct Score matches tu. Badili WhatsApp: `.setodds 100` (Supabase `max_odds`) |
| JOIN_URL | Link ya caption |
| POST_TIMES_EAT | Muda wa kutuma mikeka, mfano `09:00,15:00,20:00` |
| RESULT_CHECK_MINUTES | Kuangalia matokeo, default 5 |
| WIN_STICKER_URL / WIN_STICKER_FILE | Sticker (.webp) baada ya WON (optional) |
| PORT | Health endpoint, default 3000 |

## Endpoints
- `GET /health` — hali ya bot
- `POST /post-now` — tuma mkeka sasa hivi (test)

## Files
- `src/sessionController.js` — pairing, reconnect, channel resolver
- `src/authState.js` — Baileys session ndani ya Supabase
- `src/poster.js` — slip + result posting (idempotent, mara moja tu)
- `src/caption.js` — caption format halisi
- `src/groq.js`, `src/stickers.js`, `src/scheduler.js`, `src/viebet.js`, `src/supabase.js`, `src/store.js`
- `sql/001_bot_schema.sql` — tables + grants

## Test
```bash
npm test
```

## Pairing page
Fungua `http://HOST:PORT/pair` — inaonyesha QR + pairing code, weka namba ya bot upate code. Weka `PAIR_TOKEN` kulinda `/pair/code` na `/settings`.

## Commands (WhatsApp, owner tu)
Prefix inabadilishwa Supabase `bot_settings.prefix` (default `.`), au `.setprefix !`.
Owner ni namba ya bot yenyewe (iliyopairiwa). Tuma commands kutoka namba hiyo.

- `.menu` — commands zote
- `.connect` — unganisha VieBet automatically (hakuna key) / `.status` — hali
- `.start` / `.stop` — washa / simamisha kutuma mikeka (Supabase `enabled`)
- `.status` — hali ya bot
- `.slip` — tuma mkeka sasa hivi (stake random <50,000)
- `.sendmkeka 20o 4500b` — mkeka sasa hivi (o=odds, b=bet amount; bet default random <50,000, payout inafuata app max win)
- `.mikeka` — mikeka yote iliyotumwa (code, odds, stake, status, tarehe)
- `.ai on` / `.ai off` — AI ya channel: hype za mtaani fupi, inapanga mikeka mingapi + muda wa siku (Supabase `ai_plan`), inatangaza "MKEKA umevuja" kabla, inatuma muda ukifika
- `.setslips 3` — mikeka kwa siku (Supabase `slips_per_day`)
- `.settimes 09:00,15:00,20:00` — muda EAT
- `.setodds 100` — max odds (random chini yake) / `.setstake 5000`
- `.prompt` — ona AI prompts
- `.setprompt slip <text {odds}>` — badili AI prompt (Supabase, si hardcoded)

## Settings (Supabase bot_settings, editable)
`enabled`, `prefix`, `slips_per_day`, `post_times_eat`, `max_odds`, `stake`, `join_url`,
`ai_prompt_slip/won/lost/hype/plan`, `ai_channel_enabled`, `ai_plan`, `stake_random_max`, `caption_template`
(empty = format halisi; placeholders `{headline} {odds} {stake} {target} {payout} {code} {join}`).
Env ni defaults za mwanzo tu. `GET/POST /settings` pia inapatikana (POST inahitaji PAIR_TOKEN kama imewekwa).


## Language
Bot commands, replies and pairing page: English only. AI channel messages (hype, announcements, slip captions): Swahili street slang only.
