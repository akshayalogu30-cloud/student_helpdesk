const $ = id => document.getElementById(id);
async function load() {
  $('rows').replaceChildren(...(await api('GET', '/api/admin/users')).map(u => {
    const tr = document.createElement('tr'); cell(tr, u.name); cell(tr, u.email); cell(tr, u.role); cell(tr, u.active ? 'Active' : 'Inactive');
    const b = document.createElement('button'); b.type = 'button'; b.textContent = u.active ? 'Deactivate' : 'Activate';
    b.onclick = async () => { try { await api('PATCH', '/api/admin/users/' + u.id, {active: !u.active}); say('Updated', true); } catch (e) { say(e.message, false); } load(); };
    cell(tr, '').appendChild(b); return tr; }));
}
$('user-form').onsubmit = async e => {
  e.preventDefault(); say('Creating...', true);
  try { await api('POST', '/api/admin/users', {name: $('n').value, email: $('e').value, role: $('r').value, temporary_password: $('p').value});
    say('Account created. Share the temporary password privately.', true); e.target.reset(); load(); }
  catch (er) { say(er.message, false); }
};
load();
