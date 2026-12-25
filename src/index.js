import { verifyTelegramInitData, checkChannelMember } from './telegram.js';
import { adminRoutes } from './admin.js';
import { fbProxy } from './firebase.js';

const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;

    if (p.startsWith('/api/admin')) return adminRoutes(req, env, url);

    if (p === '/api/auth/telegram' && req.method === 'POST') {
      const body = await req.json();
      const ok = await verifyTelegramInitData(body.initData, env);
      if (!ok) return json({ error: 'bad initData' }, 401);

      const inChannel = await checkChannelMember(ok.user.id, env);
      if (!inChannel) return json({ error: 'not_in_channel', invite: env.CHANNEL_INVITE }, 403);

      await env.DB.prepare(
        `INSERT INTO users (tg_id, tg_username, first_name)
         VALUES (?, ?, ?)
         ON CONFLICT(tg_id) DO UPDATE SET
           tg_username=excluded.tg_username,
           first_name=excluded.first_name,
           last_seen=unixepoch()`
      ).bind(String(ok.user.id), ok.user.username || null, ok.user.first_name || null).run();

      const u = await env.DB.prepare(`SELECT id FROM users WHERE tg_id=?`).bind(String(ok.user.id)).first();

      const token = crypto.randomUUID() + '.' + crypto.randomUUID();
      const exp = Math.floor(Date.now() / 1000) + 86400 * 7;
      await env.DB.prepare(`INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,?)`).bind(token, u.id, exp).run();

      await log(env, u.id, 'login', null, req);
      return json({ token, user: { id: u.id, tg_id: ok.user.id, username: ok.user.username } });
    }

    if (p === '/api/firebases' && req.method === 'GET') {
      const s = await requireUser(req, env);
      if (!s) return json({ error: 'unauth' }, 401);
      const rows = await env.DB.prepare(`SELECT * FROM firebases WHERE user_id=? ORDER BY added_at DESC`).bind(s.user_id).all();
      return json({ firebases: rows.results });
    }

    if (p === '/api/firebases' && req.method === 'POST') {
      const s = await requireUser(req, env);
      if (!s) return json({ error: 'unauth' }, 401);
      const body = await req.json();
      if (!/^https?:\/\/.+\.firebaseio\.com\/?$/.test(body.url || '') &&
          !/^https?:\/\/.+\.firebasedatabase\.app\/?$/.test(body.url || ''))
        return json({ error: 'bad_firebase_url' }, 400);
      await env.DB.prepare(`INSERT INTO firebases (user_id,url,label) VALUES (?,?,?)`).bind(s.user_id, body.url, body.label || null).run();
      await log(env, s.user_id, 'add_firebase', body.url, req);
      return json({ ok: true });
    }

    if (p.startsWith('/api/fb/')) return fbProxy(req, env, url);

    return env.ASSETS.fetch(req);
  }
};

async function requireUser(req, env) {
  const a = req.headers.get('authorization') || '';
  const token = a.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const s = await env.DB.prepare(`SELECT * FROM sessions WHERE token=? AND expires_at > unixepoch()`).bind(token).first();
  return s || null;
}

async function log(env, userId, action, detail, req) {
  const ip = req.headers.get('cf-connecting-ip') || '';
  await env.DB.prepare(`INSERT INTO activity (user_id,action,detail,ip) VALUES (?,?,?,?)`)
    .bind(userId, action, detail, ip).run();
}