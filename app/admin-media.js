import { api, clearSession } from './api.js?v=36';
import { confirmDialog, shellHtml } from './admin.js?v=40';
import { esc } from './util.js?v=36';

const fullUrl = (url) => (/^https?:\/\//i.test(url) ? url : location.origin + url);

function sizeLabel(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function snippet(item) {
  const src = fullUrl(item.url);
  return item.kind === 'video'
    ? `<video src="${src}" controls playsinline style="max-width:100%"></video>`
    : `<img src="${src}" alt="" style="max-width:100%">`;
}

function cardHtml(item) {
  const thumb = item.kind === 'video'
    ? `<video src="${esc(item.url)}#t=0.1" muted preload="metadata"></video><span class="kg-media__tag">Video</span>`
    : `<img src="${esc(item.url)}" alt="" loading="lazy">`;
  return `
    <article class="kg-media__card" data-name="${esc(item.name)}" data-folder="${esc(item.folder)}">
      <div class="kg-media__thumb">${thumb}</div>
      <div class="kg-media__meta">
        <strong title="${esc(item.name)}">${esc(item.name)}</strong>
        <span>${sizeLabel(item.size)} · ${esc(new Date(item.modified * 1000).toLocaleDateString())}</span>
      </div>
      <div class="kg-media__actions">
        <button type="button" class="kg-admin-btn" data-copy="url">Copy link</button>
        <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-copy="html">Copy HTML</button>
        ${item.deletable ? '<button type="button" class="kg-admin-btn kg-admin-btn--ghost kg-media__del" data-del>Delete</button>' : ''}
      </div>
    </article>`;
}

export async function renderAdminMedia(root, navigate) {
  try {
    await api('/auth/me');
  } catch {
    navigate('/admin/login', true);
    return () => {};
  }

  const state = { items: [], loading: true, error: '', uploading: '', notice: '', query: '', kind: 'all' };
  let noticeTimer = 0;

  const visible = () => state.items.filter((item) => {
    if (state.kind !== 'all' && item.kind !== state.kind) return false;
    return !state.query || item.name.toLowerCase().includes(state.query.toLowerCase());
  });

  function gridHtml() {
    const items = visible();
    if (state.loading) return '<p>Loading…</p>';
    if (!items.length) return `<p class="kg-media__empty">${state.items.length ? 'Nothing matches your search.' : 'No media yet. Upload your first photo or video above.'}</p>`;
    return items.map(cardHtml).join('');
  }

  function paint() {
    const y = window.scrollY;
    const content = `
      <div class="kg-media">
        <div class="kg-ed-card">
          <header>
            <h3>Upload</h3>
            <p>Add photos (JPG, PNG, WEBP, GIF, up to 12 MB) or videos (MP4, WEBM, MOV, up to 50 MB). Then press <strong>Copy link</strong> and paste the link into your custom HTML block.</p>
          </header>
          <label class="kg-dropzone" data-dropzone>
            <input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" multiple hidden data-file ${state.uploading ? 'disabled' : ''}>
            <strong>${state.uploading ? esc(state.uploading) : 'Drag &amp; drop files here'}</strong>
            <span>or click to choose files</span>
          </label>
        </div>
        ${state.error ? `<p class="kg-ed__error">${esc(state.error)}</p>` : ''}
        <div class="kg-admin-toolbar kg-media__tools">
          <input type="search" data-search placeholder="Search media…" value="${esc(state.query)}">
          <select data-kind>
            ${[['all', 'All media'], ['image', 'Images'], ['video', 'Videos']].map(([v, l]) => `<option value="${v}"${state.kind === v ? ' selected' : ''}>${l}</option>`).join('')}
          </select>
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-refresh>Refresh</button>
        </div>
        <div class="kg-media__grid" data-grid>${gridHtml()}</div>
        ${state.notice ? `<div class="kg-media__toast">${esc(state.notice)}</div>` : ''}
      </div>`;
    root.innerHTML = shellHtml('Media', content, 'media');
    window.scrollTo(0, y);
  }

  function repaintGrid() {
    const grid = root.querySelector('[data-grid]');
    if (grid) grid.innerHTML = gridHtml();
  }

  function notify(text) {
    state.notice = text;
    clearTimeout(noticeTimer);
    const toast = root.querySelector('.kg-media__toast');
    if (toast) toast.textContent = text;
    else paint();
    noticeTimer = setTimeout(() => {
      state.notice = '';
      root.querySelector('.kg-media__toast')?.remove();
    }, 2200);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
  }

  async function load() {
    state.loading = true;
    state.error = '';
    paint();
    try {
      state.items = (await api('/media')).items || [];
    } catch (err) {
      state.error = err.message || 'Failed to load media';
    } finally {
      state.loading = false;
      paint();
    }
  }

  async function upload(files) {
    const list = [...files];
    if (!list.length) return;
    state.error = '';
    const failed = [];
    for (let i = 0; i < list.length; i += 1) {
      state.uploading = `Uploading ${i + 1} of ${list.length}…`;
      paint();
      const form = new FormData();
      form.append('file', list[i]);
      try {
        state.items.unshift(await api('/media', { method: 'POST', form }));
      } catch (err) {
        failed.push(`${list[i].name}: ${err.message || 'failed'}`);
      }
    }
    state.uploading = '';
    state.error = failed.join(' · ');
    paint();
    if (!failed.length) notify(list.length === 1 ? 'Uploaded. Press Copy link.' : `${list.length} files uploaded.`);
  }

  const itemOf = (el) => {
    const card = el.closest('[data-name]');
    return card && state.items.find((i) => i.name === card.dataset.name && i.folder === card.dataset.folder);
  };

  const onClick = async (event) => {
    if (event.target.closest('[data-logout]')) {
      if (!(await confirmDialog({ title: 'Log out?', message: 'You will need to sign in again to manage content.', confirmLabel: 'Log out', cancelLabel: 'Stay signed in' }))) return;
      try { await api('/auth/logout', { method: 'POST' }); } catch {}
      clearSession();
      navigate('/admin/login', true);
      return;
    }
    if (event.target.closest('[data-refresh]')) {
      await load();
      return;
    }
    const copyBtn = event.target.closest('[data-copy]');
    if (copyBtn) {
      const item = itemOf(copyBtn);
      if (!item) return;
      const html = copyBtn.dataset.copy === 'html';
      await copy(html ? snippet(item) : fullUrl(item.url));
      notify(html ? 'HTML copied.' : 'Link copied.');
      return;
    }
    if (event.target.closest('[data-del]')) {
      const item = itemOf(event.target);
      if (!item) return;
      const ok = await confirmDialog({
        title: 'Delete this file?',
        message: `${item.name} will be removed. Any page that uses its link will show a broken ${item.kind}.`,
        confirmLabel: 'Delete file',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/media?name=${encodeURIComponent(item.name)}`, { method: 'DELETE' });
        state.items = state.items.filter((i) => i !== item);
        repaintGrid();
        notify('File deleted.');
      } catch (err) {
        state.error = err.message || 'Delete failed';
        paint();
      }
    }
  };

  const onChange = (event) => {
    const input = event.target.closest('[data-file]');
    if (input) {
      const files = [...input.files];
      input.value = '';
      upload(files);
      return;
    }
    if (event.target.matches('[data-kind]')) {
      state.kind = event.target.value;
      repaintGrid();
    }
  };

  const onInput = (event) => {
    if (!event.target.matches('[data-search]')) return;
    state.query = event.target.value.trim();
    repaintGrid();
  };

  const onDragOver = (event) => {
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('is-over');
  };
  const onDragLeave = (event) => event.target.closest?.('[data-dropzone]')?.classList.remove('is-over');
  const onDrop = (event) => {
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('is-over');
    upload(event.dataTransfer?.files || []);
  };

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  root.addEventListener('dragover', onDragOver);
  root.addEventListener('dragleave', onDragLeave);
  root.addEventListener('drop', onDrop);
  await load();

  return () => {
    clearTimeout(noticeTimer);
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('input', onInput);
    root.removeEventListener('dragover', onDragOver);
    root.removeEventListener('dragleave', onDragLeave);
    root.removeEventListener('drop', onDrop);
  };
}
