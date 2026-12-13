const profileForm = document.getElementById('profile-form');
if (profileForm) profileForm.onsubmit = async event => {
  event.preventDefault();
  const name = document.getElementById('profile-name-input').value.trim();
  say('Saving profile...', true);
  try {
    const profile = await api('PATCH', '/api/account/profile', {name});
    document.getElementById('profile-name').textContent = profile.name;
    document.querySelector('.profile-avatar-initial').textContent = profile.name.charAt(0).toUpperCase();
    const navName = document.querySelector('.who strong');
    const navAvatar = document.querySelector('.who .avatar');
    if (navName) navName.textContent = profile.name;
    if (navAvatar) navAvatar.querySelector('.avatar-initial').textContent = profile.name.charAt(0).toUpperCase();
    say('Profile saved.', true);
  } catch (error) {
    say(error.message || 'Could not save your profile. Please try again.', false);
  }
};

function refreshPictureImages(show) {
  document.querySelectorAll('.profile-avatar-image, .avatar-image').forEach(image => {
    image.hidden = !show;
    if (show) image.src = '/account/profile/picture?v=' + Date.now();
  });
  document.getElementById('remove-picture').hidden = !show;
}

const pictureForm = document.getElementById('picture-form');
if (pictureForm) pictureForm.onsubmit = async event => {
  event.preventDefault();
  const input = document.getElementById('profile-picture');
  const file = input.files[0];
  const message = document.getElementById('picture-msg');
  if (!file) { message.textContent = 'Choose a PNG or JPEG image first.'; return; }
  if (!['image/png', 'image/jpeg'].includes(file.type)) { message.textContent = 'Choose a PNG or JPEG image.'; return; }
  if (file.size > 4 * 1024 * 1024) { message.textContent = 'The image must be 4 MB or smaller.'; return; }
  const data = new FormData(); data.append('picture', file);
  message.textContent = 'Uploading picture...';
  try {
    await api('POST', '/api/account/profile-picture', data);
    refreshPictureImages(true);
    input.value = '';
    message.textContent = 'Profile picture updated.';
  } catch (error) {
    message.textContent = error.message || 'Could not upload the picture. Please try again.';
  }
};

const removePicture = document.getElementById('remove-picture');
if (removePicture) removePicture.onclick = async () => {
  if (!window.confirm('Remove your profile picture?')) return;
  const message = document.getElementById('picture-msg');
  removePicture.disabled = true;
  try {
    await api('DELETE', '/api/account/profile-picture');
    refreshPictureImages(false);
    message.textContent = 'Profile picture removed.';
  } catch (error) {
    message.textContent = error.message || 'Could not remove the picture. Please try again.';
  } finally { removePicture.disabled = false; }
};
