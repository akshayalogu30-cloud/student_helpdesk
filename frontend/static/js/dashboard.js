const dashboardRole = document.body.dataset.role;
const dashboardStatuses = ['open', 'in_progress', 'resolved', 'closed'];

function relativeTime(value) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value || 'Time unavailable';
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const formatter = new Intl.RelativeTimeFormat(undefined, {numeric: 'auto'});
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  return formatter.format(seconds, 'second');
}

function makeStatusBadge(status) {
  const badge = document.createElement('span');
  badge.className = `badge st-${status}`;
  badge.textContent = STATUS[status] || 'Unknown status';
  return badge;
}

function renderOverview(counts) {
  const total = dashboardStatuses.reduce((sum, status) => sum + (counts[status] || 0), 0);
  dashboardStatuses.forEach(status => {
    const count = counts[status] || 0;
    const value = document.getElementById(`count-${status}`);
    const ring = document.getElementById(`ring-${status}`);
    value.textContent = count.toLocaleString();
    value.classList.remove('skeleton');
    value.setAttribute('aria-label', `${count} ${STATUS[status]} tickets`);
    ring.style.setProperty('--ring-angle', `${total ? count / total * 360 : 0}deg`);
  });
}

async function loadAttention() {
  const status = dashboardRole === 'student' ? 'resolved' : 'open';
  const matches = [];
  let page = 1;
  let total = 0;
  let pageSize = 20;
  do {
    const data = await api('GET', `/api/tickets?status=${status}&page=${page}`);
    total = data.total;
    pageSize = data.page_size;
    data.items.forEach(ticket => {
      const shouldShow = dashboardRole !== 'admin' || !ticket.assigned_staff_id;
      if (shouldShow && matches.length < 5) matches.push(ticket);
    });
    page += 1;
  } while (matches.length < 5 && (page - 1) * pageSize < total);
  return matches;
}

function renderAttention(tickets) {
  const list = document.getElementById('attention-list');
  const count = document.getElementById('attention-count');
  count.textContent = tickets.length === 5 ? '5+' : tickets.length.toLocaleString();
  count.classList.remove('skeleton');
  count.setAttribute('aria-label', `${tickets.length === 5 ? 'At least five' : tickets.length} tickets need attention`);
  if (!tickets.length) {
    const empty = document.createElement('p');
    empty.className = 'panel-empty';
    empty.textContent = 'You are all caught up.';
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...tickets.map(ticket => {
    const link = document.createElement('a');
    link.className = 'attention-ticket';
    link.href = `/tickets/${ticket.id}`;
    const copy = document.createElement('span');
    copy.className = 'attention-ticket-copy';
    const title = document.createElement('strong');
    title.textContent = ticket.subject;
    const meta = document.createElement('small');
    meta.textContent = `#${ticket.id} · ${ticket.category}`;
    copy.append(title, meta);
    link.append(copy, makeStatusBadge(ticket.status));
    return link;
  }));
}

function eventCopy(ticket, detail) {
  const event = detail.timeline[detail.timeline.length - 1];
  if (!event) return 'Ticket updated';
  if (event.kind === 'comment') return `${event.actor} added a reply`;
  if (event.event_type === 'created') return 'Ticket submitted';
  if (event.event_type === 'assigned') return `Assigned to ${event.to_staff || 'a staff member'}`;
  if (event.event_type === 'status_changed') return `Moved to ${STATUS[event.to_status] || 'a new status'}`;
  return `Ticket updated · ${ticket.category}`;
}

async function renderRecent(tickets) {
  const list = document.getElementById('recent-activity');
  if (!tickets.length) {
    const empty = document.createElement('li');
    empty.className = 'activity-empty';
    empty.textContent = 'No activity yet. New ticket updates will appear here.';
    list.replaceChildren(empty);
    return;
  }
  const activity = [];
  for (let start = 0; start < tickets.length; start += 5) {
    const batch = await Promise.all(tickets.slice(start, start + 5).map(async ticket => {
      try {
        const detail = await api('GET', `/api/tickets/${ticket.id}`);
        return detail.timeline.map(event => ({ticket, description: eventCopy(ticket, {timeline: [event]}), time: event.at}));
      } catch (_) {
        return [{ticket, description: 'Ticket updated', time: ticket.updated_at}];
      }
    }));
    activity.push(...batch.flat());
  }
  activity.sort((a, b) => Date.parse(b.time || '') - Date.parse(a.time || ''));
  list.replaceChildren(...activity.slice(0, 5).map(({ticket, description, time}) => {
    const item = document.createElement('li');
    item.className = 'activity-item';
    const marker = document.createElement('span');
    marker.className = `activity-marker status-${ticket.status}`;
    marker.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div');
    copy.className = 'activity-copy';
    const title = document.createElement('a');
    title.href = `/tickets/${ticket.id}`;
    title.textContent = ticket.subject;
    const summary = document.createElement('span');
    summary.textContent = description;
    copy.append(title, summary);
    const timeElement = document.createElement('time');
    timeElement.dateTime = time || '';
    timeElement.textContent = relativeTime(time);
    item.append(marker, copy, makeStatusBadge(ticket.status), timeElement);
    return item;
  }));
}

async function renderCategoryChart() {
  const chart = document.getElementById('category-chart');
  const categories = await api('GET', '/api/categories');
  if (!categories.length) {
    chart.textContent = 'No categories are available.';
    return;
  }
  const data = await Promise.all(categories.map(async category => {
    const tickets = await api('GET', `/api/tickets?category_id=${encodeURIComponent(category.id)}&page=1`);
    return {name: category.name, count: tickets.total};
  }));
  const maximum = Math.max(1, ...data.map(item => item.count));
  chart.replaceChildren(...data.map(item => {
    const row = document.createElement('div');
    row.className = 'category-chart-row';
    const label = document.createElement('div');
    label.className = 'category-chart-label';
    const name = document.createElement('span');
    name.textContent = item.name;
    const count = document.createElement('strong');
    count.textContent = item.count.toLocaleString();
    label.append(name, count);
    const track = document.createElement('div');
    track.className = 'category-chart-track';
    track.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('span');
    bar.style.width = `${item.count / maximum * 100}%`;
    track.appendChild(bar);
    row.append(label, track);
    return row;
  }));
}

async function loadDashboard() {
  document.getElementById('dashboard-date').textContent = new Intl.DateTimeFormat(undefined, {weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'}).format(new Date());
  try {
    const firstPage = await api('GET', '/api/tickets?page=1');
    renderOverview(firstPage.counts);
    await Promise.all([
      loadAttention().then(renderAttention),
      renderRecent(firstPage.items),
      renderCategoryChart()
    ]);
  } catch (error) {
    document.getElementById('dashboard-error').textContent = error.message || 'Dashboard data could not be loaded. Refresh the page to try again.';
    dashboardStatuses.forEach(status => {
      const value = document.getElementById(`count-${status}`);
      value.textContent = '—'; value.classList.remove('skeleton'); value.setAttribute('aria-label', `${STATUS[status]} count unavailable`);
    });
    ['attention-list', 'recent-activity', 'category-chart'].forEach(id => {
      const target = document.getElementById(id);
      if (target.querySelector('.skeleton')) target.textContent = 'This section could not be loaded. Please refresh and try again.';
    });
  }
}

loadDashboard();
