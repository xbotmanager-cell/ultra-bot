import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { slipCaption, resultCaption } from '../src/caption.js';
import { groqHeadline } from '../src/groq.js';
import { normalizeSlip } from '../src/viebet.js';
import { useSupabaseAuthState } from '../src/authState.js';
import { duePostTime } from '../src/scheduler.js';

test('config fail-fast + publishable key rejected', () => {
  assert.throws(() => loadConfig({}), /Missing env/);
  assert.throws(() => loadConfig({
    SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_abc',
    WHATSAPP_CHANNEL_JID: '1@newsletter',
  }), /publishable/);
});

test('caption exact format', () => {
  const c = slipCaption({ totalOdds: 55.28, stake: 5000, payout: 243832, bookingCode: 'VB6CF4F3', joinUrl: 'https://tinyurl.com/BETNowyuo' });
  assert.match(c, /ODDS 55\+ ZIMEWAKA/);
  assert.match(c, /Odds: 55\.28/);
  assert.match(c, /Stake: TSh 5,000/);
  assert.match(c, /Target: TSh 243k\+/);
  assert.match(c, /Code: VB6CF4F3/);
  assert.match(c, /18\+ pekee/);
  assert.match(resultCaption({ status: 'won', totalOdds: 26.11, stake: 10000, payout: 230968, bookingCode: 'VB1', joinUrl: 'x' }), /Payout: TSh 230,968/);
});

test('groq fallback without key', async () => {
  assert.equal(await groqHeadline({ groqApiKey: '' }, 'slip', { totalOdds: 55 }), null);
});

test('normalize slip', () => {
  const s = normalizeSlip({ booking: { code: 'VB9', odds: 55.28, stake: 5000, payout: 243832, status: 'OPEN' } });
  assert.equal(s.bookingCode, 'VB9'); assert.equal(s.status, 'open');
});

test('auth state round-trip on mock Supabase', async () => {
  const rows = new Map();
  const db = {
    select: async (_t, q) => {
      const key = decodeURIComponent(q.split('key=eq.')[1]);
      return rows.has(key) ? [{ value: rows.get(key) }] : [];
    },
    upsert: async (_t, [row]) => rows.set(row.key, row.value),
    remove: async (_t, q) => rows.delete(decodeURIComponent(q.split('key=eq.')[1])),
  };
  const lib = {
    initAuthCreds: () => ({ me: null }),
    BufferJSON: { replacer: (_k, v) => v, reviver: (_k, v) => v },
    proto: { Message: { AppStateSyncKeyData: { fromObject: v => v } } },
  };
  const { state, saveCreds } = await useSupabaseAuthState(db, 's1', lib);
  await saveCreds();
  await state.keys.set({ 'pre-key': { 1: { key: 'abc' }, 2: null } });
  const got = await state.keys.get('pre-key', ['1']);
  assert.equal(got['1'].key, 'abc');
  const again = await useSupabaseAuthState(db, 's1', lib);
  assert.ok(again.state.creds);
});

test('scheduler due time EAT', () => {
  const cfg = { postTimesEat: ['09:00'] };
  // 06:00 UTC = 09:00 EAT
  const d = new Date('2027-01-02T06:00:00Z');
  assert.ok(duePostTime(cfg, null, d));
  assert.equal(duePostTime(cfg, duePostTime(cfg, null, d), d), null);
});

import { effectiveTimes, Settings } from '../src/settings.js';
import { handleCommand } from '../src/commands.js';
import { pairPageHtml } from '../src/pairPage.js';

test('slips per day effective times', () => {
  assert.deepEqual(effectiveTimes(['09:00','15:00','20:00'], 2), ['09:00','15:00']);
  assert.equal(effectiveTimes(['09:00'], 4).length, 4);
  assert.deepEqual(effectiveTimes(['09:00'], 0), []);
});

test('commands prefix + setslips/setprompt in Supabase settings', async () => {
  const rows = new Map();
  const db = {
    select: async () => [...rows].map(([key, value]) => ({ key, value })),
    upsert: async (_t, [row]) => rows.set(row.key, row.value),
  };
  const cfg = { prefix: '.', postTimesEat: ['09:00','15:00','20:00'], maxOdds: 100, stake: 5000, joinUrl: 'x',  };
  const settings = new Settings(db, cfg);
  const sent = [];
  const session = { connected: true, pairedNumber: '255700000000', channelJid: '120363@newsletter', sock: { sendMessage: async (jid, c) => sent.push(c.text) } };
  const poster = { generateAndPostSlip: async () => ({ bookingCode: 'VB1', totalOdds: 55.1 }) };
  const msg = text => ({ key: { remoteJid: '255700000000@s.whatsapp.net', fromMe: false }, message: { conversation: text } });
  assert.equal(await handleCommand({ cfg, settings, session, poster }, msg('.stop')), true);
  assert.equal(rows.get('enabled'), false);
  await handleCommand({ cfg, settings, session, poster }, msg('.start'));
  assert.equal(rows.get('enabled'), true);
  await handleCommand({ cfg, settings, session, poster }, msg('.setslips 5'));
  assert.equal(rows.get('slips_per_day'), 5);
  await handleCommand({ cfg, settings, session, poster }, msg('.setprompt slip Headline kali odds {odds}'));
  assert.match(rows.get('ai_prompt_slip'), /Headline kali/);
  await handleCommand({ cfg, settings, session, poster }, msg('.setprefix !'));
  assert.equal(rows.get('prefix'), '!');
  assert.equal(await handleCommand({ cfg, settings, session, poster }, msg('.status')), false);
  assert.equal(await handleCommand({ cfg, settings, session, poster }, msg('!status')), true);
  assert.ok(sent.length >= 5);
});

test('random target odds under max + setodds sets max_odds', async () => {
  const { randomTargetOdds } = await import('../src/settings.js');
  for (let i = 0; i < 200; i++) {
    const t = randomTargetOdds(100);
    assert.ok(t >= 20 && t < 100, `target ${t}`);
  }
  assert.ok(randomTargetOdds(50, () => 0.999) < 50);
  assert.notEqual(randomTargetOdds(100, () => 0), randomTargetOdds(100, () => 1));
  const rows = new Map();
  const db = { select: async () => [...rows].map(([key, value]) => ({ key, value })), upsert: async (_t, [row]) => rows.set(row.key, row.value) };
  const cfg = { prefix: '.', postTimesEat: ['09:00'], maxOdds: 100, stake: 5000, joinUrl: 'x',  };
  const settings = new Settings(db, cfg);
  const session = { connected: true, pairedNumber: '255700000000', channelJid: 'x', sock: { sendMessage: async () => {} } };
  const msg = text => ({ key: { remoteJid: '255700000000@s.whatsapp.net', fromMe: false }, message: { conversation: text } });
  await handleCommand({ cfg, settings, session, poster: {} }, msg('.setodds 80'));
  assert.equal(rows.get('max_odds'), 80);
});

test('pair page html', () => {
  assert.match(pairPageHtml(), /Pair WhatsApp/);
  assert.match(pairPageHtml(), /\/pair\/status/);
});

test('no bot/owner/viebet env + auto-connect register (no key typed)', async () => {
  const cfg = loadConfig({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x', WHATSAPP_CHANNEL_INVITE: 'https://whatsapp.com/channel/x' });
  assert.equal(cfg.botNumber, undefined); assert.equal(cfg.ownerNumbers, undefined); assert.equal(cfg.viebetApiKey, undefined);
  const rows = new Map([['bot_number', '255700000000']]);
  const db = { select: async () => [...rows].map(([key, value]) => ({ key, value })), upsert: async (_t, [row]) => rows.set(row.key, row.value) };
  const settings = new Settings(db, { prefix: '.', postTimesEat: ['09:00'] });
  const { VieBet } = await import('../src/viebet.js');
  let registered = null;
  const fetchFn = async (url, opts) => {
    if (url.endsWith('/api/bot/register')) { registered = JSON.parse(opts.body); return { ok: true, json: async () => ({ ok: true, token: 'vb_live_auto123' }) }; }
    return { ok: true, text: async () => JSON.stringify({ ok: true }) };
  };
  const vb = new VieBet({ viebetBaseUrl: 'https://viebet.example' }, fetchFn, settings);
  await vb.ensureConnected();
  assert.ok(registered.deviceId.startsWith('bot_')); assert.ok(registered.claimSecret.length >= 24);
  assert.equal(registered.botNumber, '255700000000');
  assert.equal(rows.get('viebet_token'), 'vb_live_auto123');
  // .setkey is gone
  const session = { connected: true, pairedNumber: '255700000000', sock: { sendMessage: async () => {} } };
  const msg = { key: { remoteJid: '255700000000@s.whatsapp.net', fromMe: true }, message: { conversation: '.setkey vb_live_x' } };
  assert.equal(await handleCommand({ cfg: {}, settings, session, poster: {} }, msg), false);
});

import { parseSendMkeka } from '../src/commands.js';
import { randomStake, capStakeForPayout } from '../src/settings.js';
import { sanitizeHype } from '../src/groq.js';
import { fallbackPlan, parseAiPlan, swahiliTime } from '../src/aiChannel.js';

test('.sendmkeka parse o=odds b=bet', () => {
  assert.deepEqual(parseSendMkeka('20o 4500b'), { odds: 20, stake: 4500 });
  assert.deepEqual(parseSendMkeka('4500b 20o'), { stake: 4500, odds: 20 });
  assert.deepEqual(parseSendMkeka(''), {});
});
test('stake random under 50000, si 5000 fixed + payout cap', () => {
  const vals = new Set();
  for (let i = 0; i < 200; i++) { const v = randomStake(50000); assert.ok(v >= 100 && v < 50000); vals.add(v); }
  assert.ok(vals.size > 50);
  // maxWin 50M, odds 100 -> stake max 500k; maxBet inakata zaidi
  assert.equal(capStakeForPayout(600000, 100, { maxWinAmount: 50000000, maxBetAmount: 15550000 }), 500000);
  assert.equal(capStakeForPayout(4500, 20, { maxWinAmount: 50000000, maxBetAmount: 15550000 }), 4500);
  assert.ok(capStakeForPayout(49900, 100, { maxWinAmount: 1000000 }) * 100 <= 1000000);
});
test('hype sanitize: hakuna jina/namba/admin', () => {
  assert.equal(sanitizeHype('wanangu tuko sambamba 🔥'), 'wanangu tuko sambamba 🔥');
  assert.equal(sanitizeHype('Micknella amesema'), null);
  assert.equal(sanitizeHype('piga 255712345678'), null);
  assert.equal(sanitizeHype('admin panel iko tayari'), null);
});
test('ai plan parse + fallback + swahili time', () => {
  assert.equal(swahiliTime('11:00'), 'saa tano kamili asubuhi');
  assert.equal(swahiliTime('17:00'), 'saa kumi na moja kamili jioni');
  const p = parseAiPlan('{"slips":[{"time":"17:00","odds":20},{"time":"19:30","odds":45}],"hype":["16:00"]}',
    { date: '2027-01-01', maxSlips: 3, maxOdds: 100, nowHHMM: '12:00' });
  assert.equal(p.slips.length, 2); assert.equal(p.slips[0].odds, 20);
  assert.equal(parseAiPlan('si json', { date: 'x', maxSlips: 3, maxOdds: 100, nowHHMM: '12:00' }), null);
  const f = fallbackPlan({ date: '2027-01-01', maxSlips: 3, maxOdds: 100, nowHHMM: '08:00' });
  assert.ok(f.slips.length >= 1 && f.slips.length <= 3);
  assert.ok(f.slips.every(s => s.odds < 100 && s.time > '08:00'));
});
test('.mikeka + .ai on/off + .sendmkeka commands', async () => {
  const rows = new Map();
  const db = { select: async () => [...rows].map(([key, value]) => ({ key, value })), upsert: async (_t, [row]) => rows.set(row.key, row.value) };
  const cfg = { prefix: '.', postTimesEat: ['09:00'], maxOdds: 100, stake: 5000, joinUrl: 'x' };
  const settings = new Settings(db, cfg);
  const sent = [];
  const session = { connected: true, pairedNumber: '255700000000', channelJid: 'x', sock: { sendMessage: async (j, c) => sent.push(c.text) } };
  let posted = null;
  const poster = { generateAndPostSlip: async opts => { posted = opts; return { bookingCode: 'VB2', totalOdds: 20.5, stake: opts.stake || 12300 }; } };
  const store = { listSlips: async () => [{ booking_code: 'VB1', total_odds: 55.28, stake: 5000, status: 'won', created_at: '2027-01-01T06:00:00Z' }] };
  const msg = text => ({ key: { remoteJid: '255700000000@s.whatsapp.net', fromMe: true }, message: { conversation: text } });
  await handleCommand({ cfg, settings, session, poster, store }, msg('.mikeka'));
  assert.match(sent.at(-1), /VB1.*55\.28.*WON/);
  await handleCommand({ cfg, settings, session, poster, store }, msg('.ai on'));
  assert.equal(rows.get('ai_channel_enabled'), true);
  await handleCommand({ cfg, settings, session, poster, store }, msg('.ai off'));
  assert.equal(rows.get('ai_channel_enabled'), false);
  await handleCommand({ cfg, settings, session, poster, store }, msg('.sendmkeka 20o 4500b'));
  assert.deepEqual(posted, { targetOdds: 20, stake: 4500 });
});

test('language: bot English, AI channel Swahili', async () => {
  const html = pairPageHtml();
  assert.match(html, /Pair the bot number with WhatsApp/);
  assert.doesNotMatch(html, /Weka namba|zinahifadhiwa/);
  const { DEFAULT_PROMPTS } = await import('../src/settings.js');
  assert.match(DEFAULT_PROMPTS.hype, /Swahili street slang only/);
  assert.match(DEFAULT_PROMPTS.slip, /Swahili only, no English/);
});

import { reactToChannelPost, CHANNEL_REACTION_EMOJIS } from '../src/channelReact.js';
test('channel auto-react random emoji each post', async () => {
  const reactions = [];
  const sock = { newsletterReactMessage: async (...a) => reactions.push(a) };
  const msg = { key: { remoteJid: '120363@newsletter', server_id: '7' } };
  assert.equal(await reactToChannelPost(sock, msg, '120363@newsletter', () => 0), true);
  assert.equal(await reactToChannelPost(sock, msg, '120363@newsletter', () => 0.999), true);
  assert.ok(CHANNEL_REACTION_EMOJIS.includes(reactions[0][2]));
  assert.notEqual(reactions[1][2], reactions[0][2]);
  assert.equal(await reactToChannelPost(sock, { key: { remoteJid: '2557@s.whatsapp.net', server_id: '1' } }, null), false);
});
