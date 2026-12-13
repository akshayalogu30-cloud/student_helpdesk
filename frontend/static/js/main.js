const CSRF = document.querySelector('meta[name=csrf]').content;
async function api(method, url, body) {
  const multipart = body instanceof FormData;
  const headers = {'X-CSRF-Token': CSRF};
  if (!multipart) headers['Content-Type'] = 'application/json';
  const r = await fetch(url, {method, headers,
    body: body ? (multipart ? body : JSON.stringify(body)) : undefined});
  if (r.status === 204) return null;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw d.error || {message: 'Request failed'};
  return d;
}
function say(text, ok) {
  const m = document.getElementById('msg'); if (!m) return;
  m.textContent = text; m.className = ok ? 'ok' : 'err';
}
function cell(tr, text) { const td = document.createElement('td'); td.textContent = text; tr.appendChild(td); return td; }
const STATUS = {open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed'};
const logout = document.getElementById('logout');
if (logout) logout.onclick = async () => { await api('POST', '/api/logout'); location.href = '/login'; };
function badge(parent, s) {
  const b = document.createElement('span');
  b.className = 'badge st-' + s; b.textContent = STATUS[s];
  parent.appendChild(b); return b;
}
