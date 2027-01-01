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
    VIEBET_API_KEY: 'vb_live_x', WHATSAPP_CHANNEL_JID: '1@newsletter',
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
