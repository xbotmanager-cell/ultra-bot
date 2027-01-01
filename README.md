# VieBet WhatsApp Bot 🤖⚽

Baileys WhatsApp bot: inaunda mikeka VieBet kwa API, inatuma booking image + caption kwenye WhatsApp channel, mechi zikiisha inatuma WON/LOST image. **Data yote Supabase** (sessions, slips, posts, settings, logs) — hakuna disk, hakuna Firebase. Groq AI inaandika headlines fupi (bila key inatumia template). Stickers zinatumika.

## Setup
1. Supabase mpya ya bot: run `sql/001_bot_schema.sql` kwenye SQL Editor.
2. VieBet Admin → API Keys: tengeneza key (scope All), copy mara moja.
3. Weka env (tazama `.env.example`): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret key ya bot project), `VIEBET_API_KEY`, `BOT_NUMBER`, `WHATSAPP_CHANNEL_JID` (au `WHATSAPP_CHANNEL_INVITE`), `GROQ_API_KEY` (optional).
4. Bot number lazima iwe **admin wa channel**.

## Run (one command)
```bash
npm install && npm start
```
Pairing: code itaonekana kwenye logs (WhatsApp → Linked devices → Link with phone number), au QR kama `BOT_NUMBER` haijawekwa. Session inahifadhiwa Supabase, restart hailazimishi kupair tena.

## Env
| Name | Maana |
|---|---|
| SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY | Bot Supabase project (mpya, tofauti na VieBet) |
| VIEBET_BASE_URL / VIEBET_API_KEY | VieBet Bot API |
| BOT_NUMBER | Namba ya bot, mfano 2557xxxxxxxx |
| WHATSAPP_CHANNEL_JID | `120363...@newsletter` au tumia WHATSAPP_CHANNEL_INVITE link |
| GROQ_API_KEY / GROQ_MODEL | AI headlines (optional) |
| TARGET_ODDS / STAKE | Default 55 / 5000 |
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
