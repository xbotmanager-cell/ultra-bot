import { createServer } from 'node:http';
import pino from 'pino';
import * as baileys from '@whiskeysockets/baileys';
import { loadConfig } from './config.js';
import { Supabase } from './supabase.js';
import { SessionController } from './sessionController.js';
import { VieBet } from './viebet.js';
import { Store } from './store.js';
import { Poster } from './poster.js';
import { Settings } from './settings.js';
import { handleCommand } from './commands.js';
import { pairPageHtml } from './pairPage.js';
import { startScheduler } from './scheduler.js';
import { AiChannel } from './aiChannel.js';

const cfg = loadConfig();
cfg.winSticker = process.env.WIN_STICKER_URL || process.env.WIN_STICKER_FILE || '';
const db = new Supabase(cfg.supabaseUrl, cfg.supabaseKey);
await db.select('bot_settings', '?select=key&limit=1');
console.log('Supabase connected ✅');
const settings = new Settings(db, cfg);
await settings.load(true);
const session = new SessionController(cfg, db, baileys, pino({ level: 'silent' }));
const poster = new Poster(cfg, { session, viebet: new VieBet(cfg, fetch, settings), store: new Store(db), db, settings });
const store = poster.store;
session.onMessage = msg => handleCommand({ cfg, settings, session, poster, store }, msg);
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(resolve => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch { resolve({}); } }); });
const pairAuthed = req => !cfg.pairToken || req.headers['x-pair-token'] === cfg.pairToken || new URL(req.url, 'http://x').searchParams.get('token') === cfg.pairToken;
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (path === '/' || path === '/pair') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(pairPageHtml()); }
    if (path === '/pair/status') {
      let qrDataUrl = null;
      if (session.qr && !session.connected) { try { qrDataUrl = await (await import('qrcode')).default.toDataURL(session.qr, { width: 480, margin: 1 }); } catch {} }
      return json(res, 200, { connected: session.connected, registered: session.registered, pairingCode: session.pairingCode, botNumber: session.pairedNumber, qrDataUrl, channel: session.channelJid });
    }
    if (path === '/pair/code' && req.method === 'POST') {
      if (!pairAuthed(req)) return json(res, 401, { ok: false, error: 'Pair token si sahihi' });
      const { number } = await readBody(req);
      return json(res, 200, { ok: true, code: await session.requestCode(number) });
    }
    if (path === '/health') { const s = await settings.load(); return json(res, 200, { ok: true, whatsapp: session.connected, channel: session.channelJid, enabled: s.enabled, prefix: s.prefix, slipsPerDay: s.slips_per_day, times: await settings.effectiveTimes() }); }
    if (path === '/settings' && req.method === 'GET') { const s = { ...(await settings.load(true)) }; s.viebet_token = s.viebet_token ? '••••set' : ''; s.bot_claim_secret = s.bot_claim_secret ? '••••set' : ''; return json(res, 200, s); }
    if (path === '/settings' && req.method === 'POST') {
      if (!pairAuthed(req)) return json(res, 401, { ok: false, error: 'Token si sahihi' });
      const body = await readBody(req);
      for (const [k, v] of Object.entries(body)) await settings.set(k, v);
      return json(res, 200, { ok: true, settings: await settings.load(true) });
    }
    if (path === '/post-now' && req.method === 'POST') { const slip = await poster.generateAndPostSlip(); return json(res, 200, { ok: true, code: slip.bookingCode }); }
    res.writeHead(404); res.end();
  } catch (e) { return json(res, 500, { ok: false, error: e.message }); }
}).listen(cfg.port, () => console.log(`Pair page: http://localhost:${cfg.port}/pair Health: /health`));
await session.start();
// Auto-connect to VieBet: first device auto-trusted + locked, token issued
// automatically. Retry until WhatsApp paired (bot number known) + VieBet up.
const viebetClient = poster.viebet;
const tryAutoConnect = async () => {
  try { await viebetClient.ensureConnected(); console.log('VieBet auto-connected ✅ (admin power, no key)'); return true; }
  catch (e) { console.log('VieBet auto-connect pending:', e.message); return false; }
};
if (!(await tryAutoConnect())) {
  const timer = setInterval(async () => { if (await tryAutoConnect()) clearInterval(timer); }, 30000);
}
startScheduler(cfg, poster, db, settings, new AiChannel(cfg, { session, poster, settings, db }));
const s = await settings.load();
console.log(`Scheduler: ${s.slips_per_day} slips/day at ${(await settings.effectiveTimes()).join(', ')} EAT, prefix "${s.prefix}", enabled=${s.enabled}`);
