import { api, clearSession, getAdmin } from './api.js?v=36';
import { confirmDialog, confirmExit, formSignature, shellHtml } from './admin.js?v=40';
import { esc } from './util.js?v=36';

const emptyForm = () => ({ id: null, name: '', email: '', password: '' });

function modalHtml(form, saving, error) {
  return `
    <form class="kg-ed" data-save>
      <div class="kg-ed__bar">
        <button type="button" class="kg-ed__back" data-cancel>← Users</button>
        <div class="kg-ed__heading">
          <h2>${form.id ? 'Edit user' : 'Add user'}</h2>
          <p>${esc(form.name || form.email || 'New user')}</p>
        </div>
        <div class="kg-ed__actions">
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-cancel>Cancel</button>
          <button type="submit" class="kg-admin-btn" ${saving ? 'disabled' : ''}>${saving ? 'Saving…' : 'Save user'}</button>
        </div>
      </div>
      ${error ? `<p class="kg-ed__error">${esc(error)}</p>` : ''}
      <div class="kg-ed__layout">
        <div class="kg-ed__main">
          <section class="kg-ed-card">
            <header>
              <h3>Account details</h3>
              <p>The name and email this person uses to sign in to the admin.</p>
            </header>
            <div class="kg-admin-grid">
              <label>Name *
                <input name="name" required value="${esc(form.name)}">
              </label>
              <label>Email *
                <input name="email" type="email" required value="${esc(form.email)}">
              </label>
            </div>
          </section>
        </div>
        <aside class="kg-ed__side">
          <section class="kg-ed-card">
            <header>
              <h3>Password</h3>
              <p>${form.id ? 'Leave blank to keep the current password.' : 'At least 10 characters.'}</p>
            </header>
            <label>${form.id ? 'New password' : 'Password *'}
              <input name="password" type="password" minlength="10" autocomplete="new-password" ${form.id ? '' : 'required'} placeholder="At least 10 characters">
            </label>
          </section>
        </aside>
      </div>
    </form>`;
}

export async function renderAdminUsers(root, navigate) {
  try {
    await api('/auth/me');
  } catch {
    navigate('/admin/login', true);
    return () => {};
  }

  const state = { baseline: null, users: [], loading: false, error: '', modal: false, saving: false, formError: '', form: emptyForm() };
  const me = () => getAdmin() || {};

  async function load() {
    state.loading = true;
    state.error = '';
    paint();
    try {
      state.users = (await api('/auth/users')).users || [];
    } catch (err) {
      state.error = err.message || 'Failed to load users';
    } finally {
      state.loading = false;
      paint();
    }
  }

  function paint() {
    const list = `
      <div class="kg-admin-portfolio">
        <div class="kg-admin-toolbar">
          <button type="button" class="kg-admin-btn" data-add>Add user</button>
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-refresh ${state.loading ? 'disabled' : ''}>Refresh</button>
        </div>
        ${state.error ? `<p class="kg-admin-login__error">${esc(state.error)}</p>` : ''}
        ${state.loading && !state.users.length ? '<p>Loading…</p>' : ''}
        <div class="kg-admin-table-wrap">
          <table class="kg-admin-table">
            <thead><tr><th>Name</th><th>Email</th><th>Created</th><th></th></tr></thead>
            <tbody>
              ${state.users.map((user) => `
                <tr>
                  <td><strong>${esc(user.name)}</strong>${String(user.id) === String(me().id) ? '<div class="kg-muted">You</div>' : ''}</td>
                  <td>${esc(user.email)}</td>
                  <td>${esc(String(user.created_at || '').slice(0, 10) || '—')}</td>
                  <td><div class="kg-admin-row-actions">
                    <button type="button" data-edit="${user.id}">Edit</button>
                    ${String(user.id) === String(me().id) ? '' : `<button type="button" class="danger" data-del="${user.id}">Delete</button>`}
                  </div></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    root.innerHTML = shellHtml(
      state.modal ? (state.form.id ? 'Edit user' : 'Add user') : 'Users',
      state.modal ? modalHtml(state.form, state.saving, state.formError) : list,
      'users',
    );
    window.scrollTo(0, 0);
    const editor = root.querySelector('[data-save]');
    if (!state.modal || !editor) state.baseline = null;
    else if (!state.baseline) state.baseline = formSignature(editor);
  }

  const find = (id) => state.users.find((user) => String(user.id) === String(id));
  const readForm = (formEl) => {
    const data = new FormData(formEl);
    return {
      ...state.form,
      name: String(data.get('name') || '').trim(),
      email: String(data.get('email') || '').trim(),
      password: String(data.get('password') || ''),
    };
  };

  const onClick = async (event) => {
    if (event.target.closest('[data-logout]')) {
      if (!(await confirmDialog({ title: 'Log out?', message: 'You will need to sign in again to manage content.', confirmLabel: 'Log out', cancelLabel: 'Stay signed in' }))) return;
      try { await api('/auth/logout', { method: 'POST' }); } catch {}
      clearSession();
      navigate('/admin/login', true);
      return;
    }
    if (event.target.closest('[data-add]')) {
      state.form = emptyForm();
      state.formError = '';
      state.modal = true;
      paint();
      return;
    }
    if (event.target.closest('[data-refresh]')) {
      await load();
      return;
    }
    const editId = event.target.closest('[data-edit]')?.dataset.edit;
    if (editId) {
      const user = find(editId);
      if (!user) return;
      state.form = { id: user.id, name: user.name, email: user.email, password: '' };
      state.formError = '';
      state.modal = true;
      paint();
      return;
    }
    const delId = event.target.closest('[data-del]')?.dataset.del;
    if (delId) {
      const user = find(delId);
      if (!user) return;
      const ok = await confirmDialog({ title: 'Delete user?', message: `${user.email} will no longer be able to sign in.`, confirmLabel: 'Delete user', danger: true });
      if (!ok) return;
      try {
        await api(`/auth/users?id=${user.id}`, { method: 'DELETE' });
        await load();
      } catch (err) {
        state.error = err.message || 'Delete failed';
        paint();
      }
      return;
    }
    if (event.target.closest('[data-cancel]')) {
      const formEl = root.querySelector('[data-save]');
      if (formEl) state.form = readForm(formEl);
      const ok = await confirmExit(formEl, state.baseline, 'user');
      if (!ok) return;
      state.modal = false;
      paint();
    }
  };

  const onSubmit = async (event) => {
    const formEl = event.target.closest('[data-save]');
    if (!formEl) return;
    event.preventDefault();
    state.form = readForm(formEl);
    state.saving = true;
    state.formError = '';
    paint();
    try {
      const { id, name, email, password } = state.form;
      if (id) {
        const res = await api(`/auth/users?id=${id}`, { method: 'PUT', body: { name, email, ...(password ? { new_password: password } : {}) } });
        if (res.self && password) {
          clearSession();
          navigate('/admin/login', true);      
          return;
        }
      } else { 
        await api('/auth/users', { method: 'POST', body: { name, email, password } });
      }
      state.modal = false;
      state.saving = false;
      await load();
    } catch (err) {
      state.formError = err.message || 'Save failed';
      state.saving = false;
      paint();
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  await load();

  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
  };
}
