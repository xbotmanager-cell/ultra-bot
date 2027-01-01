import { useSupabaseAuthState } from './authState.js';
import { reactToChannelPost } from './channelReact.js';

// Sessions controller + resolver: pairing, reconnect, channel JID resolution.
export class SessionController {
  constructor(cfg, db, baileysLib, logger) {
    this.cfg = cfg; this.db = db; this.lib = baileysLib; this.logger = logger;
    this.sock = null; this.connected = false; this.pairedNumber = null; this.pairingCode = null; this.qr = null; this.registered = false; this.channelJid = cfg.channelJid || null; this.onMessage = null;
  }
  async start() {
    const { default: makeWASocket, DisconnectReason, fetchLatestBaileysVersion } = this.lib;
    const { state, saveCreds } = await useSupabaseAuthState(this.db, this.cfg.sessionId, this.lib);
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({ version, auth: state, logger: this.logger, printQRInTerminal: false });
    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);
    this.registered = !!state.creds?.registered;
    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const msg of messages || []) {
        try { await reactToChannelPost(sock, msg, this.channelJid).catch(() => {}); } catch {}
        try { if (this.onMessage) await this.onMessage(msg); } catch (e) { console.error('command failed:', e.message); }
      }
    });
    sock.ev.on('connection.update', async update => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        this.qr = qr; // shown on /pair page
// Pairing number is entered on /pair page (no BOT_NUMBER env).
      }
      if (connection === 'open') {
        this.connected = true; this.registered = true; this.pairedNumber = (sock.user?.id || state.creds?.me?.id || '').replace(/\D/g, '').replace(/^(\d+).*/, '$1') || this.pairedNumber; if (this.pairedNumber) await this.db.upsert('bot_settings', [{ key: 'bot_number', value: this.pairedNumber }], 'key').catch(()=>{}); this.qr = null; this.pairingCode = null;
        console.log('WhatsApp connected ✅');
        await this.db.log('info', 'whatsapp connected');
        await this.resolveChannel();
      }
      if (connection === 'close') {
        this.connected = false;
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        console.log(`WhatsApp closed (${code})${loggedOut ? ' logged out, clear bot_sessions and re-pair' : ', reconnecting...'}`);
        await this.db.log('warn', 'whatsapp closed', { code, loggedOut });
        if (!loggedOut) setTimeout(() => this.start().catch(e => console.error(e)), 5000);
      }
    });
    return sock;
  }
  // Resolver: env JID wins; otherwise resolve invite link to newsletter JID.
  async resolveChannel() {
    if (this.channelJid) return this.channelJid;
    if (!this.cfg.channelInvite) throw new Error('No WHATSAPP_CHANNEL_JID or WHATSAPP_CHANNEL_INVITE');
    const inviteCode = this.cfg.channelInvite.split('/channel/')[1]?.split(/[?#]/)[0];
    if (!inviteCode) throw new Error('Bad channel invite link');
    if (typeof this.sock.newsletterMetadata !== 'function') {
      throw new Error('Baileys build has no newsletterMetadata; set WHATSAPP_CHANNEL_JID directly');
    }
    const meta = await this.sock.newsletterMetadata('invite', inviteCode);
    this.channelJid = meta?.id;
    if (!this.channelJid) throw new Error('Could not resolve channel JID from invite');
    await this.db.upsert('bot_settings', [{ key: 'channel_jid', value: this.channelJid }], 'key');
    if (typeof this.sock.newsletterFollow === 'function') await this.sock.newsletterFollow(this.channelJid).catch(() => {});
    return this.channelJid;
  }
  // Pairing page: request code for any number entered on /pair.
  async requestCode(number) {
    const num = String(number || '').replace(/\D/g, '');
    if (!this.sock) throw new Error('Bot haijaanza bado, subiri kidogo');
    if (this.connected) throw new Error('Already connected');
    if (num.length < 10) throw new Error('Invalid number, include country code');
    this.pairingCode = await this.sock.requestPairingCode(num);
    console.log(`Pairing code for ${num}: ${this.pairingCode}`);
    await this.db.log('info', 'pairing code issued');
    return this.pairingCode;
  }
  async sendToChannel(content) {
    if (!this.connected) throw new Error('WhatsApp not connected');
    const jid = await this.resolveChannel();
    return this.sock.sendMessage(jid, content);
  }
}
