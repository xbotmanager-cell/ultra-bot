// Groq AI short headlines. Falls back to template when no key / any error.
// Prompt is editable in Supabase bot_settings (ai_prompt_slip/won/lost),
// passed in as cfg.aiPrompt with {odds} placeholder. Default only if unset.
export async function groqHeadline(cfg, kind, data, fetchFn = fetch) {
  if (!cfg.groqApiKey) return null;
  try {
    const template = cfg.aiPrompt || (kind === 'won'
      ? 'Write ONE short exciting Swahili WhatsApp headline (max 8 words, with emojis) celebrating a won betting slip odds {odds}. No quotes, headline only.'
      : kind === 'lost'
        ? 'Write ONE short encouraging Swahili WhatsApp headline (max 8 words, with emojis) after a lost betting slip. No quotes, headline only.'
        : 'Write ONE short exciting Swahili WhatsApp headline (max 8 words, with emojis) for a new betting slip odds {odds}+. No quotes, headline only.');
    const prompt = template.replaceAll('{odds}', String(data.totalOdds ?? ''));
    const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.groqApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: cfg.groqModel, messages: [{ role: 'user', content: prompt }], max_tokens: 40, temperature: 0.9 }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const line = json?.choices?.[0]?.message?.content?.trim().split('\n')[0];
    return line && line.length <= 90 ? line : null;
  } catch { return null; }
}
