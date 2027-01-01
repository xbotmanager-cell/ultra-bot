// Scheduler: slips_per_day + post_times_eat + enabled from Supabase settings.
// Result checks every RESULT_CHECK_MINUTES.
export function eatNow(date = new Date()) {
  return new Date(date.toLocaleString('en-US', { timeZone: 'Africa/Dar_es_Salaam' }));
}
export function duePostTime(cfg, lastPostedKey, date = new Date(), times = null) {
  const eat = eatNow(date);
  const hhmm = `${String(eat.getHours()).padStart(2, '0')}:${String(eat.getMinutes()).padStart(2, '0')}`;
  if (!(times || cfg.postTimesEat).includes(hhmm)) return null;
  const key = `${eat.getFullYear()}-${eat.getMonth() + 1}-${eat.getDate()} ${hhmm}`;
  return key === lastPostedKey ? null : key;
}
export function startScheduler(cfg, poster, db, settings = null, aiChannel = null) {
  let lastPostedKey = null;
  let busy = false;
  const tick = async () => {
    if (busy) return; busy = true;
    try {
      let times = cfg.postTimesEat;
      if (settings) {
        const s = await settings.load();
        if (!s.enabled) return; // .stop
        if (s.ai_channel_enabled && aiChannel) { await aiChannel.tick(); return; } // AI inapanga siku
        times = await settings.effectiveTimes();
      }
      const due = duePostTime(cfg, lastPostedKey, new Date(), times);
      if (due) { lastPostedKey = due; await poster.generateAndPostSlip(); }
    } catch (e) { await db.log('error', 'scheduled slip failed', { error: e.message }); }
    finally { busy = false; }
  };
  const postTimer = setInterval(tick, 30_000);
  const resultTimer = setInterval(
    () => poster.checkResults().catch(e => db.log('error', 'checkResults failed', { error: e.message })),
    cfg.resultCheckMinutes * 60_000,
  );
  return () => { clearInterval(postTimer); clearInterval(resultTimer); };
}
