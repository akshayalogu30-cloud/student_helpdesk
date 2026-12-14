const ticketList = {
  page: 1,
  status: '',
  category: '',
  view: 'cards',
  search: '',
  cache: new Map(),
  requestId: 0,
  pendingDeleteId: null
};
const ticketRole = document.body.dataset.role;
const ticketStatuses = ['open', 'in_progress', 'resolved', 'closed'];

function ticketRelativeTime(value) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value || 'Time unavailable';
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const formatter = new Intl.RelativeTimeFormat(undefined, {numeric: 'auto'});
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  return formatter.format(seconds, 'second');
}

function ticketQuery(page) {
  const query = new URLSearchParams({page});
  if (ticketList.status) query.set('status', ticketList.status);
  if (ticketList.category) query.set('category_id', ticketList.category);
  return query;
}

async function fetchTicketPage(page) {
  return api('GET', '/api/tickets?' + ticketQuery(page));
}

async function fetchAllForSearch() {
  const key = `${ticketList.status}|${ticketList.category}`;
  if (ticketList.cache.has(key)) return ticketList.cache.get(key);
  const task = (async () => {
    const first = await fetchTicketPage(1);
    const pages = Math.ceil(first.total / first.page_size);
    const items = [...first.items];
    for (let start = 2; start <= pages; start += 4) {
      const batch = [];
      for (let page = start; page < Math.min(start + 4, pages + 1); page += 1) batch.push(fetchTicketPage(page));
      const results = await Promise.all(batch);
      results.forEach(result => items.push(...result.items));
    }
    return {first, items};
  })();
  ticketList.cache.set(key, task);
  try { return await task; }
  catch (error) { ticketList.cache.delete(key); throw error; }
}

function updateStatusCounts(counts) {
  const total = ticketStatuses.reduce((sum, status) => sum + (counts[status] || 0), 0);
  document.getElementById('filter-count-all').textContent = total.toLocaleString();
  ticketStatuses.forEach(status => {
    document.getElementById(`filter-count-${status}`).textContent = (counts[status] || 0).toLocaleString();
  });
}

function makeTicketBadge(status) {
  const badge = document.createElement('span');
  badge.className = `badge st-${status}`;
  badge.textContent = STATUS[status] || 'Unknown status';
  return badge;
}

function makeProgress(status) {
  const progress = document.createElement('ol');
  progress.className = 'ticket-progress';
  progress.setAttribute('aria-label', `Ticket progress: ${STATUS[status] || 'Unknown status'}`);
  const currentIndex = ticketStatuses.indexOf(status);
  ticketStatuses.forEach((step, index) => {
    const item = document.createElement('li');
    item.className = `progress-step${index < currentIndex ? ' is-complete' : ''}${index === currentIndex ? ' is-current' : ''}`;
    if (index === currentIndex) item.setAttribute('aria-current', 'step');
    const marker = document.createElement('span');
    marker.className = 'progress-marker';
    marker.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'progress-label';
    label.textContent = STATUS[step];
    item.append(marker, label);
    progress.appendChild(item);
  });
  return progress;
}

function makeCategoryIcon(index) {
  const paths = [
    'M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z M13 8v2m0 4v2',
    'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-6h-4v6H4a1 1 0 0 1-1-1z',
    'M5 4h14v17H5z M9 9h6m-6 4h6m-6 4h3',
    'M20 13 11 22 2 13V4h9z M7 9h.01',
    'M9 18h6m-5 3h4m-5-6a7 7 0 1 1 6 0c-.7.5-1 1.1-1 2h-4c0-.9-.3-1.5-1-2z'
  ];
  const wrapper = document.createElement('span');
  wrapper.className = 'ticket-category-icon';
  wrapper.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[index % paths.length]);
  svg.appendChild(path); wrapper.appendChild(svg);
  return wrapper;
}

function appendAssignee(parent, assignee) {
  const person = document.createElement('span');
  person.className = 'ticket-assignee';
  const avatar = document.createElement('span');
  avatar.className = 'assignee-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = assignee ? assignee.trim().charAt(0).toUpperCase() : '?';
  const name = document.createElement('span');
  name.textContent = assignee || 'Unassigned';
  person.append(avatar, name);
  parent.appendChild(person);
}

function makeDeleteButton(ticket) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'table-delete';
  button.textContent = 'Delete';
  button.setAttribute('aria-label', `Delete open ticket ${ticket.id}`);
  button.addEventListener('click', () => openTicketDelete(ticket.id));
  return button;
}

function buildTicketCard(ticket, index) {
  const card = document.createElement('article');
  card.className = `ticket-card status-border-${ticket.status}`;
  const top = document.createElement('div'); top.className = 'ticket-card-top';
  const id = document.createElement('span'); id.className = 'ticket-id'; id.textContent = `Ticket #${ticket.id}`;
  top.append(id, makeTicketBadge(ticket.status));
  const title = document.createElement('h2');
  const link = document.createElement('a'); link.href = `/tickets/${ticket.id}`; link.textContent = ticket.subject;
  title.appendChild(link);
  const category = document.createElement('div'); category.className = 'ticket-category';
  category.append(makeCategoryIcon(index), document.createTextNode(ticket.category));
  const meta = document.createElement('div'); meta.className = 'ticket-card-meta';
  const assignee = document.createElement('div'); assignee.className = 'ticket-assignee-block';
  const assigneeLabel = document.createElement('span'); assigneeLabel.className = 'ticket-meta-label'; assigneeLabel.textContent = 'Assignee';
  const assigneeValue = document.createElement('span'); appendAssignee(assigneeValue, ticket.assignee);
  assignee.append(assigneeLabel, assigneeValue);
  const updated = document.createElement('div'); updated.className = 'ticket-updated-block';
  const updatedLabel = document.createElement('span'); updatedLabel.className = 'ticket-meta-label'; updatedLabel.textContent = 'Updated';
  const time = document.createElement('time'); time.dateTime = ticket.updated_at || ''; time.textContent = ticketRelativeTime(ticket.updated_at);
  updated.append(updatedLabel, time);
  meta.append(assignee, updated);
  const footer = document.createElement('div'); footer.className = 'ticket-card-footer';
  footer.appendChild(makeProgress(ticket.status));
  if (ticketRole === 'student' && ticket.status === 'open') footer.appendChild(makeDeleteButton(ticket));
  card.append(top, title, category, meta, footer);
  return card;
}

function buildTicketRow(ticket) {
  const row = document.createElement('tr');
  row.className = `ticket-table-row status-border-${ticket.status}`;
  const id = document.createElement('td'); id.textContent = `#${ticket.id}`;
  const subject = document.createElement('td');
  const link = document.createElement('a'); link.href = `/tickets/${ticket.id}`; link.textContent = ticket.subject;
  subject.appendChild(link);
  const category = document.createElement('td'); category.className = 'ticket-category';
  category.append(makeCategoryIcon(ticket.id), document.createTextNode(ticket.category));
  const status = document.createElement('td'); status.appendChild(makeTicketBadge(ticket.status));
  const assignee = document.createElement('td'); appendAssignee(assignee, ticket.assignee);
  const updated = document.createElement('td');
  const time = document.createElement('time'); time.dateTime = ticket.updated_at || ''; time.textContent = ticketRelativeTime(ticket.updated_at); updated.appendChild(time);
  row.append(id, subject, category, status, assignee, updated);
  if (ticketRole === 'student') {
    const action = document.createElement('td');
    if (ticket.status === 'open') action.appendChild(makeDeleteButton(ticket));
    else action.textContent = 'Only Open tickets can be deleted';
    row.appendChild(action);
  }
  return row;
}

function setEmptyState(total, hasFilters) {
  const empty = document.getElementById('ticket-empty');
  document.getElementById('ticket-empty-title').textContent = total ? 'No matching tickets' : (hasFilters ? 'No matching tickets' : 'No tickets yet');
  document.getElementById('ticket-empty-copy').textContent = total
    ? 'Try changing your search or filters.'
    : (hasFilters ? 'Try changing your search or filters.' : 'When tickets are submitted, they will appear here.');
  const action = document.getElementById('ticket-empty-action');
  action.hidden = ticketRole !== 'student' || hasFilters;
  empty.hidden = false;
}

function renderTicketPage(tickets, total, pageSize, counts, filteredSearch = false) {
  updateStatusCounts(counts);
  const cards = document.getElementById('ticket-cards');
  const table = document.getElementById('ticket-table-wrap');
  const empty = document.getElementById('ticket-empty');
  const hasFilters = Boolean(ticketList.status || ticketList.category || ticketList.search);
  empty.hidden = true;
  if (!total) {
    cards.replaceChildren(); document.getElementById('ticket-rows').replaceChildren();
    cards.hidden = true; table.hidden = true;
    setEmptyState(0, hasFilters);
  } else {
    cards.hidden = ticketList.view !== 'cards';
    table.hidden = ticketList.view !== 'table';
    if (ticketList.view === 'cards') cards.replaceChildren(...tickets.map(buildTicketCard));
    else document.getElementById('ticket-rows').replaceChildren(...tickets.map(buildTicketRow));
  }
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  document.getElementById('pageinfo').textContent = filteredSearch
    ? `Page ${ticketList.page} of ${pageCount} · ${total} matching tickets`
    : `Page ${ticketList.page} of ${pageCount} · ${total} tickets`;
  document.getElementById('prev').disabled = ticketList.page <= 1;
  document.getElementById('next').disabled = ticketList.page >= pageCount;
}

function applyStatusFilter(status) {
  ticketList.status = status === 'all' ? '' : status;
  ticketList.page = 1;
  document.querySelectorAll('.status-filter-chip').forEach(button => {
    const active = button.dataset.status === status;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  loadTickets();
}

function showTicketLoading() {
  const cards = document.getElementById('ticket-cards');
  const table = document.getElementById('ticket-table-wrap');
  if (ticketList.view === 'cards') {
    cards.hidden = false;
    table.hidden = true;
    cards.replaceChildren(...Array.from({length: 4}, () => {
      const card = document.createElement('article'); card.className = 'ticket-card ticket-skeleton'; card.setAttribute('aria-hidden', 'true');
      ['short', '', '', 'bar'].forEach(kind => {
        const line = document.createElement('span'); line.className = `skeleton ${kind === 'bar' ? 'skeleton-bar' : `skeleton-line ${kind}`}`.trim();
        card.appendChild(line);
      });
      return card;
    }));
  } else {
    cards.hidden = true;
    table.hidden = false;
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = ticketRole === 'student' ? 7 : 6;
    cell.textContent = 'Loading tickets...';
    row.appendChild(cell);
    document.getElementById('ticket-rows').replaceChildren(row);
  }
}

async function loadCategories() {
  const select = document.getElementById('f-cat');
  try {
    const categories = await api('GET', '/api/categories');
    categories.forEach(category => select.add(new Option(category.name, category.id)));
  } catch (error) {
    document.getElementById('ticket-list-message').textContent = error.message || 'Categories could not be loaded.';
  }
}

async function loadTickets() {
  const requestId = ++ticketList.requestId;
  const message = document.getElementById('ticket-list-message');
  message.textContent = 'Loading tickets...';
  document.getElementById('ticket-empty').hidden = true;
  showTicketLoading();
  try {
    let tickets, total, pageSize, counts, filteredSearch = false;
    if (ticketList.search.trim()) {
      const {first, items} = await fetchAllForSearch();
      if (requestId !== ticketList.requestId) return;
      const query = ticketList.search.trim().toLocaleLowerCase();
      const matches = items.filter(ticket => [ticket.id, ticket.subject, ticket.category, ticket.assignee || ''].join(' ').toLocaleLowerCase().includes(query));
      counts = first.counts; total = matches.length; pageSize = first.page_size; filteredSearch = true;
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      ticketList.page = Math.min(ticketList.page, pageCount);
      tickets = matches.slice((ticketList.page - 1) * pageSize, ticketList.page * pageSize);
    } else {
      const data = await fetchTicketPage(ticketList.page);
      if (requestId !== ticketList.requestId) return;
      tickets = data.items; total = data.total; pageSize = data.page_size; counts = data.counts;
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      if (ticketList.page > pageCount) { ticketList.page = pageCount; return loadTickets(); }
    }
    renderTicketPage(tickets, total, pageSize, counts, filteredSearch);
    message.textContent = '';
  } catch (error) {
    if (requestId !== ticketList.requestId) return;
    message.textContent = error.message || 'Tickets could not be loaded. Refresh the page to try again.';
    document.getElementById('ticket-cards').replaceChildren();
    document.getElementById('ticket-table-wrap').hidden = true;
    document.getElementById('ticket-empty-title').textContent = 'Tickets could not be loaded';
    document.getElementById('ticket-empty-copy').textContent = error.message || 'Refresh the page to try again.';
    document.getElementById('ticket-empty-action').hidden = true;
    document.getElementById('ticket-empty').hidden = false;
    document.getElementById('pageinfo').textContent = '';
    document.getElementById('prev').disabled = true; document.getElementById('next').disabled = true;
  }
}

function openTicketDelete(ticketId) {
  const dialog = document.getElementById('ticket-delete-dialog');
  if (!dialog) return;
  ticketList.pendingDeleteId = ticketId;
  dialog.dataset.deleted = 'false';
  document.getElementById('ticket-delete-title').textContent = 'Delete this ticket?';
  document.getElementById('ticket-delete-copy').textContent = `Ticket #${ticketId} will be removed from your ticket list. A record is kept for helpdesk history.`;
  document.getElementById('ticket-delete-error').hidden = true;
  document.getElementById('cancel-ticket-delete').hidden = false;
  document.getElementById('cancel-ticket-delete').disabled = false;
  const confirm = document.getElementById('confirm-ticket-delete');
  confirm.disabled = false; confirm.textContent = 'Delete ticket';
  confirm.onclick = confirmTicketDelete;
  dialog.showModal();
  document.getElementById('cancel-ticket-delete').focus();
}

async function confirmTicketDelete() {
  const id = ticketList.pendingDeleteId;
  if (id === null) return;
  const confirm = document.getElementById('confirm-ticket-delete');
  const cancel = document.getElementById('cancel-ticket-delete');
  const error = document.getElementById('ticket-delete-error');
  confirm.disabled = true; confirm.textContent = 'Deleting...'; cancel.disabled = true; error.hidden = true;
  try {
    await api('DELETE', `/api/tickets/${id}`);
    document.getElementById('ticket-delete-dialog').close();
    ticketList.cache.clear();
    await loadTickets();
    document.getElementById('ticket-list-message').textContent = `Ticket #${id} deleted.`;
  } catch (requestError) {
    confirm.disabled = false; confirm.textContent = 'Delete ticket'; cancel.disabled = false;
    error.textContent = requestError.message || 'Could not delete this ticket. Please try again.';
    error.hidden = false;
  }
}

document.getElementById('ticket-list-message').textContent = 'Loading tickets...';
loadCategories();
loadTickets();
document.getElementById('ticket-search').addEventListener('input', event => {
  clearTimeout(ticketList.searchTimer);
  ticketList.search = event.target.value;
  ticketList.page = 1;
  ticketList.searchTimer = setTimeout(loadTickets, 250);
});
document.getElementById('f-cat').addEventListener('change', event => {
  ticketList.category = event.target.value; ticketList.page = 1; ticketList.cache.clear(); loadTickets();
});
document.querySelectorAll('.status-filter-chip').forEach(button => button.addEventListener('click', () => applyStatusFilter(button.dataset.status)));
document.querySelectorAll('.view-toggle-button').forEach(button => button.addEventListener('click', () => {
  ticketList.view = button.dataset.view;
  document.querySelectorAll('.view-toggle-button').forEach(toggle => {
    const active = toggle === button;
    toggle.classList.toggle('is-active', active);
    toggle.setAttribute('aria-pressed', String(active));
  });
  loadTickets();
}));
document.getElementById('prev').addEventListener('click', () => { ticketList.page -= 1; loadTickets(); });
document.getElementById('next').addEventListener('click', () => { ticketList.page += 1; loadTickets(); });
document.getElementById('cancel-ticket-delete')?.addEventListener('click', () => document.getElementById('ticket-delete-dialog').close());
document.getElementById('ticket-delete-dialog')?.addEventListener('close', () => { ticketList.pendingDeleteId = null; });
document.getElementById('ticket-delete-dialog')?.addEventListener('cancel', event => {
  if (document.getElementById('ticket-delete-dialog').dataset.deleted === 'true') { event.preventDefault(); location.href = '/tickets'; }
});
