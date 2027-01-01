// 《福星碰碰》埋点汇总：需查看口令鉴权（Authorization: Bearer <token>）。
// 代码中只存口令的 SHA-256 哈希，口令原文不在仓库内。
const TOKEN_SHA256 = 'd924c202ec130500aebe02c4d5c12cd07c9601afba375ad932c4f366bd1fd7ce';
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!token || hex !== TOKEN_SHA256) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }
  if (!env.DB) return json({ ok: false, error: 'no db binding' }, 500);
  const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days') || '30', 10) || 30));
  const since = Date.now() - days * 86400000;
  const q = (sql, ...args) => env.DB.prepare(sql).bind(...args).all().then(r => r.results);

  const [byType, devices, toolUse, toolGrant, loseChoice, levelFunnel, adSim, recent, diagnostics] = await Promise.all([
    q('SELECT type, COUNT(*) n FROM events WHERE ts>=? GROUP BY type ORDER BY n DESC', since),
    q(`SELECT device_id, COUNT(*) events, MIN(ts) first_ts, MAX(ts) last_ts,
         MAX(CASE WHEN type='level_start' THEN level END) max_level_started
       FROM events WHERE ts>=? GROUP BY device_id ORDER BY last_ts DESC`, since),
    q(`SELECT json_extract(data,'$.tool') tool, json_extract(data,'$.source') source, COUNT(*) n
       FROM events WHERE ts>=? AND type='tool_use' GROUP BY tool, source ORDER BY n DESC`, since),
    q(`SELECT json_extract(data,'$.tool') tool, json_extract(data,'$.source') source, COUNT(*) n
       FROM events WHERE ts>=? AND type='tool_grant' GROUP BY tool, source ORDER BY n DESC`, since),
    q(`SELECT json_extract(data,'$.choice') choice, COUNT(*) n
       FROM events WHERE ts>=? AND type='lose_choice' GROUP BY choice ORDER BY n DESC`, since),
    q(`SELECT level,
         SUM(CASE WHEN type='level_start' THEN 1 ELSE 0 END) starts,
         SUM(CASE WHEN type='level_end' AND json_extract(data,'$.result')='win' THEN 1 ELSE 0 END) wins,
         SUM(CASE WHEN type='level_end' AND json_extract(data,'$.result')='lose' THEN 1 ELSE 0 END) loses,
         SUM(CASE WHEN type='level_end' AND json_extract(data,'$.result')='quit' THEN 1 ELSE 0 END) quits,
         ROUND(AVG(CASE WHEN type='level_end' THEN json_extract(data,'$.durationMs') END)/1000) avg_end_sec
       FROM events WHERE ts>=? AND mode='main' AND level IS NOT NULL
       GROUP BY level ORDER BY level`, since),
    q(`SELECT json_extract(data,'$.kind') kind, json_extract(data,'$.completed') completed, COUNT(*) n
       FROM events WHERE ts>=? AND type='ad_sim_end' GROUP BY kind, completed ORDER BY n DESC`, since),
    q(`SELECT ts, device_id, type, mode, level, data FROM events
       WHERE ts>=? ORDER BY ts DESC LIMIT 100`, since),
    // 诊断事件单独拉取，不被recent的100条行为事件淹没（v0.7.4）
    q(`SELECT ts, device_id, type, mode, level, data FROM events
       WHERE ts>=? AND type IN ('perf','stuck_heal','voice_error','voice_noplay')
       ORDER BY ts DESC LIMIT 50`, since),
  ]);

  return json({
    ok: true, days, generatedAt: new Date().toISOString(),
    byType, devices, toolUse, toolGrant, loseChoice, levelFunnel, adSim,
    recent: recent.map(r => ({ ...r, data: safeParse(r.data) })),
    diagnostics: diagnostics.map(r => ({ ...r, data: safeParse(r.data) })),
  });
}

function safeParse(s) { try { return JSON.parse(s); } catch { return s; } }
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
