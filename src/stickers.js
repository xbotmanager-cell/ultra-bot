import { readFile } from 'node:fs/promises';

// Send a sticker (.webp) to channel/chat. Source: URL, local file, or Buffer.
export async function sendSticker(sock, jid, source) {
  let buffer;
  if (Buffer.isBuffer(source)) buffer = source;
  else if (/^https?:\/\//.test(source)) {
    const res = await fetch(source, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`Sticker download HTTP ${res.status}`);
    buffer = Buffer.from(await res.arrayBuffer());
  } else buffer = await readFile(source);
  return sock.sendMessage(jid, { sticker: buffer });
}
