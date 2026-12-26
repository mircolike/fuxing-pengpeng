// 《福星碰碰》埋点接收：只记游戏行为，不记个人信息。匿名设备ID区分玩家。
const ALLOWED = new Set([
  'level_start', 'level_end', 'tool_use', 'tool_grant',
  'ad_sim_start', 'ad_sim_end', 'lose_choice', 'streak_change',
]);

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400); }
  const deviceId = String(body.deviceId || '').slice(0, 64);
  const sessionId = String(body.sessionId || '').slice(0, 64);
  const events = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
  if (!deviceId || !events.length) return json({ ok: false, error: 'empty' }, 400);
  if (!env.DB) return json({ ok: false, error: 'no db binding' }, 500);

  const stmt = env.DB.prepare(
    'INSERT INTO events (ts, device_id, session_id, type, mode, level, data) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const batch = [];
  for (const e of events) {
    if (!e || !ALLOWED.has(e.type)) continue;
    const ts = Number.isFinite(e.ts) ? Math.round(e.ts) : Date.now();
    const { type, ts: _ts, mode, level, ...rest } = e;
    batch.push(stmt.bind(
      ts, deviceId, sessionId, type,
      typeof mode === 'string' ? mode.slice(0, 16) : null,
      Number.isFinite(level) ? Math.round(level) : null,
      JSON.stringify(rest).slice(0, 2000),
    ));
  }
  if (!batch.length) return json({ ok: false, error: 'no valid events' }, 400);
  await env.DB.batch(batch);
  return json({ ok: true, stored: batch.length });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
