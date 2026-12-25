const $ = s => document.querySelector(s);
const show = id => { ['gate','locked','app'].forEach(x => $('#'+x).classList.add('hidden')); $('#'+id).classList.remove('hidden'); };

let TOKEN = null;
let CURRENT_FB = null;
let CURRENT_NUM = null;
let POLL = null;

const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); }

async function auth() {
  try {
    const initData = tg?.initData || '';
    const r = await fetch('/api/auth/telegram', {
      method: 'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify({ initData })
    });
    const j = await r.json();
    if (r.status === 403 && j.error === 'not_in_channel') {
      $('#joinLink').href = j.invite || '#';
      show('locked');
      return;
    }
    if (!r.ok) { show('locked'); return; }
    TOKEN = j.token;
    localStorage.setItem('kaku_token', TOKEN);
    show('app');
    loadFirebases();
  } catch(e) {
    show('locked');
  }
}

function headers() {
  return { 'authorization': 'Bearer ' + TOKEN, 'content-type': 'application/json' };
}

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { ...headers(), ...(opts.headers||{}) } });
  return r.json();
}

async function loadFirebases() {
  const j = await api('/api/firebases');
  const list = $('#fbList');
  list.innerHTML = '';
  if (!j.firebases?.length) {
    list.innerHTML = '<div style="color:var(--dim);font-size:12px">no firebases yet. add one above.</div>';
    return;
  }
  for (const fb of j.firebases) {
    const d = document.createElement('div');
    d.className = 'num';
    d.innerHTML = `<div class="n">${fb.label || fb.url}</div><span class="badge on">connected</span>`;
    d.onclick = () => selectFirebase(fb);
    list.appendChild(d);
  }
}

function b64url(s) {
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

async function selectFirebase(fb) {
  CURRENT_FB = fb;
  CURRENT_NUM = null;
  $('#numbersCard').classList.remove('hidden');
  $('#msgsCard').classList.add('hidden');
  await loadNumbers();
  startPolling();
}

async function loadNumbers() {
  const base = '/api/fb/' + b64url(CURRENT_FB.url);
  const j = await api(base);
  if (!j.ok) { $('#numList').innerHTML = '<div class="err">failed to load</div>'; return; }

  const data = j.data || {};
  const nums = Object.keys(data);
  $('#numTitle').textContent = `numbers (${nums.length})`;

  const list = $('#numList');
  list.innerHTML = '';
  if (!nums.length) {
    list.innerHTML = '<div style="color:var(--dim);font-size:12px">empty database</div>';
    return;
  }
  for (const n of nums) {
    const v = data[n];
    const active = v && (typeof v === 'object') && Object.keys(v).length > 0;
    const d = document.createElement('div');
    d.className = 'num';
    d.innerHTML = `<div class="n">${n}</div><span class="badge ${active?'on':'off'}">${active?'active':'inactive'}</span>`;
    d.onclick = () => selectNumber(n);
    list.appendChild(d);
  }
}

async function selectNumber(num) {
  CURRENT_NUM = num;
  $('#msgsCard').classList.remove('hidden');
  await loadMessages();
}

async function loadMessages() {
  if (!CURRENT_FB || !CURRENT_NUM) return;
  const base = '/api/fb/' + b64url(CURRENT_FB.url);
  const j = await api(base + '/' + encodeURIComponent(CURRENT_NUM));
  if (!j.ok) return;

  const data = j.data || {};
  const entries = Object.entries(data).sort((a,b) => (b[0] > a[0] ? 1 : -1));
  $('#msgTitle').textContent = `${CURRENT_NUM} — ${entries.length} messages`;

  const box = $('#msgs');
  box.innerHTML = '';
  if (!entries.length) {
    box.innerHTML = '<div style="color:var(--dim);font-size:12px">no messages</div>';
    return;
  }

  for (const [k, v] of entries) {
    let text = '', from = '', ts = '';
    if (typeof v === 'string') text = v;
    else if (v && typeof v === 'object') {
      text = v.message || v.text || v.otp || v.sms || JSON.stringify(v);
      from = v.from || v.sender || v.service || '';
      ts = v.timestamp || v.time || v.date || '';
    }
    const otpMatch = String(text).match(/\b(\d{4,8})\b/);
    const d = document.createElement('div');
    d.className = 'msg';
    d.innerHTML = `
      <div class="t">${from ? 'from ' + from + ' · ' : ''}${ts || new Date(Number(k)||0).toISOString?.() || k}</div>
      ${otpMatch ? `<div class="otp">${otpMatch[1]}</div>` : ''}
      <div>${escapeHtml(String(text))}</div>`;
    box.appendChild(d);
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function startPolling() {
  if (POLL) clearInterval(POLL);
  POLL = setInterval(() => {
    if (!$('#liveToggle').checked) return;
    if (CURRENT_NUM) loadMessages();
    else loadNumbers();
  }, 3000);
}

$('#addBtn')?.addEventListener('click', async () => {
  const url = $('#fbUrl').value.trim();
  $('#addErr').textContent = '';
  if (!url) return;
  const r = await api('/api/firebases', {
    method: 'POST',
    body: JSON.stringify({ url })
  });
  if (!r.ok) { $('#addErr').textContent = r.error || 'failed'; return; }
  $('#fbUrl').value = '';
  loadFirebases();
});

$('#refreshBtn')?.addEventListener('click', () => {
  if (CURRENT_NUM) loadMessages();
  else if (CURRENT_FB) loadNumbers();
  else loadFirebases();
});

auth();