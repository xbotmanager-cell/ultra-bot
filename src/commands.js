// Owner WhatsApp commands. Prefix is configurable in Supabase bot_settings
// (key: prefix, default ".") e.g. .start .stop .status .slip .menu
// .setprompt <slip|won|lost> <text>  .setslips <n>  .setprefix <p>
// .setodds <max> (random odds under max, correct score)  .setstake <n>  .settimes 09:00,15:00,20:00
export function extractText(msg) {
  const m = msg?.message || {};
  return (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || '').trim();
}

export function isOwner(cfg, msg, session = null) {
  // Owner = the paired bot number itself (no OWNER_NUMBER env).
  if (msg?.key?.fromMe) return true;
  const sender = (msg?.key?.participant || msg?.key?.remoteJid || '').replace(/\D/g, '');
  const paired = (session?.pairedNumber || session?.sock?.user?.id || '').replace(/\D/g, '');
  return !!paired && !!sender && (sender.endsWith(paired) || paired.endsWith(sender));
}

export async function handleCommand({ cfg, settings, session, poster }, msg) {
  const text = extractText(msg);
  if (!text) return false;
  const s = await settings.load();
  const prefix = s.prefix || '.';
  if (!text.startsWith(prefix)) return false;
  if (!isOwner(cfg, msg, session)) return false;
  const [rawCmd, ...rest] = text.slice(prefix.length).trim().split(/\s+/);
  const cmd = (rawCmd || '').toLowerCase();
  const arg = rest.join(' ').trim();
  const jid = msg.key.remoteJid;
  const reply = t => session.sock?.sendMessage(jid, { text: t }).catch(() => {});
  const times = await settings.effectiveTimes();

  switch (cmd) {
    case 'setkey': {
      const key = arg.trim();
      if (!/^vb_(live|test|master)_\S+$/.test(key)) { await reply(`Tumia: ${prefix}setkey vb_live_... (tengeneza Admin -> API Keys, scope All)`); return true; }
      await settings.set('viebet_api_key', key);
      try { await session.sock?.sendMessage(jid, { delete: msg.key }); } catch {}
      await reply('✅ VieBet imeunganishwa moja kwa moja (admin power). Key imehifadhiwa Supabase, si env.');
      return true;
    }
    case 'connect': {
      const cur = await settings.load(true);
      await reply(cur.viebet_api_key ? '✅ VieBet connected (admin power).' : `❌ Bado. Tengeneza key Admin -> API Keys (scope All), kisha tuma ${prefix}setkey <key> hapa.`);
      return true;
    }
    case 'start':
      await settings.set('enabled', true);
      await reply(`✅ Bot imewashwa. Mikeka ${s.slips_per_day}/siku saa ${times.join(', ')} EAT.`);
      return true;
    case 'stop':
      await settings.set('enabled', false);
      await reply('⏸️ Bot imesimamishwa. Tuma ' + prefix + 'start kuiwasha tena.');
      return true;
    case 'status': {
      const cur = await settings.load(true);
      await reply([
        `🤖 *VieBet Bot Status*`,
        `Hali: ${cur.enabled ? '✅ ON' : '⏸️ OFF'}`,
        `WhatsApp: ${session.connected ? '✅ connected' : '❌ haijaunganishwa'}`,
        `Channel: ${session.channelJid || 'haijulikani'}`,
        `Mikeka/siku: ${cur.slips_per_day} (${times.join(', ')} EAT)`,
        `Odds: random chini ya ${cur.max_odds} (Correct Score) | Stake: TSh ${Number(cur.stake).toLocaleString()}`,
        `Prefix: ${prefix}`,
        `VieBet: ${cur.viebet_api_key ? '✅ connected' : '❌ tuma ' + prefix + 'setkey <key>'}`,
        `Bot/Owner: ${session.pairedNumber || cur.bot_number || 'haijapairiwa'}`,
      ].join('\n'));
      return true;
    }
    case 'slip':
      await reply('⏳ Natengeneza mkeka sasa...');
      try {
        const slip = await poster.generateAndPostSlip();
        await reply(`✅ Mkeka umetumwa channel. Code: ${slip.bookingCode} Odds: ${Number(slip.totalOdds).toFixed(2)}`);
      } catch (e) { await reply(`❌ Imeshindikana: ${e.message}`); }
      return true;
    case 'setslips': {
      const n = Number(arg);
      if (!Number.isInteger(n) || n < 0 || n > 24) { await reply(`Tumia: ${prefix}setslips 3`); return true; }
      await settings.set('slips_per_day', n);
      await reply(`✅ Mikeka kwa siku: ${n} (${(await settings.effectiveTimes()).join(', ')} EAT)`);
      return true;
    }
    case 'settimes': {
      const list = arg.split(/[,\s]+/).filter(t => /^\d{2}:\d{2}$/.test(t));
      if (!list.length) { await reply(`Tumia: ${prefix}settimes 09:00,15:00,20:00`); return true; }
      await settings.set('post_times_eat', list);
      await settings.set('slips_per_day', list.length);
      await reply(`✅ Muda wa mikeka: ${list.join(', ')} EAT (${list.length}/siku)`);
      return true;
    }
    case 'setprompt': {
      const [kind, ...words] = arg.split(/\s+/);
      const promptText = words.join(' ').trim();
      if (!['slip', 'won', 'lost'].includes(kind) || !promptText) {
        await reply(`Tumia: ${prefix}setprompt slip Andika headline fupi ya Kiswahili odds {odds}...`);
        return true;
      }
      await settings.set(`ai_prompt_${kind}`, promptText);
      await reply(`✅ AI prompt ya ${kind} imebadilishwa Supabase.`);
      return true;
    }
    case 'prompt': {
      const cur = await settings.load(true);
      await reply(`📝 *AI Prompts (Supabase)*\n\nSLIP:\n${cur.ai_prompt_slip}\n\nWON:\n${cur.ai_prompt_won}\n\nLOST:\n${cur.ai_prompt_lost}`);
      return true;
    }
    case 'setprefix': {
      if (!arg || arg.length > 3) { await reply(`Tumia: ${prefix}setprefix !`); return true; }
      await settings.set('prefix', arg);
      await reply(`✅ Prefix mpya: ${arg} (mfano ${arg}status)`);
      return true;
    }
    case 'setodds': {
      const n = Number(arg);
      if (!(n >= 5 && n <= 1000)) { await reply(`Tumia: ${prefix}setodds 100 (max odds)`); return true; }
      await settings.set('max_odds', n);
      await reply(`✅ Max odds: ${n}. Mikeka itakuwa Correct Score, odds random chini ya ${n} (si fixed).`);
      return true;
    }
    case 'setstake': {
      const n = Number(arg.replace(/,/g, ''));
      if (!(n > 0)) { await reply(`Tumia: ${prefix}setstake 5000`); return true; }
      await settings.set('stake', n);
      await reply(`✅ Stake: TSh ${n.toLocaleString()}`);
      return true;
    }
    case 'menu':
    case 'help':
      await reply([
        `🤖 *VieBet Bot Commands* (prefix: ${prefix})`,
        `${prefix}start — washa bot`,
        `${prefix}stop — simamisha bot`,
        `${prefix}status — hali ya bot`,
        `${prefix}slip — tuma mkeka sasa hivi`,
        `${prefix}setslips 3 — mikeka kwa siku`,
        `${prefix}settimes 09:00,15:00,20:00 — muda (EAT)`,
        `${prefix}setodds 100 — max odds (random chini yake, Correct Score)`,
        `${prefix}setstake 5000 — stake`,
        `${prefix}prompt — ona AI prompts`,
        `${prefix}setprompt slip <text> — badili AI prompt`,
        `${prefix}setprefix ! — badili prefix`,
        `${prefix}setkey <key> — unganisha VieBet (mara moja, Supabase)`,
        `${prefix}connect — hali ya connection`,
      ].join('\n'));
      return true;
    default:
      return false;
  }
}
