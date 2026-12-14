const $ = id => document.getElementById(id);
async function load() {
  $('user-list-msg').textContent = 'Loading accounts...';
  try {
  $('rows').replaceChildren(...(await api('GET', '/api/admin/users')).map(u => {
    const tr = document.createElement('tr'); cell(tr, u.name); cell(tr, u.email);
    const role = document.createElement('span'); role.className = 'user-role role-' + u.role; role.textContent = u.role === 'staff' ? 'Staff' : 'Student'; cell(tr, '').appendChild(role);
    const state = document.createElement('span'); state.className = 'user-state ' + (u.active ? 'is-active' : 'is-inactive'); state.textContent = u.active ? 'Active' : 'Inactive'; cell(tr, '').appendChild(state);
    const b = document.createElement('button'); b.type = 'button'; b.className = u.active ? 'button-subtle' : 'button-activate'; b.textContent = u.active ? 'Deactivate' : 'Activate';
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Saving...';
      let resultMessage = 'Account updated.';
      try { await api('PATCH', '/api/admin/users/' + u.id, {active: !u.active}); }
      catch (e) { resultMessage = e.message || 'Could not update the account.'; }
      await load();
      $('user-list-msg').textContent = resultMessage;
    };
    cell(tr, '').appendChild(b); return tr; }));
  $('user-list-msg').textContent = '';
  } catch (_) {
    $('user-list-msg').textContent = 'Accounts could not be loaded. Refresh the page and try again.';
  }
}
$('user-form').onsubmit = async e => {
  e.preventDefault(); document.querySelectorAll('#user-form .err').forEach(field => field.textContent = '');
  if (!$('n').value.trim()) $('e-name').textContent = 'Enter a name.';
  if (!$('e').value.trim() || $('e').validity.typeMismatch) $('e-email').textContent = 'Enter a valid school email.';
  if (!$('p').value || $('p').value.length < 12 || $('p').value.length > 128) $('e-temporary_password').textContent = 'Use 12 to 128 characters.';
  const invalid = document.querySelector('#user-form .err:not(:empty)');
  if (invalid) {
    const fieldIds = {'e-name': 'n', 'e-email': 'e', 'e-temporary_password': 'p'};
    document.getElementById(fieldIds[invalid.id])?.focus();
    say('Please correct the highlighted fields.', false);
    return;
  }
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true; button.textContent = 'Creating...'; say('Creating account...', true);
  try { await api('POST', '/api/admin/users', {name: $('n').value, email: $('e').value, role: $('r').value, temporary_password: $('p').value});
    say('Account created. Share the temporary password privately.', true); e.target.reset(); await load(); }
  catch (er) {
    Object.entries(er.fields || {}).forEach(([key, message]) => { if ($('e-' + key)) $('e-' + key).textContent = message; });
    if (er.code === 'duplicate_email') $('e-email').textContent = 'This email is already in use.';
    say(er.message || 'Could not create the account. Please try again.', false);
  }
  finally { button.disabled = false; button.textContent = 'Create account'; }
};
load();
