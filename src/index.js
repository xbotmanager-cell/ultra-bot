import { createServer } from 'node:http';
import pino from 'pino';
import * as baileys from '@whiskeysockets/baileys';
import { loadConfig } from './config.js';
import { Supabase } from './supabase.js';
import { SessionController } from './sessionController.js';
import { VieBet } from './viebet.js';
import { Store } from './store.js';
import { Poster } from './poster.js';
import { startScheduler } from './scheduler.js';

const cfg = loadConfig(); // fail fast: missing keys = exit
cfg.winSticker = process.env.WIN_STICKER_URL || process.env.WIN_STICKER_FILE || '';
const db = new Supabase(cfg.supabaseUrl, cfg.supabaseKey);

// Verify Supabase keys/grants before anything else.
await db.select('bot_settings', '?select=key&limit=1');
console.log('Supabase connected ✅');

const session = new SessionController(cfg, db, baileys, pino({ level: 'silent' }));
const poster = new Poster(cfg, { session, viebet: new VieBet(cfg), store: new Store(db), db });

createServer(async (req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, whatsapp: session.connected, channel: session.channelJid }));
  }
  if (req.url === '/post-now' && req.method === 'POST') {
    try { const slip = await poster.generateAndPostSlip(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, code: slip.bookingCode })); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: false, error: e.message })); }
  }
  res.writeHead(404); res.end();
}).listen(cfg.port, () => console.log(`Health on :${cfg.port}/health`));

await session.start();
startScheduler(cfg, poster, db);
console.log(`Scheduler: slips at ${cfg.postTimesEat.join(', ')} EAT, results every ${cfg.resultCheckMinutes} min`);
