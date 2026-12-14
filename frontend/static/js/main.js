const CSRF = document.querySelector('meta[name=csrf]').content;
async function api(method, url, body) {
  const multipart = body instanceof FormData;
  const headers = {'X-CSRF-Token': CSRF};
  if (!multipart) headers['Content-Type'] = 'application/json';
  let r;
  try {
    r = await fetch(url, {method, headers,
      body: body ? (multipart ? body : JSON.stringify(body)) : undefined});
  } catch (_) {
    throw {code: 'network_error', message: 'Connection problem. Check your internet or server and try again.'};
  }
  if (r.status === 204) return null;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const error = d.error || {};
    const messages = {
      csrf_failed: 'Your session expired. Refresh the page and try again.',
      unauthenticated: 'Please sign in again to continue.',
      password_change_required: 'Change your password before continuing.',
      forbidden: 'You do not have permission to do that.',
      invalid_credentials: 'The email or password is incorrect.',
      duplicate_email: 'An account with this email already exists.',
      invalid_field: 'Check the highlighted fields and try again.',
      invalid_body: 'The form could not be submitted. Refresh the page and try again.',
      invalid_transition: 'This ticket status has changed. Refresh the page and try again.',
      invalid_state: 'This ticket can no longer be changed that way.',
      ticket_closed: 'This ticket is closed and cannot be changed.',
      not_found: 'This ticket could not be found. It may have been removed.',
      server_error: 'Something went wrong on the server. Please try again later.'
    };
    throw {...error, message: messages[error.code] || (r.status >= 500 ? messages.server_error : 'We could not complete that request. Please try again.')};
  }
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
