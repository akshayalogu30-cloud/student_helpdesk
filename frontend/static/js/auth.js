const $ = id => document.getElementById(id);
if ($('login-form')) $('login-form').onsubmit = async e => {
  e.preventDefault(); say('Signing in...', true);
  try {
    const r = await api('POST', '/api/login', {email: $('email').value, password: $('password').value});
    location.href = r.must_change_password ? '/account/password' : '/tickets';
  } catch (er) { say(er.message, false); }
};
if ($('pw-form')) $('pw-form').onsubmit = async e => {
  e.preventDefault();
  if ($('new').value !== $('conf').value) return say('Passwords do not match', false);
  say('Saving...', true);
  try { await api('POST', '/api/account/password', {current_password: $('cur').value, new_password: $('new').value}); location.href = '/tickets'; }
  catch (er) { say(er.message, false); }
};
