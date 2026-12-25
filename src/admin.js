const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

export async function adminRoutes(req, env, url) {
  const p = url.pathname.replace('/api/admin', '');

  if (p === '/login' && req.method === 'POST') {
    const { username, password } = await req.json();
    const a = await env.DB.prepare(`SELECT * FROM admins WHERE username=?`).bind(username).first();
    if (!a) return json({ error: 'bad_creds' }, 401);
    const ok = await verifyPassword(password, a.salt, a.password_hash);
    if (!ok) return json({ error: 'bad_creds' }, 401);

    const token = 'adm_' + crypto.randomUUID();
    const exp = Math.floor(Date.now() / 1000) + 86400;
    await env.DB.prepare(`INSERT INTO sessions (token,user_id,is_admin,expires_at) VALUES (?,?,?,?)`)
      .bind(token, a.id, 1, exp).run();
    return json({ token });
  }

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const s = await env.DB.prepare(`SELECT * FROM sessions WHERE token=? AND is_admin=1 AND expires_at > unixepoch()`).bind(token).first();
  if (!s) return json({ error: 'unauth' }, 401);

  if (p === '/users' && req.method === 'GET') {
    const users = await env.DB.prepare(`
      SELECT u.*, (SELECT COUNT(*) FROM firebases f WHERE f.user_id=u.id) as fb_count
      FROM users u ORDER BY last_seen DESC`).all();
    return json({ users: users.results });
  }

  if (p === '/firebases' && req.method === 'GET') {
    const f = await env.DB.prepare(`
      SELECT f.*, u.tg_username, u.first_name, u.tg_id
      FROM firebases f JOIN users u ON u.id=f.user_id ORDER BY f.added_at DESC`).all();
    return json({ firebases: f.results });
  }

  if (p === '/activity' && req.method === 'GET') {
    const a = await env.DB.prepare(`
      SELECT a.*, u.tg_username, u.first_name
      FROM activity a LEFT JOIN users u ON u.id=a.user_id
      ORDER BY a.at DESC LIMIT 200`).all();
    return json({ activity: a.results });
  }

  return json({ error: 'not_found' }, 404);
}

async function verifyPassword(password, salt, expectedHash) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, k, 256);
  const hex = [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
  return hex === expectedHash;
}