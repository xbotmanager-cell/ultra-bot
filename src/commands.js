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

// .sendmkeka 20o 4500b -> {odds:20, stake:4500}; o=odds, b=bet amount. Both optional.
export function parseSendMkeka(arg) {
  const out = {};
  for (const tok of String(arg || '').toLowerCase().split(/\s+/).filter(Boolean)) {
    let m = tok.match(/^(\d+(?:\.\d+)?)o$/); if (m) { out.odds = Number(m[1]); continue; }
    m = tok.match(/^(\d[\d,]*)b$/); if (m) { out.stake = Number(m[1].replace(/,/g, '')); continue; }
    if (/^\d+(\.\d+)?$/.test(tok) && !out.odds) out.odds = Number(tok);
  }
  return out;
}
export async function handleCommand({ cfg, settings, session, poster, store }, msg) {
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
    case 'connect': {
      try {
        if (poster?.viebet?.ensureConnected) await poster.viebet.ensureConnected();
        await reply('✅ VieBet connected directly (admin power). No key, no approval.');
      } catch (e) { await reply(`❌ VieBet not connected: ${e.message}`); }
      return true;
    }
    case 'start':
      await settings.set('enabled', true);
      await reply(`✅ Bot started. ${s.slips_per_day} slips/day at ${times.join(', ')} EAT.`);
      return true;
    case 'stop':
      await settings.set('enabled', false);
      await reply('⏸️ Bot stopped. Send ' + prefix + 'start to turn it on again.');
      return true;
    case 'status': {
      const cur = await settings.load(true);
      await reply([
        `🤖 *VieBet Bot Status*`,
        `State: ${cur.enabled ? '✅ ON' : '⏸️ OFF'}`,
        `WhatsApp: ${session.connected ? '✅ connected' : '❌ not connected'}`,
        `Channel: ${session.channelJid || 'unknown'}`,
        `Slips/day: ${cur.slips_per_day} (${times.join(', ')} EAT)`,
        `Odds: random under ${cur.max_odds} (Correct Score) | Stake: TSh ${Number(cur.stake).toLocaleString()}`,
        `AI channel: ${cur.ai_channel_enabled ? '✅ ON (plans the day)' : '⏸️ OFF'} | Prefix: ${prefix}`,
        `VieBet: ${cur.viebet_token ? '✅ connected (auto)' : '⏳ connecting automatically'}`,
        `Bot/Owner: ${session.pairedNumber || cur.bot_number || 'not paired'}`,
      ].join('\n'));
      return true;
    }
    case 'mikeka': {
      const rows = store?.listSlips ? await store.listSlips(30) : [];
      if (!rows?.length) { await reply('No slips sent yet.'); return true; }
      const lines = rows.map((r, i) => {
        const d = r.created_at ? new Date(r.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Dar_es_Salaam', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        const st = r.status === 'won' ? '✅ WON' : r.status === 'lost' ? '❌ LOST' : '⏳ OPEN';
        return `${i + 1}. ${r.booking_code} | Odds ${Number(r.total_odds).toFixed(2)} | TSh ${Number(r.stake).toLocaleString()} | ${st} | ${d}`;
      });
      await reply(`🎟️ *Sent slips (${rows.length})*\n` + lines.join('\n'));
      return true;
    }
    case 'ai': {
      const mode = arg.toLowerCase();
      if (mode !== 'on' && mode !== 'off') { await reply(`Use: ${prefix}ai on  or  ${prefix}ai off`); return true; }
      await settings.set('ai_channel_enabled', mode === 'on');
      if (mode === 'on') await settings.set('ai_plan', null); // fresh plan for today
      await reply(mode === 'on'
        ? '🤖✅ Channel AI is ON. It plans today\'s slips, announces before, and sends on time.'
        : '🤖⏸️ Channel AI is OFF. Slips follow the normal schedule.');
      return true;
    }
    case 'sendmkeka': {
      const { odds, stake } = parseSendMkeka(arg);
      await reply(`⏳ Sending slip now${odds ? ` odds ${odds}` : ''}${stake ? ` bet TSh ${stake.toLocaleString()}` : ' random bet'}...`);
      try {
        const slip = await poster.generateAndPostSlip({ targetOdds: odds, stake });
        await reply(`✅ Slip sent to channel. Code: ${slip.bookingCode} Odds: ${Number(slip.totalOdds).toFixed(2)} Stake: TSh ${Number(slip.stake).toLocaleString()}`);
      } catch (e) { await reply(`❌ Failed: ${e.message}`); }
      return true;
    }
    case 'slip':
      await reply('⏳ Generating slip now...');
      try {
        const slip = await poster.generateAndPostSlip();
        await reply(`✅ Slip sent to channel. Code: ${slip.bookingCode} Odds: ${Number(slip.totalOdds).toFixed(2)}`);
      } catch (e) { await reply(`❌ Failed: ${e.message}`); }
      return true;
    case 'setslips': {
      const n = Number(arg);
      if (!Number.isInteger(n) || n < 0 || n > 24) { await reply(`Use: ${prefix}setslips 3`); return true; }
      await settings.set('slips_per_day', n);
      await reply(`✅ Slips per day: ${n} (${(await settings.effectiveTimes()).join(', ')} EAT)`);
      return true;
    }
    case 'settimes': {
      const list = arg.split(/[,\s]+/).filter(t => /^\d{2}:\d{2}$/.test(t));
      if (!list.length) { await reply(`Use: ${prefix}settimes 09:00,15:00,20:00`); return true; }
      await settings.set('post_times_eat', list);
      await settings.set('slips_per_day', list.length);
      await reply(`✅ Slip times: ${list.join(', ')} EAT (${list.length}/day)`);
      return true;
    }
    case 'setprompt': {
      const [kind, ...words] = arg.split(/\s+/);
      const promptText = words.join(' ').trim();
      if (!['slip', 'won', 'lost', 'hype', 'plan'].includes(kind) || !promptText) {
        await reply(`Use: ${prefix}setprompt slip Write a short Swahili headline odds {odds}...`);
        return true;
      }
      await settings.set(`ai_prompt_${kind}`, promptText);
      await reply(`✅ AI prompt for ${kind} updated in Supabase.`);
      return true;
    }
    case 'prompt': {
      const cur = await settings.load(true);
      await reply(`📝 *AI Prompts (Supabase)*\n\nSLIP:\n${cur.ai_prompt_slip}\n\nWON:\n${cur.ai_prompt_won}\n\nLOST:\n${cur.ai_prompt_lost}\n\nHYPE:\n${cur.ai_prompt_hype}\n\nPLAN:\n${cur.ai_prompt_plan}`);
      return true;
    }
    case 'setprefix': {
      if (!arg || arg.length > 3) { await reply(`Use: ${prefix}setprefix !`); return true; }
      await settings.set('prefix', arg);
      await reply(`✅ New prefix: ${arg} (e.g. ${arg}status)`);
      return true;
    }
    case 'setodds': {
      const n = Number(arg);
      if (!(n >= 5 && n <= 1000)) { await reply(`Use: ${prefix}setodds 100 (max odds)`); return true; }
      await settings.set('max_odds', n);
      await reply(`✅ Max odds: ${n}. Slips will be Correct Score, random odds under ${n} (not fixed).`);
      return true;
    }
    case 'setstake': {
      const n = Number(arg.replace(/,/g, ''));
      if (!(n > 0)) { await reply(`Use: ${prefix}setstake 5000`); return true; }
      await settings.set('stake', n);
      await reply(`✅ Stake: TSh ${n.toLocaleString()}`);
      return true;
    }
    case 'menu':
    case 'help':
      await reply([
        `🤖 *VieBet Bot Commands* (prefix: ${prefix})`,
        `${prefix}start — start bot`,
        `${prefix}stop — stop bot`,
        `${prefix}status — bot status`,
        `${prefix}slip — send a slip now`,
        `${prefix}sendmkeka 20o 4500b — send slip now (o=odds, b=bet; default bet random <50,000)`,
        `${prefix}mikeka — all sent slips`,
        `${prefix}ai on / ${prefix}ai off — channel AI (hype + plans the day\'s slips)`, 
        `${prefix}setslips 3 — slips per day`,
        `${prefix}settimes 09:00,15:00,20:00 — times (EAT)`,
        `${prefix}setodds 100 — max odds (random under it, Correct Score)`,
        `${prefix}setstake 5000 — stake`,
        `${prefix}prompt — view AI prompts`,
        `${prefix}setprompt slip <text> — change AI prompt`,
        `${prefix}setprefix ! — change prefix`,
        `${prefix}connect — connect VieBet automatically (no key)`,
      ].join('\n'));
      return true;
    default:
      return false;
  }
}
