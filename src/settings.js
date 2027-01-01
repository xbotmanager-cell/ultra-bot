// All bot settings live in Supabase bot_settings (editable, NOT hardcoded).
// Env values are only first-boot defaults.
export const DEFAULT_PROMPTS = {
  slip: 'Write ONE short exciting Swahili WhatsApp headline (max 8 words, with emojis) for a new betting slip odds {odds}+. No quotes, headline only.',
  won: 'Write ONE short exciting Swahili WhatsApp headline (max 8 words, with emojis) celebrating a won betting slip odds {odds}. No quotes, headline only.',
  lost: 'Write ONE short encouraging Swahili WhatsApp headline (max 8 words, with emojis) after a lost betting slip. No quotes, headline only.',
};

export class Settings {
  constructor(db, cfg) {
    this.db = db;
    this.defaults = {
      enabled: true,                       // .start / .stop
      prefix: cfg.prefix || '.',           // command prefix, e.g. .start
      slips_per_day: cfg.slipsPerDay || (cfg.postTimesEat?.length || 3),
      post_times_eat: cfg.postTimesEat || ['09:00', '15:00', '20:00'],
      target_odds: cfg.targetOdds || 55,
      stake: cfg.stake || 5000,
      join_url: cfg.joinUrl || '',
      ai_prompt_slip: DEFAULT_PROMPTS.slip,
      ai_prompt_won: DEFAULT_PROMPTS.won,
      ai_prompt_lost: DEFAULT_PROMPTS.lost,
      caption_template: '',                // empty = built-in exact format; placeholders {odds} {stake} {target} {code} {join} {headline}
    };
    this.cache = { ...this.defaults };
    this.loadedAt = 0;
  }
  async load(force = false) {
    if (!force && Date.now() - this.loadedAt < 30_000) return this.cache;
    try {
      const rows = await this.db.select('bot_settings', '?select=key,value');
      const out = { ...this.defaults };
      for (const r of rows || []) if (r.key in out || r.key.startsWith('ai_prompt')) out[r.key] = r.value;
      this.cache = out; this.loadedAt = Date.now();
    } catch { /* keep cache/defaults */ }
    return this.cache;
  }
  async get(key) { return (await this.load())[key]; }
  async set(key, value) {
    await this.db.upsert('bot_settings', [{ key, value, updated_at: new Date().toISOString() }], 'key');
    this.cache[key] = value; this.loadedAt = Date.now();
    return value;
  }
  // Effective post times: post_times_eat trimmed/extended to slips_per_day.
  async effectiveTimes() {
    const s = await this.load();
    return effectiveTimes(s.post_times_eat, s.slips_per_day);
  }
}

export function effectiveTimes(times, slipsPerDay) {
  const list = [...new Set((times || []).filter(t => /^\d{2}:\d{2}$/.test(t)))].sort();
  const n = Math.max(0, Math.min(24, Number(slipsPerDay) || 0));
  if (n === 0) return [];
  if (list.length >= n) return list.slice(0, n);
  // spread extra slips evenly 08:00-22:00
  const out = new Set(list);
  for (let i = 0; out.size < n; i++) {
    const mins = 8 * 60 + Math.floor((14 * 60) * (i / Math.max(1, n - 1 || 1)));
    out.add(`${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`);
    if (i > 48) break;
  }
  return [...out].sort().slice(0, n);
}
