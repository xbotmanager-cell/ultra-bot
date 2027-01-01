import { slipCaption, resultCaption } from './caption.js';
import { groqHeadline } from './groq.js';
import { normalizeSlip } from './viebet.js';
import { sendSticker } from './stickers.js';

export class Poster {
  constructor(cfg, { session, viebet, store, db }) {
    Object.assign(this, { cfg, session, viebet, store, db });
  }
  async generateAndPostSlip() {
    const resp = await this.viebet.createSlip({
      targetOdds: this.cfg.targetOdds, stake: this.cfg.stake, joinUrl: this.cfg.joinUrl,
    });
    const slip = normalizeSlip(resp);
    if (!slip.bookingCode) throw new Error('VieBet API returned no booking code');
    await this.store.saveSlip(slip, this.cfg.targetOdds);
    if (await this.store.alreadyPosted('slip', slip.bookingCode)) return slip;
    const headline = await groqHeadline(this.cfg, 'slip', slip);
    const caption = slipCaption({ ...slip, joinUrl: this.cfg.joinUrl, headline });
    const image = await this.viebet.image(slip.bookingCode, false);
    await this.session.sendToChannel({ image, caption });
    await this.store.recordPost('slip', slip.bookingCode, this.session.channelJid, caption);
    await this.db.log('info', 'slip posted', { code: slip.bookingCode, odds: slip.totalOdds });
    return slip;
  }
  async checkResults() {
    const open = await this.store.openSlips();
    for (const row of open || []) {
      try {
        const slip = normalizeSlip(await this.viebet.booking(row.booking_code));
        if (slip.status !== 'won' && slip.status !== 'lost') continue;
        const merged = {
          bookingCode: row.booking_code,
          totalOdds: slip.totalOdds || Number(row.total_odds),
          stake: slip.stake || Number(row.stake),
          payout: slip.payout || Number(row.payout),
          status: slip.status,
        };
        await this.store.settleSlip(row.booking_code, slip.status, merged.payout);
        if (await this.store.alreadyPosted(slip.status, row.booking_code)) continue;
        const headline = await groqHeadline(this.cfg, slip.status, merged);
        const caption = resultCaption({ ...merged, joinUrl: this.cfg.joinUrl, headline });
        const image = await this.viebet.image(row.booking_code, slip.status === 'won');
        await this.session.sendToChannel({ image, caption });
        await this.store.recordPost(slip.status, row.booking_code, this.session.channelJid, caption);
        if (slip.status === 'won' && this.cfg.winSticker) {
          try { await sendSticker(this.session.sock, this.session.channelJid, this.cfg.winSticker); } catch { /* sticker optional */ }
        }
        await this.db.log('info', 'result posted', { code: row.booking_code, status: slip.status });
      } catch (e) {
        await this.db.log('error', 'result check failed', { code: row.booking_code, error: e.message });
      }
    }
  }
}
