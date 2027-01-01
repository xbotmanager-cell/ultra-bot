import { slipCaption, resultCaption } from './caption.js';
import { groqHeadline } from './groq.js';
import { normalizeSlip } from './viebet.js';
import { sendSticker } from './stickers.js';
import { randomTargetOdds, randomStake, capStakeForPayout } from './settings.js';

export class Poster {
  constructor(cfg, { session, viebet, store, db, settings = null }) {
    Object.assign(this, { cfg, session, viebet, store, db, settings });
  }
  async live() { const s = this.settings ? await this.settings.load() : {}; const maxOdds = Number(s.max_odds ?? this.cfg.maxOdds) || 100; return { maxOdds, targetOdds: randomTargetOdds(maxOdds), stakeMax: s.stake_random_max || 50000, joinUrl: s.join_url || this.cfg.joinUrl, prompts: s, template: s.caption_template || '' }; }
  // opts: {targetOdds, stake} — stake default RANDOM chini ya 50,000 (si 5000),
  // inakatwa kufuata app max win / max bet (VieBet settings halisi).
  async generateAndPostSlip(opts = {}) {
    const live = await this.live();
    const targetOdds = Number(opts.targetOdds) > 1 ? Number(opts.targetOdds) : live.targetOdds;
    const maxOdds = Math.max(live.maxOdds, Math.ceil(targetOdds) + 1);
    let stake = Number(opts.stake) > 0 ? Math.round(Number(opts.stake)) : randomStake(live.stakeMax);
    const limits = this.viebet.limits ? await this.viebet.limits() : {};
    stake = capStakeForPayout(stake, targetOdds, limits);
    const resp = await this.viebet.createSlip({
      targetOdds, maxOdds, stake, joinUrl: live.joinUrl,
    });
    const slip = normalizeSlip(resp);
    if (!slip.bookingCode) throw new Error('VieBet API returned no booking code');
    await this.store.saveSlip(slip, targetOdds);
    if (await this.store.alreadyPosted('slip', slip.bookingCode)) return slip;
    const headline = await groqHeadline({ ...this.cfg, aiPrompt: live.prompts.ai_prompt_slip }, 'slip', slip);
    const caption = live.template ? fillTemplate(live.template, slip, live.joinUrl, headline) : slipCaption({ ...slip, joinUrl: live.joinUrl, headline });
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
        const live = await this.live();
        const headline = await groqHeadline({ ...this.cfg, aiPrompt: live.prompts[`ai_prompt_${slip.status}`] }, slip.status, merged);
        const caption = resultCaption({ ...merged, joinUrl: live.joinUrl, headline });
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

export function fillTemplate(tpl, slip, joinUrl, headline) {
  return tpl.replaceAll('{odds}', Number(slip.totalOdds).toFixed(2))
    .replaceAll('{stake}', Number(slip.stake).toLocaleString('en-US'))
    .replaceAll('{target}', `${Math.floor(Number(slip.payout || 0) / 1000)}k+`)
    .replaceAll('{payout}', Number(slip.payout).toLocaleString('en-US'))
    .replaceAll('{code}', slip.bookingCode).replaceAll('{join}', joinUrl)
    .replaceAll('{headline}', headline || '');
}
