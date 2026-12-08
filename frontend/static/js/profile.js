const profileForm = document.getElementById('profile-form');
if (profileForm) profileForm.onsubmit = async event => {
  event.preventDefault();
  const name = document.getElementById('profile-name-input').value.trim();
  say('Saving profile…', true);
  try {
    const profile = await api('PATCH', '/api/account/profile', {name});
    document.getElementById('profile-name').textContent = profile.name;
    document.querySelector('.profile-avatar').textContent = profile.name.charAt(0).toUpperCase();
    const navName = document.querySelector('.who strong');
    const navAvatar = document.querySelector('.who .avatar');
    if (navName) navName.textContent = profile.name;
    if (navAvatar) navAvatar.textContent = profile.name.charAt(0).toUpperCase();
    say('Profile saved.', true);
  } catch (error) {
    say(error.message || 'Could not save your profile. Please try again.', false);
  }
};
