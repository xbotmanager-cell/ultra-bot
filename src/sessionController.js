import { useSupabaseAuthState } from './authState.js';

// Sessions controller + resolver: pairing, reconnect, channel JID resolution.
export class SessionController {
  constructor(cfg, db, baileysLib, logger) {
    this.cfg = cfg; this.db = db; this.lib = baileysLib; this.logger = logger;
    this.sock = null; this.connected = false; this.pairingCode = null; this.channelJid = cfg.channelJid || null;
  }
  async start() {
    const { default: makeWASocket, DisconnectReason, fetchLatestBaileysVersion } = this.lib;
    const { state, saveCreds } = await useSupabaseAuthState(this.db, this.cfg.sessionId, this.lib);
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({ version, auth: state, logger: this.logger, printQRInTerminal: false });
    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async update => {
      const { connection, lastDisconnect, qr } = update;
      if (qr && !sock.authState.creds.registered && this.cfg.botNumber) {
        try {
          this.pairingCode = await sock.requestPairingCode(this.cfg.botNumber);
          console.log(`Pairing code for ${this.cfg.botNumber}: ${this.pairingCode}`);
          await this.db.log('info', 'pairing code issued');
        } catch (e) { console.error('Pairing code failed:', e.message); }
      } else if (qr) {
        const qrcode = (await import('qrcode-terminal')).default;
        qrcode.generate(qr, { small: true });
      }
      if (connection === 'open') {
        this.connected = true;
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
    return this.channelJid;
  }
  async sendToChannel(content) {
    if (!this.connected) throw new Error('WhatsApp not connected');
    const jid = await this.resolveChannel();
    return this.sock.sendMessage(jid, content);
  }
}
