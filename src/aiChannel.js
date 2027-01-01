// Channel AI (.ai on): AI inaamua mikeka mingapi leo + muda gani (EAT),
// plan inahifadhiwa Supabase bot_settings.ai_plan. Kabla ya mkeka inatangaza
// "wanangu saa X kamili natuma MKEKA umevuja odds Y+" kisha muda ukifika
// inatuma kweli. Hype messages fupi za mtaani katikati. Hakuna jina/namba/
// admin/system kwenye messages (sanitizeHype inazuia).
import { groqText, hypeMessage, sanitizeHype } from './groq.js';
import { eatNow } from './scheduler.js';
import { randomTargetOdds } from './settings.js';

export const eatDateKey = (d = new Date()) => {
  const e = eatNow(d);
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`;
};
export const eatHHMM = (d = new Date()) => {
  const e = eatNow(d);
  return `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}`;
};
const toMins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const toHHMM = mins => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

// Saa kwa Kiswahili: 17:00 -> "saa kumi na moja jioni", 11:00 -> "saa tano asubuhi"
export function swahiliTime(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  const names = ['saa sita', 'saa saba', 'saa nane', 'saa tisa', 'saa kumi', 'saa kumi na moja',
    'saa kumi na mbili', 'saa moja', 'saa mbili', 'saa tatu', 'saa nne', 'saa tano'];
  const base = names[h % 12];
  const part = h < 5 ? 'usiku' : h < 12 ? 'asubuhi' : h < 16 ? 'mchana' : h < 19 ? 'jioni' : 'usiku';
  return m ? `${base} na dakika ${m} ${part}` : `${base} kamili ${part}`;
}

export function fallbackPlan({ date, maxSlips, maxOdds, nowHHMM }) {
  const max = Math.max(1, Math.min(24, Number(maxSlips) || 3));
  const count = 1 + Math.floor(Math.random() * max); // AI/fallback inaamua mingapi
  const start = Math.max(toMins('08:00'), toMins(nowHHMM) + 20);
  const end = toMins('22:00');
  const slips = [];
  if (start < end) {
    for (let i = 0; i < count; i++) {
      const t = Math.round((start + ((end - start) * (i + Math.random() * 0.7)) / count) / 5) * 5;
      slips.push({ time: toHHMM(Math.min(end, t)), odds: Math.floor(randomTargetOdds(maxOdds)), announced: false, sent: false });
    }
  }
  const hype = slips.map(s => ({ time: toHHMM(Math.max(toMins('08:00'), toMins(s.time) - 45)), sent: false }))
    .filter(h => h.time > nowHHMM);
  return { date, slips: [...new Map(slips.map(s => [s.time, s])).values()].sort((a, b) => a.time.localeCompare(b.time)), hype };
}

export function parseAiPlan(text, { date, maxSlips, maxOdds, nowHHMM }) {
  try {
    const j = JSON.parse(String(text).match(/\{[\s\S]*\}/)[0]);
    const slips = (j.slips || [])
      .filter(s => /^\d{2}:\d{2}$/.test(s.time) && s.time > nowHHMM && s.time <= '22:30')
      .slice(0, Math.max(1, Number(maxSlips) || 3))
      .map(s => ({ time: s.time, odds: Math.max(2, Math.min(Math.floor(maxOdds) - 1, Math.floor(Number(s.odds) || randomTargetOdds(maxOdds)))), announced: false, sent: false }))
      .sort((a, b) => a.time.localeCompare(b.time));
    if (!slips.length) return null;
    const hype = (j.hype || []).filter(t => /^\d{2}:\d{2}$/.test(t) && t > nowHHMM)
      .slice(0, 6).map(time => ({ time, sent: false }));
    return { date, slips, hype };
  } catch { return null; }
}

export class AiChannel {
  constructor(cfg, { session, poster, settings, db }) {
    Object.assign(this, { cfg, session, poster, settings, db });
  }
  async ensurePlan(s) {
    const date = eatDateKey();
    if (s.ai_plan?.date === date) return s.ai_plan;
    const nowHHMM = eatHHMM();
    const prompt = (s.ai_prompt_plan || '')
      .replaceAll('{maxOdds}', String(s.max_odds)).replaceAll('{maxSlips}', String(s.slips_per_day));
    const aiText = await groqText(this.cfg, `${prompt}\nToday ${date}, now ${nowHHMM} EAT. Future times only.`, { maxTokens: 200 });
    const plan = parseAiPlan(aiText, { date, maxSlips: s.slips_per_day, maxOdds: s.max_odds, nowHHMM })
      || fallbackPlan({ date, maxSlips: s.slips_per_day, maxOdds: s.max_odds, nowHHMM });
    await this.settings.set('ai_plan', plan);
    await this.db.log('info', 'ai plan created', { date, slips: plan.slips });
    return plan;
  }
  async tick() {
    const s = await this.settings.load();
    if (!s.enabled || !s.ai_channel_enabled) return;
    const plan = await this.ensurePlan(s);
    const now = eatHHMM();
    let changed = false;
    for (const h of plan.hype || []) {
      if (!h.sent && now >= h.time) {
        h.sent = true; changed = true;
        await this.session.sendToChannel({ text: await hypeMessage(this.cfg, s.ai_prompt_hype) });
      }
    }
    for (const slip of plan.slips || []) {
      // Tangaza dakika 15 kabla (au mara moja kama muda umekaribia)
      if (!slip.announced && !slip.sent && toMins(now) >= toMins(slip.time) - 15 && now < slip.time) {
        slip.announced = true; changed = true;
        const fallback = `wanangu ${swahiliTime(slip.time)} natuma MKEKA umevuja odds ${slip.odds}+ 🔥👀`;
        const ai = sanitizeHype(await groqText(this.cfg,
          `${s.ai_prompt_hype}\nAnnounce in Swahili street slang only: ${swahiliTime(slip.time)} you send a leaked slip (MKEKA umevuja) odds ${slip.odds}+. Example: "${fallback}"`));
        await this.session.sendToChannel({ text: ai && ai.includes(String(slip.odds)) ? ai : fallback });
      }
      if (!slip.sent && now >= slip.time) {
        slip.sent = true; slip.announced = true; changed = true;
        await this.settings.set('ai_plan', plan); // save kabla, kuzuia double
        await this.poster.generateAndPostSlip({ targetOdds: slip.odds });
      }
    }
    if (changed) await this.settings.set('ai_plan', plan);
  }
}
