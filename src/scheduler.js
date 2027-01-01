// Simple scheduler: slip posts at POST_TIMES_EAT (Africa/Dar_es_Salaam),
// result checks every RESULT_CHECK_MINUTES.
export function eatNow(date = new Date()) {
  return new Date(date.toLocaleString('en-US', { timeZone: 'Africa/Dar_es_Salaam' }));
}
export function duePostTime(cfg, lastPostedKey, date = new Date()) {
  const eat = eatNow(date);
  const hhmm = `${String(eat.getHours()).padStart(2, '0')}:${String(eat.getMinutes()).padStart(2, '0')}`;
  if (!cfg.postTimesEat.includes(hhmm)) return null;
  const key = `${eat.getFullYear()}-${eat.getMonth() + 1}-${eat.getDate()} ${hhmm}`;
  return key === lastPostedKey ? null : key;
}
export function startScheduler(cfg, poster, db) {
  let lastPostedKey = null;
  let busy = false;
  const tick = async () => {
    if (busy) return; busy = true;
    try {
      const due = duePostTime(cfg, lastPostedKey);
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
