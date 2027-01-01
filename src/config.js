export function loadConfig(env = process.env) {
  const cfg = {
    supabaseUrl: (env.SUPABASE_URL || '').replace(/\/$/, ''),
    supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '',
    viebetBaseUrl: (env.VIEBET_BASE_URL || 'https://viebet.lupinverse.site').replace(/\/$/, ''),
    // No VIEBET_API_KEY / BOT_NUMBER / OWNER_NUMBER env: bot number = paired
    // WhatsApp number, owner = same number, VieBet auto-connects on first register (no key, no approval).
    channelJid: env.WHATSAPP_CHANNEL_JID || '',
    channelInvite: env.WHATSAPP_CHANNEL_INVITE || '',
    groqApiKey: env.GROQ_API_KEY || '',
    groqModel: env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    maxOdds: Number(env.MAX_ODDS || 100), // total odds random, always UNDER this (changeable: .setodds)
    stake: Number(env.STAKE || 5000),
    joinUrl: env.JOIN_URL || 'https://tinyurl.com/BETNowyuo',
    postTimesEat: (env.POST_TIMES_EAT || '09:00,15:00,20:00').split(',').map(s => s.trim()).filter(Boolean),
    resultCheckMinutes: Number(env.RESULT_CHECK_MINUTES || 5),
    sessionId: env.BOT_SESSION_ID || 'viebet-bot',
    prefix: env.BOT_PREFIX || '.',
    slipsPerDay: Number(env.SLIPS_PER_DAY || 0) || null,
    pairToken: env.PAIR_TOKEN || '',
    port: Number(env.PORT || 3000),
  };
  const missing = [];
  if (!cfg.supabaseUrl) missing.push('SUPABASE_URL');
  if (!cfg.supabaseKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!cfg.channelJid && !cfg.channelInvite) missing.push('WHATSAPP_CHANNEL_JID or WHATSAPP_CHANNEL_INVITE');
  if (missing.length) throw new Error(`Missing env: ${missing.join(', ')}`);
  if (cfg.supabaseKey.startsWith('sb_publishable_')) throw new Error('SUPABASE_SERVICE_ROLE_KEY must be the secret/service_role key, not publishable');
  return cfg;
}
