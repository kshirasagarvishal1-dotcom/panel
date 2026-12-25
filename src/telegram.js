export async function verifyTelegramInitData(initData, env) {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secret = await hmac(new TextEncoder().encode('WebAppData'), env.BOT_TOKEN);
  const calc = await hmac(secret, new TextEncoder().encode(dataCheckString));
  const calcHex = bufToHex(calc);
  if (calcHex !== hash) return null;

  const authDate = Number(params.get('auth_date') || 0);
  if (Math.abs(Date.now() / 1000 - authDate) > 86400) return null;

  return { user: JSON.parse(params.get('user')) };
}

export async function checkChannelMember(userId, env) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/getChatMember`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.CHANNEL_ID, user_id: userId })
  });
  const j = await r.json();
  if (!j.ok) return false;
  return ['creator', 'administrator', 'member'].includes(j.result.status);
}

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, msg);
}
function bufToHex(b) {
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}