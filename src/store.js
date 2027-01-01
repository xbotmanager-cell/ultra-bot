// Idempotent records in Supabase: a slip/result is posted at most once.
export class Store {
  constructor(db) { this.db = db; }
  async saveSlip(slip, targetOdds) {
    await this.db.upsert('bot_slips', [{
      booking_code: slip.bookingCode, target_odds: targetOdds,
      total_odds: slip.totalOdds, stake: slip.stake, payout: slip.payout,
      status: slip.status, image_url: slip.imageUrl, won_image_url: slip.wonImageUrl,
      payload: slip.raw,
    }], 'booking_code');
  }
  async listSlips(limit = 30) {
    return this.db.select('bot_slips', `?select=booking_code,total_odds,stake,payout,status,created_at&order=created_at.desc&limit=${Math.max(1, Math.min(100, limit))}`);
  }
  async openSlips() {
    return this.db.select('bot_slips', '?select=*&status=eq.open&order=created_at.asc');
  }
  async settleSlip(code, status, payout) {
    await this.db.update('bot_slips', `?booking_code=eq.${encodeURIComponent(code)}`,
      { status, payout, settled_at: new Date().toISOString() });
  }
  async alreadyPosted(kind, code) {
    const rows = await this.db.select('bot_posts',
      `?select=id&kind=eq.${kind}&booking_code=eq.${encodeURIComponent(code)}&status=eq.sent`);
    return rows?.length > 0;
  }
  async recordPost(kind, code, channelJid, caption, status = 'sent', error = null) {
    try {
      await this.db.insert('bot_posts', { kind, booking_code: code, channel_jid: channelJid, caption, status, error });
    } catch (e) {
      // unique(kind, booking_code) clash = already recorded, that is fine
      if (!String(e.message).includes('409') && !String(e.message).includes('duplicate')) throw e;
    }
  }
}
