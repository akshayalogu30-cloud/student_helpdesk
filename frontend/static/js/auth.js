const $ = id => document.getElementById(id);
if ($('login-form')) $('login-form').onsubmit = async e => {
  e.preventDefault();
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true; button.textContent = 'Signing in...'; say('Signing in...', true);
  try {
    const r = await api('POST', '/api/login', {email: $('email').value, password: $('password').value});
    const landingPage = {student: '/student/dashboard', staff: '/staff/dashboard', admin: '/admin/dashboard'}[r.role] || '/tickets';
    location.href = r.must_change_password ? '/account/password' : landingPage;
  } catch (er) { say(er.message || 'Could not sign in. Please try again.', false); }
  finally { button.disabled = false; button.textContent = 'Sign in'; }
};
if ($('pw-form')) $('pw-form').onsubmit = async e => {
  e.preventDefault();
  document.querySelectorAll('#pw-form .err').forEach(field => field.textContent = '');
  if (!$('cur').value) $('e-current_password').textContent = 'Enter your current password.';
  if ($('new').value.length < 12 || $('new').value.length > 128) $('e-new_password').textContent = 'Use 12 to 128 characters.';
  if ($('new').value !== $('conf').value) $('e-conf').textContent = 'Passwords do not match.';
  const invalid = document.querySelector('#pw-form .err:not(:empty)');
  if (invalid) {
    const fieldIds = {'e-current_password': 'cur', 'e-new_password': 'new', 'e-conf': 'conf'};
    $(fieldIds[invalid.id]).focus();
    say('Please correct the highlighted fields.', false);
    return;
  }
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true; button.textContent = 'Updating...'; say('Updating password...', true);
  try { await api('POST', '/api/account/password', {current_password: $('cur').value, new_password: $('new').value}); location.href = '/tickets'; }
  catch (er) {
    Object.entries(er.fields || {}).forEach(([key, message]) => { if ($('e-' + key)) $('e-' + key).textContent = message; });
    say(er.message || 'Could not update the password. Please try again.', false);
  }
  finally { button.disabled = false; button.textContent = 'Update password'; }
};
