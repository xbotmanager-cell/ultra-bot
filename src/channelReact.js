// Channel auto-react: a RANDOM emoji on every channel post, never just one.
export const CHANNEL_REACTION_EMOJIS = ['❤️', '🔥', '👏', '😍', '🎉', '💯', '🙌', '😂', '🤩', '👍', '⚡', '🏆', '💪', '🥳', '😎', '🚀', '⭐', '💥', '🫡', '👑'];

export function pickRandomEmoji(emojis = CHANNEL_REACTION_EMOJIS, rng = Math.random) {
  const pool = (Array.isArray(emojis) ? emojis : []).filter(Boolean);
  const list = pool.length ? pool : CHANNEL_REACTION_EMOJIS;
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

export async function reactToChannelPost(sock, msg, channelJid = null, rng = Math.random) {
  const jid = msg?.key?.remoteJid;
  if (!String(jid || '').endsWith('@newsletter')) return false;
  if (channelJid && jid !== channelJid) return false;
  const serverId = msg.key.server_id || msg.key.serverId;
  if (!serverId || typeof sock?.newsletterReactMessage !== 'function') return false;
  await sock.newsletterReactMessage(jid, String(serverId), pickRandomEmoji(CHANNEL_REACTION_EMOJIS, rng));
  return true;
}
