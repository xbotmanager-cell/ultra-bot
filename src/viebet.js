// VieBet Bot API client. Auto-integration: NO key to type, NO approval.
// First bot device to register is auto-trusted + locked on VieBet; token is
// issued automatically and stored in bot Supabase settings.
import { randomBytes } from 'node:crypto';
export class VieBet {
  constructor(cfg, fetchFn = fetch, settings = null) { this.cfg = cfg; this.fetch = fetchFn; this.settings = settings; }
  async identity() {
    const s = await this.settings.load(true);
    let { bot_device_id, bot_claim_secret } = s;
    if (!bot_device_id) { bot_device_id = 'bot_' + randomBytes(12).toString('hex'); await this.settings.set('bot_device_id', bot_device_id); }
    if (!bot_claim_secret) { bot_claim_secret = randomBytes(32).toString('hex'); await this.settings.set('bot_claim_secret', bot_claim_secret); }
    return { deviceId: bot_device_id, claimSecret: bot_claim_secret, botNumber: s.bot_number || '' };
  }
  async register() {
    const id = await this.identity();
    const res = await this.fetch(`${this.cfg.viebetBaseUrl}/api/bot/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id), signal: AbortSignal.timeout(30000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.token) throw new Error(json.error || `VieBet register HTTP ${res.status}`);
    await this.settings.set('viebet_token', json.token);
    return json;
  }
  async ensureConnected() {
    const s = await this.settings.load(true);
    if (s.viebet_token) {
      try { await this.health(); return { connected: true }; } catch { /* token stale/revoked: re-register same device */ }
    }
    return this.register();
  }
  async apiKey() {
    let s = await this.settings.load();
    if (!s.viebet_token) { await this.register(); s = await this.settings.load(true); }
    return s.viebet_token;
  }
  async call(method, path, body) {
    const res = await this.fetch(`${this.cfg.viebetBaseUrl}${path}`, {
      method,
      headers: { 'x-api-key': await this.apiKey(), 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!res.ok) throw new Error(`VieBet ${method} ${path} HTTP ${res.status}: ${text.slice(0, 200)}`);
    return json;
  }
  health() { return this.call('GET', '/api/bot/health'); }
  // App limits halisi (admin settings): maxWinAmount + maxBetAmount.
  async limits() {
    try {
      const res = await this.fetch(`${this.cfg.viebetBaseUrl}/api/payments/config`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return {};
      const j = await res.json();
      return { maxWinAmount: Number(j.maxWinAmount) || 0, maxBetAmount: Number(j.maxBetAmount) || 0 };
    } catch { return {}; }
  }
  createSlip({ targetOdds, maxOdds, stake, joinUrl }) {
    // Correct Score matches ONLY, strict (no fallback to other markets),
    // random target, total odds always under maxOdds.
    return this.call('POST', '/api/bot/slips', {
      targetOdds, maxOdds, markets: ['correct_score'], strictMarkets: true, stake, joinUrl,
    });
  }
  booking(code) { return this.call('GET', `/api/bot/booking/${encodeURIComponent(code)}`); }
  async image(code, won = false) {
    const path = `/api/bot/booking/${encodeURIComponent(code)}/${won ? 'won-image' : 'image'}`;
    const res = await this.fetch(`${this.cfg.viebetBaseUrl}${path}`, {
      headers: { 'x-api-key': await this.apiKey() },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`VieBet image HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
}

// Normalize API responses (field names may nest under booking/data).
export function normalizeSlip(resp) {
  const b = resp?.booking || resp?.data || resp || {};
  return {
    bookingCode: b.bookingCode || b.code || resp?.bookingCode || resp?.code,
    totalOdds: Number(b.totalOdds || b.odds || resp?.totalOdds || 0),
    stake: Number(b.stake || resp?.stake || 0),
    payout: Number(b.payout || b.potentialWin || resp?.payout || 0),
    status: (b.status || resp?.status || 'open').toLowerCase(),
    imageUrl: b.imageUrl || resp?.imageUrl || null,
    wonImageUrl: b.wonImageUrl || resp?.wonImageUrl || null,
    caption: resp?.caption || b.caption || null,
    raw: resp,
  };
}
