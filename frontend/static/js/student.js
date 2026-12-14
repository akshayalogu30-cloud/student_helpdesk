// Student ticket form and the shared, role-scoped ticket detail page.
const $ = id => document.getElementById(id);
const role = document.body.dataset.role;
let pendingDeleteId = null;

async function loadCategories(select, blankLabel) {
  const categories = await api('GET', '/api/categories');
  if (blankLabel) select.add(new Option(blankLabel, ''));
  categories.forEach(category => select.add(new Option(category.name, category.id)));
  return categories;
}

if ($('new-form')) {
  const form = $('new-form');
  const categorySelect = $('cat');
  const submitButton = form.querySelector('[type="submit"]');
  loadCategories(categorySelect, 'Choose a category').then(categories => {
    if (!categories.length) throw new Error('No categories are available. Please contact the helpdesk administrator.');
    submitButton.disabled = false;
    submitButton.textContent = 'Submit ticket';
  }).catch(error => {
    categorySelect.replaceChildren(new Option('Categories unavailable', ''));
    say(error.message || 'Could not load categories. Refresh the page and try again.', false);
  });

  form.onsubmit = async event => {
    event.preventDefault();
    form.querySelectorAll('.err').forEach(field => { field.textContent = ''; });
    const subject = $('subject').value.trim();
    const description = $('desc').value.trim();
    if (!categorySelect.value) $('e-category_id').textContent = 'Choose a category.';
    if (subject.length < 5 || subject.length > 100) $('e-subject').textContent = 'Enter a subject with 5 to 100 characters.';
    if (description.length < 10 || description.length > 2000) $('e-description').textContent = 'Enter a description with 10 to 2000 characters.';
    const invalid = form.querySelector('.err:not(:empty)');
    if (invalid) {
      document.getElementById(invalid.id.replace(/^e-/, ''))?.focus();
      say('Please correct the highlighted fields.', false);
      return;
    }
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
    say('Submitting ticket...', true);
    try {
      const ticket = await api('POST', '/api/tickets', {category_id: +categorySelect.value, subject, description});
      const message = $('msg');
      message.className = 'ok';
      message.textContent = 'Ticket submitted. ';
      const link = document.createElement('a');
      link.href = `/tickets/${ticket.id}`;
      link.textContent = `Open ticket #${ticket.id}`;
      message.appendChild(link);
    } catch (error) {
      Object.entries(error.fields || {}).forEach(([key, value]) => {
        if ($(`e-${key}`)) $(`e-${key}`).textContent = value;
      });
      say(error.message || 'Could not submit the ticket. Please try again.', false);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit ticket';
    }
  };
}

function formatTicketDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? (value || 'Not available') : new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'}).format(date);
}

function setDetailProgress(status) {
  const steps = ['open', 'in_progress', 'resolved', 'closed'];
  const current = steps.indexOf(status);
  $('detail-progress').setAttribute('aria-label', `Ticket progress: ${STATUS[status] || 'Unknown status'}`);
  $('detail-progress').querySelectorAll('.progress-step').forEach((item, index) => {
    item.classList.toggle('is-complete', index < current);
    item.classList.toggle('is-current', index === current);
    if (index === current) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function makeDetailTime(value) {
  const time = document.createElement('time');
  time.dateTime = value || '';
  time.textContent = formatTicketDate(value);
  return time;
}

function renderTimeline(entries) {
  const list = $('timeline');
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'timeline-empty';
    empty.textContent = 'No updates have been added yet.';
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...entries.map(entry => {
    const item = document.createElement('li');
    if (entry.kind === 'comment') {
      item.className = 'timeline-entry timeline-reply';
      const bubble = document.createElement('div'); bubble.className = 'reply-bubble';
      const heading = document.createElement('div'); heading.className = 'reply-heading';
      const actor = document.createElement('strong'); actor.textContent = entry.actor;
      heading.append(actor, makeDetailTime(entry.at));
      const body = document.createElement('p'); body.textContent = entry.body;
      bubble.append(heading, body); item.appendChild(bubble);
    } else {
      item.className = `timeline-entry timeline-system timeline-${entry.event_type || 'update'}`;
      const marker = document.createElement('span'); marker.className = 'timeline-system-marker'; marker.setAttribute('aria-hidden', 'true');
      const content = document.createElement('div'); content.className = 'timeline-system-copy';
      const text = document.createElement('p');
      if (entry.event_type === 'created') text.textContent = `${entry.actor} submitted this ticket`;
      else if (entry.event_type === 'assigned') text.textContent = `${entry.actor} assigned this ticket to ${entry.to_staff || 'a staff member'}`;
      else text.textContent = `${entry.actor} changed the status to ${STATUS[entry.to_status] || 'updated'}`;
      if (entry.note) text.append(document.createTextNode(` · ${entry.note}`));
      content.append(text, makeDetailTime(entry.at));
      item.append(marker, content);
    }
    return item;
  }));
}

function showDetailFeedback(message, isError = false) {
  const target = $('detail-msg');
  target.className = isError ? 'portal-error' : 'portal-success';
  target.textContent = message;
}

async function loadDetail() {
  try {
    const id = document.body.dataset.ticket;
    const ticket = await api('GET', `/api/tickets/${id}`);
    $('detail-msg').textContent = '';
    $('h').textContent = `#${ticket.id} ${ticket.subject}`;
    const statusBadge = $('detail-status');
    statusBadge.className = `badge st-${ticket.status}`;
    statusBadge.textContent = STATUS[ticket.status] || 'Unknown status';
    setDetailProgress(ticket.status);
    $('desc').textContent = ticket.description;
    $('detail-category').textContent = ticket.category;
    $('detail-assignee').textContent = ticket.assignee || 'Unassigned';
    $('detail-created').replaceChildren(makeDetailTime(ticket.created_at));
    $('detail-updated').replaceChildren(makeDetailTime(ticket.updated_at));
    renderTimeline(ticket.timeline);

    const buttons = $('btns'); buttons.replaceChildren();
    const addStatusAction = (label, status) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'action-link action-primary'; button.textContent = label;
      button.addEventListener('click', () => performDetailAction(() => api('PATCH', `/api/tickets/${id}/status`, {status, note: $('note').value}), button));
      buttons.appendChild(button);
    };
    if (ticket.status !== 'closed') {
      const reply = document.createElement('button');
      reply.type = 'button'; reply.className = 'action-link action-secondary'; reply.textContent = 'Send reply';
      reply.addEventListener('click', () => performDetailAction(() => api('POST', `/api/tickets/${id}/comments`, {body: $('note').value}), reply));
      buttons.appendChild(reply);
    }
    if (role === 'staff' && ticket.status === 'open') addStatusAction('Start work', 'in_progress');
    if (role === 'staff' && ticket.status === 'in_progress') addStatusAction('Resolve ticket', 'resolved');
    if (role !== 'staff' && ticket.status === 'resolved') addStatusAction('Close ticket', 'closed');
    if (role !== 'staff' && ['resolved', 'closed'].includes(ticket.status)) addStatusAction('Reopen ticket', 'in_progress');

    const assignBox = $('assign-box');
    assignBox.hidden = !(role === 'admin' && ['open', 'in_progress'].includes(ticket.status));
    if (!assignBox.hidden) {
      if (!$('staff').dataset.loaded) {
        const staff = await api('GET', '/api/admin/users');
        $('staff').replaceChildren(new Option('Choose a staff member', ''));
        staff.filter(user => user.role === 'staff' && user.active).forEach(user => $('staff').add(new Option(user.name, user.id)));
        $('staff').dataset.loaded = 'true';
      }
      $('assign').onclick = () => performDetailAction(() => api('PATCH', `/api/tickets/${id}/assignment`, {staff_id: +$('staff').value}), $('assign'));
    }
    if (role === 'student' && ticket.status === 'open') {
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'table-delete'; remove.textContent = 'Delete ticket';
      remove.addEventListener('click', () => openDetailDelete(id));
      buttons.appendChild(remove);
    }
    $('actions').hidden = !buttons.children.length && assignBox.hidden;
  } catch (error) {
    $('detail-msg').className = 'portal-error';
    $('detail-msg').textContent = error.message || 'Ticket details could not be loaded. Refresh the page to try again.';
    $('actions').hidden = true;
    $('timeline').replaceChildren();
  }
}

async function performDetailAction(action, button) {
  document.querySelectorAll('.err[id^="e-"]').forEach(field => { field.textContent = ''; });
  const label = button.textContent;
  button.disabled = true; button.textContent = 'Saving...';
  showDetailFeedback('Saving your update...');
  try {
    await action();
    $('note').value = '';
    await loadDetail();
    showDetailFeedback('Update saved.');
  } catch (error) {
    Object.entries(error.fields || {}).forEach(([key, value]) => {
      if ($(`e-${key}`)) $(`e-${key}`).textContent = value;
    });
    showDetailFeedback(error.message || 'Could not save the update. Please try again.', true);
    if (button.isConnected) { button.disabled = false; button.textContent = label; }
  }
}

function openDetailDelete(ticketId) {
  pendingDeleteId = ticketId;
  const dialog = $('ticket-delete-dialog');
  dialog.dataset.deleted = 'false';
  $('ticket-delete-title').textContent = 'Delete this ticket?';
  $('ticket-delete-copy').textContent = `Ticket #${ticketId} will be removed from your ticket list. A record is kept for helpdesk history.`;
  $('ticket-delete-error').hidden = true;
  $('cancel-ticket-delete').hidden = false;
  $('cancel-ticket-delete').disabled = false;
  const confirm = $('confirm-ticket-delete');
  confirm.disabled = false; confirm.textContent = 'Delete ticket';
  confirm.onclick = async () => {
    confirm.disabled = true; confirm.textContent = 'Deleting...'; $('cancel-ticket-delete').disabled = true;
    try {
      await api('DELETE', `/api/tickets/${ticketId}`);
      dialog.dataset.deleted = 'true';
      $('ticket-delete-title').textContent = 'Ticket deleted';
      $('ticket-delete-copy').textContent = `Ticket #${ticketId} was deleted successfully.`;
      $('cancel-ticket-delete').hidden = true;
      confirm.disabled = false; confirm.textContent = 'Back to my tickets';
      confirm.onclick = () => { location.href = '/tickets'; };
    } catch (error) {
      confirm.disabled = false; confirm.textContent = 'Delete ticket'; $('cancel-ticket-delete').disabled = false;
      $('ticket-delete-error').textContent = error.message || 'Could not delete this ticket. Please try again.';
      $('ticket-delete-error').hidden = false;
    }
  };
  dialog.showModal();
  $('cancel-ticket-delete').focus();
}

if ($('cancel-ticket-delete')) $('cancel-ticket-delete').addEventListener('click', () => $('ticket-delete-dialog').close());
if ($('ticket-delete-dialog')) {
  $('ticket-delete-dialog').addEventListener('close', () => { pendingDeleteId = null; });
  $('ticket-delete-dialog').addEventListener('cancel', event => {
    if ($('ticket-delete-dialog').dataset.deleted === 'true') { event.preventDefault(); location.href = '/tickets'; }
  });
}

if (document.body.dataset.ticket) loadDetail();
