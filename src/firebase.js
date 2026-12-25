const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

export async function fbProxy(req, env, url) {
  const a = req.headers.get('authorization') || '';
  const token = a.replace(/^Bearer\s+/i, '');
  const s = await env.DB.prepare(`SELECT * FROM sessions WHERE token=? AND expires_at > unixepoch()`).bind(token).first();
  if (!s) return json({ error: 'unauth' }, 401);

  const parts = url.pathname.split('/').filter(Boolean);
  // /api/fb/<b64url(fbUrl)>/<optional path>
  if (parts.length < 3) return json({ error: 'bad path' }, 400);

  let fbUrl;
  try {
    fbUrl = atob(parts[2].replace(/-/g, '+').replace(/_/g, '/'));
  } catch { return json({ error: 'bad b64' }, 400); }

  const own = await env.DB.prepare(`SELECT id FROM firebases WHERE user_id=? AND url=?`).bind(s.user_id, fbUrl).first();
  if (!own) return json({ error: 'not_registered' }, 403);

  const sub = parts.slice(3).join('/');
  const target = fbUrl.replace(/\/$/, '') + '/' + sub + '.json';
  const r = await fetch(target);
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return json({ ok: true, data: body, raw: text });
}