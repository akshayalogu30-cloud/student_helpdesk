// Shared by every role: queue, new-ticket form and ticket detail.
const $ = id => document.getElementById(id);
const role = document.body.dataset.role;
let page = 1;

async function loadCategories(sel, blank) {
  (await api('GET', '/api/categories')).forEach(c => sel.add(new Option(c.name, c.id)));
}
async function loadQueue() {
  const q = new URLSearchParams({page});
  if ($('f-status').value) q.set('status', $('f-status').value);
  if ($('f-cat').value) q.set('category_id', $('f-cat').value);
  const d = await api('GET', '/api/tickets?' + q);
    const total = Object.values(d.counts).reduce((x, y) => x + y, 0) || 1;
  $('counts').replaceChildren(...Object.entries(d.counts).map(([s, n]) => {
    const w = document.createElement('div'); w.className = 'stat';
    const r = document.createElement('div'); r.className = 'ring r-' + s;
    r.style.setProperty('--p', Math.round(n / total * 100)); r.textContent = n;
    const l = document.createElement('span'); l.textContent = STATUS[s];
    w.append(r, l); return w; }));
  if ($('ticket-cards')) {
    $('ticket-cards').replaceChildren(...d.items.map(t => {
      const card = document.createElement('article'); card.className = 'management-card';
      const top = document.createElement('div'); top.className = 'management-card-top';
      const id = document.createElement('span'); id.className = 'management-id'; id.textContent = `Ticket #${t.id}`;
      const status = document.createElement('span'); badge(status, t.status);
      top.append(id, status);
      const title = document.createElement('h3');
      const link = document.createElement('a'); link.href = '/tickets/' + t.id; link.textContent = t.subject; title.appendChild(link);
      const meta = document.createElement('div'); meta.className = 'management-meta';
      const category = document.createElement('span'); category.textContent = t.category;
      const assignee = document.createElement('span'); assignee.textContent = t.assignee || 'Unassigned';
      meta.append(category, assignee);
      const footer = document.createElement('div'); footer.className = 'management-card-footer';
      const updated = document.createElement('span'); updated.textContent = `Updated ${t.updated_at}`;
      const action = document.createElement('span'); action.className = 'management-open'; action.textContent = 'Review ticket →';
      footer.append(updated, action); card.append(top, title, meta, footer); return card;
    }));
  } else {
    $('rows').replaceChildren(...d.items.map(t => {
      const tr = document.createElement('tr'); cell(tr, '#' + t.id);
      const a = document.createElement('a'); a.href = '/tickets/' + t.id; a.textContent = t.subject; cell(tr, '').appendChild(a);
      cell(tr, t.category); badge(cell(tr, ''), t.status); cell(tr, t.assignee || 'Unassigned'); cell(tr, t.updated_at);
      if (role === 'student') {
        const action = cell(tr, '');
        if (t.status === 'open') {
          const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'table-delete'; remove.textContent = 'Delete';
          remove.setAttribute('aria-label', `Delete open ticket ${t.id}`);
          remove.onclick = async () => {
            if (!window.confirm(`Delete ticket #${t.id}? This cannot be undone.`)) return;
            remove.disabled = true;
            const message = $('queue-msg'); if (message) message.textContent = '';
            try { await api('DELETE', '/api/tickets/' + t.id); if (message) message.textContent = `Ticket #${t.id} deleted.`; await loadQueue(); }
            catch (error) { remove.disabled = false; if (message) message.textContent = error.message || 'Could not delete this ticket. Please try again.'; }
          };
          action.appendChild(remove);
        } else {
          const note = document.createElement('span'); note.className = 'not-deletable'; note.textContent = 'Unavailable'; action.appendChild(note);
        }
      }
      return tr; }));
  }
  $('empty').hidden = d.items.length > 0;
  const pages = Math.max(1, Math.ceil(d.total / d.page_size));
  $('pageinfo').textContent = `Page ${d.page} of ${pages}`;
  $('prev').disabled = page <= 1; $('next').disabled = page >= pages;
}
if (($('rows') || $('ticket-cards')) && $('f-status')) {
  loadCategories($('f-cat'));
  $('f-status').onchange = $('f-cat').onchange = () => { page = 1; loadQueue(); };
  $('prev').onclick = () => { page--; loadQueue(); }; $('next').onclick = () => { page++; loadQueue(); };
  loadQueue();
}

if ($('new-form')) {
  loadCategories($('cat'));
  $('new-form').onsubmit = async e => {
    e.preventDefault(); document.querySelectorAll('.err').forEach(x => x.textContent = ''); say('Submitting...', true);
    try {
      const t = await api('POST', '/api/tickets', {category_id: +$('cat').value, subject: $('subject').value, description: $('desc').value});
      const m = $('msg'); m.className = 'ok'; m.textContent = 'Created. ';
      const a = document.createElement('a'); a.href = '/tickets/' + t.id; a.textContent = 'Open ticket #' + t.id; m.appendChild(a);
    } catch (er) {
      Object.entries(er.fields || {}).forEach(([k, v]) => { if ($('e-' + k)) $('e-' + k).textContent = v; });
      say(er.message, false);
    }
  };
}

async function loadDetail() {
  const id = document.body.dataset.ticket, t = await api('GET', '/api/tickets/' + id);
  $('h').textContent = `#${t.id} ${t.subject}`;
 const m = $('meta'); m.replaceChildren(); badge(m, t.status);
m.append(` ${t.category} · Assignee: ${t.assignee || 'Unassigned'} · By ${t.student}`);
  $('desc').textContent = t.description;
  $('timeline').replaceChildren(...t.timeline.map(x => {
    const li = document.createElement('li'); let s;
    if (x.kind === 'comment') s = `${x.actor}: ${x.body}`;
    else if (x.event_type === 'created') s = `${x.actor} created the ticket`;
    else if (x.event_type === 'assigned') s = `${x.actor} assigned to ${x.to_staff}` + (x.from_staff ? ` (was ${x.from_staff})` : '');
    else s = `${x.actor} changed ${STATUS[x.from_status]} to ${STATUS[x.to_status]}` + (x.note ? `: ${x.note}` : '');
    li.textContent = `${x.at} - ${s}`; return li; }));
  const btns = $('btns'); btns.replaceChildren();
  const add = (label, status) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = () => act(() => api('PATCH', `/api/tickets/${id}/status`, {status, note: $('note').value})); btns.appendChild(b); };
  if (t.status !== 'closed') {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Send reply';
    b.onclick = () => act(() => api('POST', `/api/tickets/${id}/comments`, {body: $('note').value})); btns.appendChild(b);
  }
  if (role === 'staff' && t.status === 'open') add('Start work', 'in_progress');
  if (role === 'staff' && t.status === 'in_progress') add('Resolve', 'resolved');
  if (role !== 'staff' && t.status === 'resolved') { add('Close', 'closed'); add('Reopen', 'in_progress'); }
  $('assign-box').hidden = !(role === 'admin' && ['open', 'in_progress'].includes(t.status));
  if (!$('assign-box').hidden && !$('staff').options.length) {
    (await api('GET', '/api/admin/users')).filter(u => u.role === 'staff' && u.active).forEach(u => $('staff').add(new Option(u.name, u.id)));
    $('assign').onclick = () => act(() => api('PATCH', `/api/tickets/${id}/assignment`, {staff_id: +$('staff').value}));
  }
    if (role === 'student' && t.status === 'open') {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'danger'; d.textContent = 'Delete ticket';
    d.onclick = async () => {
      if (!d.dataset.sure) { d.dataset.sure = 1; d.textContent = 'Click again to confirm delete'; return; }
      try { await api('DELETE', '/api/tickets/' + id); location.href = '/tickets'; }
      catch (er) { say(er.message, false); }
    };
    btns.appendChild(d);
  }
  $('actions').hidden = !btns.children.length && $('assign-box').hidden;
}
async function act(fn) {
  say('Working...', true);
  try { await fn(); $('note').value = ''; say('Done', true); loadDetail(); } catch (er) { say(er.message, false); }
}
if (document.body.dataset.ticket) loadDetail();
