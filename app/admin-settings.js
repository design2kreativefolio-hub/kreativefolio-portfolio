import { api, clearSession, getAdmin, getToken, setSession } from './api.js?v=36';
import { confirmDialog, shellHtml } from './admin.js?v=39';
import { esc } from './util.js?v=36';

export async function renderAdminSettings(root, navigate) {
  let me;
  try {
    me = (await api('/auth/me')).admin || getAdmin() || {};
  } catch {
    navigate('/admin/login', true);
    return () => {};
  }

  const state = { profile: { name: me.name || '', email: me.email || '' }, profileMsg: '', profileErr: '', passMsg: '', passErr: '', busy: '' };

  function paint() {
    root.innerHTML = shellHtml('Settings', `
      <div class="kg-admin-settings">
        <section class="kg-admin-panel">
          <div class="kg-admin-panel__head">
            <h2>My details</h2>
            <p>Change the name and email you use to sign in.</p>
          </div>
          <form data-profile>
            <div class="kg-admin-grid">
              <label>Name
                <input name="name" required value="${esc(state.profile.name)}">
              </label>
              <label>Email
                <input name="email" type="email" required value="${esc(state.profile.email)}">
              </label>
            </div>
            ${state.profileErr ? `<p class="kg-admin-error">${esc(state.profileErr)}</p>` : ''}
            ${state.profileMsg ? `<p class="kg-admin-success">${esc(state.profileMsg)}</p>` : ''}
            <button type="submit" class="kg-admin-btn" ${state.busy === 'profile' ? 'disabled' : ''}>${state.busy === 'profile' ? 'Saving…' : 'Save details'}</button>
          </form>
        </section>
        <section class="kg-admin-panel">
          <div class="kg-admin-panel__head">
            <h2>Change password</h2>
            <p>Use at least 10 characters. Your other signed-in sessions will be logged out.</p>
          </div>
          <form data-password>
            <div class="kg-admin-grid">
              <label>Current password
                <input name="current_password" type="password" required autocomplete="current-password">
              </label>
              <label>New password
                <input name="new_password" type="password" minlength="10" required autocomplete="new-password">
              </label>
              <label>Confirm new password
                <input name="confirm_password" type="password" minlength="10" required autocomplete="new-password">
              </label>
            </div>
            ${state.passErr ? `<p class="kg-admin-error">${esc(state.passErr)}</p>` : ''}
            ${state.passMsg ? `<p class="kg-admin-success">${esc(state.passMsg)}</p>` : ''}
            <button type="submit" class="kg-admin-btn" ${state.busy === 'password' ? 'disabled' : ''}>${state.busy === 'password' ? 'Updating…' : 'Update password'}</button>
          </form>
        </section>
      </div>`, 'settings');
  }

  const onSubmit = async (event) => {
    const profileForm = event.target.closest('[data-profile]');
    const passForm = event.target.closest('[data-password]');
    if (!profileForm && !passForm) return;
    event.preventDefault();

    if (profileForm) {
      const data = new FormData(profileForm);
      state.profile = { name: String(data.get('name') || '').trim(), email: String(data.get('email') || '').trim() };
      state.busy = 'profile';
      state.profileErr = '';
      state.profileMsg = '';
      paint();
      try {
        const res = await api(`/auth/users?id=${me.id}`, { method: 'PUT', body: state.profile });
        me = { ...me, ...res.user };
        setSession(getToken(), me);
        state.profile = { name: me.name, email: me.email };
        state.profileMsg = 'Details updated.';
      } catch (err) {
        state.profileErr = err.message || 'Could not update details';
      }
      state.busy = '';
      paint();
      return;
    }

    const data = new FormData(passForm);
    const next = String(data.get('new_password') || '');
    state.passErr = '';
    state.passMsg = '';
    if (next !== String(data.get('confirm_password') || '')) {
      state.passErr = 'New password and confirmation do not match.';
      paint();
      return;
    }
    state.busy = 'password';
    paint();
    try {
      await api('/auth/password', { method: 'PUT', body: { current_password: String(data.get('current_password') || ''), new_password: next } });
      state.passMsg = 'Password updated.';
    } catch (err) {
      state.passErr = err.message || 'Could not update password';
    }
    state.busy = '';
    paint();
  };

  const onClick = async (event) => {
    if (!event.target.closest('[data-logout]')) return;
    const ok = await confirmDialog({ title: 'Log out?', message: 'You will need to sign in again to manage content.', confirmLabel: 'Log out', cancelLabel: 'Stay signed in' });
    if (!ok) return;
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    clearSession();
    navigate('/admin/login', true);
  };

  root.addEventListener('submit', onSubmit);
  root.addEventListener('click', onClick);
  paint();

  return () => {
    root.removeEventListener('submit', onSubmit);
    root.removeEventListener('click', onClick);
  };
}
