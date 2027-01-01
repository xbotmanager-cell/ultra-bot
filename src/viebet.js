// VieBet Bot API client.
export class VieBet {
  constructor(cfg, fetchFn = fetch, settings = null) { this.cfg = cfg; this.fetch = fetchFn; this.settings = settings; }
  async apiKey() { const k = this.settings ? (await this.settings.load()).viebet_api_key : ''; if (!k) throw new Error('VieBet haijaunganishwa: tuma .setkey <key> kutoka namba ya bot (Admin -> API Keys, scope All)'); return k; }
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
