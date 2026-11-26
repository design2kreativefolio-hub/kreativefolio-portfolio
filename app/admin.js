import { api, clearSession, getAdmin, getToken, setSession } from './api.js?v=36';
import { initRichEditors } from './rich.js?v=37';
import { enhanceSelects } from './select.js?v=36';
import { CATEGORIES, PODCAST_TAB, youtubeId, mediaKind, LOGO_DARK, LOGO_LIGHT, absUrl, esc, mediaPath, unique } from './util.js?v=36';

function emptyForm() {
  return {
    id: null,
    title: '',
    slug: '',
    category: 'Branding',
    tagsText: '',
    summary: '',
    content: '',
    image: '',
    video_url: '',
    gallery: [],
    seo_title: '',
    seo_description: '',
    seo_keywords: '',
    sort_order: 0,
    status: 'published',
    is_featured: false,
  };
}

const STATUSES = [['published', 'Published'], ['draft', 'Draft'], ['unpublished', 'Unpublished']];
const statusOf = (item) => item.status || (item.is_published ? 'published' : 'unpublished');
const statusOptions = (current) => STATUSES.map(([value, label]) => `<option value="${value}"${current === value ? ' selected' : ''}>${label}</option>`).join('');

function normalizeGallery(value) {
  if (!Array.isArray(value)) return [];
  return value.map(mediaPath).filter(Boolean);
}

/** Snapshot of a form's current values, used to detect unsaved changes. */
export function formSignature(formEl) {
  const rows = [];
  new FormData(formEl).forEach((value, key) => { if (typeof value === 'string') rows.push([key, value]); });
  return JSON.stringify(rows);
}

/** Resolves true when it is fine to leave the editor: nothing changed, or the user confirms. */
export async function confirmExit(formEl, baseline, noun = 'item') {
  if (!formEl || !baseline || formSignature(formEl) === baseline) return true;
  return confirmDialog({
    title: 'Exit without saving?',
    message: `You have unsaved changes to this ${noun}. If you exit now, they will be lost.`,
    confirmLabel: 'Exit without saving',
    cancelLabel: 'Keep editing',
    danger: true,
  });
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'kg-admin-confirm';
    wrap.innerHTML = `
      <div class="kg-admin-confirm__panel" tabindex="-1">
        <div class="kg-admin-confirm__icon${danger ? ' is-danger' : ''}" aria-hidden="true">
          ${danger
            ? '<svg viewBox="0 0 24 24" width="28" height="28" fill="none"><path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>'
            : '<svg viewBox="0 0 24 24" width="28" height="28" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"></circle><path d="M12 8v5m0 3h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>'}
        </div>
        <h2>${esc(title)}</h2>
        ${message ? `<p>${esc(message)}</p>` : ''}
        <div class="kg-admin-confirm__actions">
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-cancel>${esc(cancelLabel)}</button>
          <button type="button" class="kg-admin-btn${danger ? ' kg-admin-btn--danger' : ''}" data-ok>${esc(confirmLabel)}</button>
        </div>
      </div>
    `;
    const finish = (value) => {
      wrap.remove();
      resolve(value);
    };
    let downOnWrap = false;
    wrap.addEventListener('mousedown', (event) => { downOnWrap = event.target === wrap; });
    wrap.addEventListener('click', (event) => {
      if ((event.target === wrap && downOnWrap) || event.target.closest('[data-cancel]')) finish(false);
      if (event.target.closest('[data-ok]')) finish(true);
    });
    document.body.appendChild(wrap);
    wrap.querySelector('[data-ok]').focus();
  });
}

export async function renderLogin(root, navigate) {
  if (getToken()) {
    try {
      await api('/auth/me');
      navigate('/admin', true);
      return () => {};
    } catch {
      clearSession();
    }
  }

  root.innerHTML = `
    <div class="kg-admin-login">
      <form class="kg-admin-login__card" data-login>
        <img src="${LOGO_DARK}" alt="Kreativefolio" class="kg-admin-login__logo">
        <h1>Admin Login</h1>
        <p>Manage portfolio projects.</p>
        <label>Email
          <input name="email" type="email" required autocomplete="username" value="admin@kreativefolio.com">
        </label>
        <label>Password
          <div class="kg-admin-password">
            <input name="password" type="password" required autocomplete="current-password">
            <button type="button" class="kg-admin-password__toggle" data-toggle>Show</button>
          </div>
        </label>
        <p class="kg-admin-login__error" data-error hidden></p>
        <button type="submit">Sign in</button>
      </form>
    </div>
  `;

  const form = root.querySelector('[data-login]');
  const error = root.querySelector('[data-error]');
  const password = form.querySelector('input[name="password"]');
  const toggle = root.querySelector('[data-toggle]');

  const onToggle = () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Hide' : 'Show';
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Signing in…';
    error.hidden = true;
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: {
          email: form.email.value.trim(),
          password: form.password.value,
        },
      });
      setSession(data.token, data.admin);
      navigate('/admin', true);
    } catch (err) {
      error.hidden = false;
      error.textContent = err.message || 'Login failed';
      submit.disabled = false;
      submit.textContent = 'Sign in';
    }
  };

  toggle.addEventListener('click', onToggle);
  form.addEventListener('submit', onSubmit);
  return () => {
    toggle.removeEventListener('click', onToggle);
    form.removeEventListener('submit', onSubmit);
  };
}

const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NAV_ICONS = {
  portfolio: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  cases: svg('<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-5"/><path d="M12 16V8"/><path d="M16 16v-3"/>'),
  media: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-8 9"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.8c1.9.7 3.1 2.5 3.5 5.2"/>'),
  site: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>'),
};

function galleryThumb(url) {
  const kind = mediaKind(url);
  if (kind === 'video') return `<div class="kg-admin-gallery__media"><video src="${esc(url)}#t=0.1" muted preload="metadata"></video><span class="kg-admin-gallery__tag">Reel</span></div>`;
  if (kind === 'youtube') return `<div class="kg-admin-gallery__media"><img src="https://i.ytimg.com/vi/${esc(youtubeId(url))}/mqdefault.jpg" alt=""><span class="kg-admin-gallery__tag">YouTube</span></div>`;
  if (kind === 'instagram') return `<div class="kg-admin-gallery__media is-ig"><span class="kg-admin-gallery__tag">Instagram reel</span></div>`;
  return `<img src="${esc(url)}" alt="">`;
}

export function shellHtml(title, content, active = 'portfolio') {
  const admin = getAdmin() || {};
  return `
    <div class="kg-admin">
      <aside class="kg-admin__side">
        <div class="kg-admin__brand">
          <img src="${LOGO_LIGHT}" alt="Kreativefolio">
          <span>Admin</span>
        </div>
        <nav>
          <a href="${absUrl('admin')}"${active === 'portfolio' ? ' class="router-link-active"' : ''}>${NAV_ICONS.portfolio}<span>Portfolio</span></a>
          <a href="${absUrl('admin/case-studies')}"${active === 'cases' ? ' class="router-link-active"' : ''}>${NAV_ICONS.cases}<span>Case studies</span></a>
          <a href="${absUrl('admin/media')}"${active === 'media' ? ' class="router-link-active"' : ''}>${NAV_ICONS.media}<span>Media</span></a>
          <a href="${absUrl('admin/users')}"${active === 'users' ? ' class="router-link-active"' : ''}>${NAV_ICONS.users}<span>Users</span></a>
          <a href="${absUrl('')}" target="_blank" rel="noopener">${NAV_ICONS.site}<span>View website</span></a>
        </nav>
        <div class="kg-admin__bottom">
          <a href="${absUrl('admin/settings')}" class="kg-admin__settings${active === 'settings' ? ' router-link-active' : ''}">${NAV_ICONS.settings}<span>Settings</span></a>
          <button type="button" class="kg-admin__logout" data-logout>${NAV_ICONS.logout}<span>Log out</span></button>
          ${admin.email ? `<p class="kg-admin__me">${esc(admin.name || admin.email)}<small>${esc(admin.email)}</small></p>` : ''}
        </div>
      </aside>
      <main class="kg-admin__main">
        <header class="kg-admin__top">
          <div>
            <h1>${esc(title)}</h1>
            ${admin.email ? `<p>Signed in as ${esc(admin.email)}</p>` : ''}
          </div>
        </header>
        <div class="kg-admin__content">${content}</div>
      </main>
    </div>
  `;
}

function galleryGridHtml(gallery) {
  return `
    <div class="kg-admin-gallery__grid">
      ${gallery.map((url, index) => `
        <div class="kg-admin-gallery__item">
          ${galleryThumb(url)}
          <div class="kg-admin-gallery__actions">
            <button type="button" data-move="${index}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" data-move="${index}" data-dir="1" ${index === gallery.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="danger" data-remove="${index}">Remove</button>
          </div>
        </div>
      `).join('')}
    </div>`;
}

function modalHtml(form, mode, saving, uploading, formError) {
  const heading = mode === 'duplicate' ? 'Duplicate project' : mode === 'edit' ? 'Edit project' : 'Add project';
  const podcast = form.category === PODCAST_TAB;
  const busy = saving || uploading;
  const uploadError = formError && /upload|file|size|allowed/i.test(formError);
  return `
    <form class="kg-ed" data-save>
      <div class="kg-ed__bar">
        <button type="button" class="kg-ed__back" data-cancel>← Projects</button>
        <div class="kg-ed__heading">
          <h2>${heading}</h2>
          <p>${esc(form.title || 'Untitled project')}</p>
        </div>
        <div class="kg-ed__actions">
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-cancel>Cancel</button>
          ${podcast ? '' : `<button type="submit" class="kg-admin-btn kg-admin-btn--ghost" data-preview ${busy ? 'disabled' : ''}>Save &amp; preview</button>`}
          <button type="submit" class="kg-admin-btn kg-admin-btn--ghost" data-draft ${busy ? 'disabled' : ''}>Save as draft</button>
          <button type="submit" class="kg-admin-btn" ${busy ? 'disabled' : ''}>${saving ? 'Saving…' : uploading ? 'Uploading…' : 'Save'}</button>
        </div>
      </div>
      ${formError && !uploadError ? `<p class="kg-ed__error">${esc(formError)}</p>` : ''}
      <div class="kg-ed__layout">
        <div class="kg-ed__main">
          <section class="kg-ed-card">
            <header><h3>Basics</h3></header>
            <div class="kg-admin-grid">
              <label>Title *
                <input name="title" required value="${esc(form.title)}">
              </label>
              ${podcast ? '' : `<label>URL slug
                <input name="slug" placeholder="auto from title" value="${esc(form.slug)}">
              </label>`}
            </div>
            ${podcast ? '' : `<label>Tags
              <input name="tagsText" placeholder="Branding, Print" value="${esc(form.tagsText)}">
              <small>Separate tags with commas.</small>
            </label>`}
          </section>

          ${podcast ? `
          <section class="kg-ed-card">
            <header><h3>Podcast video</h3></header>
            <label>YouTube link *
              <input name="video_url" required placeholder="https://www.youtube.com/watch?v=..." value="${esc(form.video_url)}">
            </label>
            ${youtubeId(form.video_url) ? `<img class="kg-admin-preview" alt="" src="https://i.ytimg.com/vi/${esc(youtubeId(form.video_url))}/mqdefault.jpg">` : ''}
          </section>
          <section class="kg-ed-card kg-admin-gallery">
            <header>
              <h3>Reels (optional)</h3>
              <p>Reels added here appear in a separate Reels slider below the podcast videos.</p>
            </header>
            <div class="kg-admin-linkrow">
              <input data-link-input placeholder="Paste a YouTube Shorts or Instagram reel link">
              <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-add-link>Add reel</button>
            </div>
            ${form.gallery.length ? galleryGridHtml(form.gallery) : ''}
          </section>
          ` : `
          <section class="kg-ed-card">
            <header><h3>Summary</h3></header>
            <label>Short summary
              <textarea name="summary" rows="2">${esc(form.summary)}</textarea>
            </label>
          </section>`}

          <section class="kg-ed-card">
            <header><h3>${podcast ? 'Description' : 'Full description'}</h3></header>
            <textarea name="content" data-rich rows="5">${esc(form.content)}</textarea>
          </section>

          ${podcast ? '' : `
          <section class="kg-ed-card kg-admin-gallery">
            <header>
              <h3>Gallery images &amp; reels</h3>
              <p>Shown in the project gallery. Upload reels as MP4 (vertical 9:16 works best, max <strong>15 MB</strong> per video), or paste a link. Export images as RGB / sRGB; CMYK uploads are auto-converted.</p>
            </header>
            <label class="kg-dropzone" data-dropzone>
              <input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" multiple ${uploading ? 'disabled' : ''} data-gallery hidden>
              <strong>${uploading ? 'Uploading…' : 'Drag &amp; drop images / reels here'}</strong>
              <span>or click to select multiple files</span>
            </label>
            <div class="kg-admin-linkrow">
              <input data-link-input placeholder="Or paste a reel / video link: YouTube, Shorts, Instagram reel or .mp4 URL">
              <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-add-link>Add link</button>
            </div>
            ${form.gallery.length ? galleryGridHtml(form.gallery) : `
              <label>Or paste image URLs (one per line)
                <textarea name="galleryText" rows="3" placeholder="/assets/media/works/img-s-31.webp">${esc(form.gallery.join('\n'))}</textarea>
              </label>
            `}
          </section>`}

          <section class="kg-ed-card">
            <header>
              <h3>Search engine listing</h3>
              <p>Optional. Leave blank to use the defaults.</p>
            </header>
            <label>SEO title
              <input name="seo_title" value="${esc(form.seo_title)}">
            </label>
            <label>SEO description
              <textarea name="seo_description" rows="2">${esc(form.seo_description)}</textarea>
            </label>
            <label>SEO keywords
              <input name="seo_keywords" value="${esc(form.seo_keywords)}">
            </label>
          </section>
        </div>

        <aside class="kg-ed__side">
          <section class="kg-ed-card">
            <header><h3>Publish</h3></header>
            <label class="kg-status-field">Status
              <select name="status">${statusOptions(form.status)}</select>
            </label>
            <label>Category *
              <select name="category" required>
                ${unique([...CATEGORIES.slice(0, -1), PODCAST_TAB, CATEGORIES[CATEGORIES.length - 1], form.category]).map((cat) => `<option value="${esc(cat)}"${form.category === cat ? ' selected' : ''}>${esc(cat)}</option>`).join('')}
              </select>
            </label>
            <label>Sort order
              <input name="sort_order" type="number" value="${esc(form.sort_order)}">
            </label>
            ${podcast ? '' : `<label class="kg-check"><input name="is_featured" type="checkbox"${form.is_featured ? ' checked' : ''}> Featured project</label>`}
          </section>
          ${podcast ? '' : `
          <section class="kg-ed-card">
            <header>
              <h3>Cover image</h3>
              <p>Shown on the portfolio grid.</p>
            </header>
            ${form.image ? `<img src="${esc(form.image)}" alt="" class="kg-admin-preview">` : ''}
            <label class="kg-file">Upload cover image
              <input type="file" accept="image/*" data-cover>
            </label>
            <label>Or image URL
              <input name="image" placeholder="/api/uploads/portfolio/..." value="${esc(form.image)}">
            </label>
            ${uploading ? '<p class="kg-upload-status">Uploading… please wait, Save is disabled until it finishes.</p>' : ''}
            ${uploadError ? `<p class="kg-admin-login__error">${esc(formError)}</p>` : ''}
          </section>`}
        </aside>
      </div>
    </form>
  `;
}

function readForm(formEl, current) {
  const data = new FormData(formEl);
  const galleryText = String(data.get('galleryText') || '');
  return {
    ...current,
    title: String(data.get('title') || ''),
    slug: data.has('slug') ? String(data.get('slug') || '') : current.slug,
    category: String(data.get('category') || 'Branding'),
    tagsText: data.has('tagsText') ? String(data.get('tagsText') || '') : current.tagsText,
    summary: data.has('summary') ? String(data.get('summary') || '') : current.summary,
    content: String(data.get('content') || ''),
    image: data.has('image') ? String(data.get('image') || '') : current.image,
    video_url: data.has('video_url') ? String(data.get('video_url') || '').trim() : current.video_url,
    seo_title: String(data.get('seo_title') || ''),
    seo_description: String(data.get('seo_description') || ''),
    seo_keywords: String(data.get('seo_keywords') || ''),
    sort_order: Number(data.get('sort_order') || 0),
    status: String(data.get('status') || 'published'),
    is_featured: formEl.querySelector('[name="is_featured"]')?.checked ?? current.is_featured,
    gallery: current.gallery.length ? current.gallery : galleryText.split(/\n+/).map((line) => line.trim()).filter(Boolean),
  };
}

export async function renderAdmin(root, navigate) {
  try {
    await api('/auth/me');
  } catch {
    navigate('/admin/login', true);
    return () => {};
  }

  const state = {
    items: [],
    loading: false,
    error: '',
    modal: false,
    mode: 'create',
    saving: false,
    uploading: false,
    filter: 'all',
    category: 'all',
    search: '',
    formError: '',
    form: emptyForm(),
  };

  async function load() {
    state.loading = true;
    state.error = '';
    paint();
    try {
      const data = await api('/portfolio');
      state.items = (data.items || []).map((item) => ({
        ...item,
        image: mediaPath(item.image),
        gallery: normalizeGallery(item.gallery),
      }));
    } catch (err) {
      state.error = err.message || 'Failed to load portfolio';
    } finally {
      state.loading = false;
      paint();
    }
  }

  function categoryChoices() {
    return unique([...CATEGORIES.slice(0, -1), PODCAST_TAB, CATEGORIES[CATEGORIES.length - 1], ...state.items.map((item) => item.category)].filter(Boolean));
  }

  function visibleItems() {
    const q = state.search.trim().toLowerCase();
    return state.items.filter((item) => {
      if (state.filter !== 'all' && statusOf(item) !== state.filter) return false;
      if (state.category !== 'all' && item.category !== state.category) return false;
      if (!q) return true;
      return [item.title, item.summary, item.category, item.slug, (item.tags || []).join(' ')].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }

  function rowsHtml() {
    const list = visibleItems();
    if (!list.length) return `<tr><td colspan="6" class="kg-muted">${state.loading ? 'Loading…' : 'No projects match your search or filters.'}</td></tr>`;
    return list.map((item) => `

                <tr>
                  <td>${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.title)}" class="kg-admin-thumb">` : youtubeId(item.video_url) ? `<img src="https://i.ytimg.com/vi/${esc(youtubeId(item.video_url))}/default.jpg" alt="" class="kg-admin-thumb">` : ''}</td>
                  <td><strong>${esc(item.title)}</strong><div class="kg-muted">${esc(item.summary || '—')}</div></td>
                  <td>${esc(item.category)}</td>
                  <td>${item.category === PODCAST_TAB ? 'Video' : `${(item.gallery || []).length} images`}</td>
                  <td><select class="kg-status-select is-${statusOf(item)}" data-status="${item.id}" aria-label="Post status">${statusOptions(statusOf(item))}</select></td>
                  <td>
                    <div class="kg-admin-row-actions">
                      <a href="${esc(item.category === PODCAST_TAB ? item.video_url || '#' : absUrl(`portfolio/${item.slug}`) + (statusOf(item) === 'published' ? '' : '?preview=1'))}" target="_blank" rel="noopener">${item.category !== PODCAST_TAB && statusOf(item) !== 'published' ? 'Preview' : 'View'}</a>
                      <button type="button" data-edit="${item.id}">Edit</button>
                      <button type="button" data-dup="${item.id}">Duplicate</button>
                      <button type="button" class="danger" data-del="${item.id}">Delete</button>
                    </div>
                  </td>
                </tr>
    `).join('');
  }

  function paint() {
    const keepY = state.modal && root.querySelector('.kg-ed') ? window.scrollY : 0;
    const list = `
      <div class="kg-admin-portfolio">
        <div class="kg-admin-toolbar">
          <button type="button" class="kg-admin-btn" data-add>Add project</button>
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-refresh ${state.loading ? 'disabled' : ''}>Refresh</button>
          <input type="search" class="kg-admin-search" data-search placeholder="Search projects…" value="${esc(state.search)}" aria-label="Search projects">
          <select class="kg-admin-filter" data-category aria-label="Filter by category">
            <option value="all"${state.category === 'all' ? ' selected' : ''}>All categories</option>
            ${categoryChoices().map((cat) => `<option value="${esc(cat)}"${state.category === cat ? ' selected' : ''}>${esc(cat)} (${state.items.filter((i) => i.category === cat).length})</option>`).join('')}
          </select>
          <select class="kg-admin-filter" data-filter aria-label="Filter by status">
            <option value="all"${state.filter === 'all' ? ' selected' : ''}>All posts (${state.items.length})</option>
            ${STATUSES.map(([value, label]) => `<option value="${value}"${state.filter === value ? ' selected' : ''}>${label} (${state.items.filter((i) => statusOf(i) === value).length})</option>`).join('')}
          </select>
        </div>
        ${state.error ? `<p class="kg-admin-login__error">${esc(state.error)}</p>` : ''}
        ${state.loading && !state.items.length ? '<p>Loading…</p>' : ''}
        <div class="kg-admin-table-wrap">
          <table class="kg-admin-table">
            <thead>
              <tr>
                <th>Image</th>
                <th>Title</th>
                <th>Category</th>
                <th>Gallery</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml()}
            </tbody>
          </table>
        </div>
      </div>
    `;
    root.innerHTML = shellHtml(
      state.modal ? (state.mode === 'edit' ? 'Edit project' : state.mode === 'duplicate' ? 'Duplicate project' : 'Add project') : 'Portfolio',
      state.modal ? modalHtml(state.form, state.mode, state.saving, state.uploading, state.formError) : list,
    );
    initRichEditors(root);
    enhanceSelects(root);
    window.scrollTo(0, keepY);
    const editor = root.querySelector('[data-save]');
    if (!state.modal || !editor) state.baseline = null;
    else if (!state.baseline) state.baseline = formSignature(editor);
  }

  async function uploadFile(file) {
    const form = new FormData();
    form.append('file', file);
    const data = await api('/upload/portfolio', { method: 'POST', form });
    return data.url;
  }

  let pressStartedOnBackdrop = false;
  const onPointerDown = (event) => {
    pressStartedOnBackdrop = event.target.matches('[data-modal]');
  };

  const onClick = async (event) => {
    const addLink = event.target.closest('[data-add-link]');
    if (addLink) {
      addGalleryLink();
      return;
    }
    if (event.target.closest('[data-logout]')) {
      const ok = await confirmDialog({
        title: 'Log out?',
        message: 'You will need to sign in again to manage portfolio content.',
        confirmLabel: 'Log out',
        cancelLabel: 'Stay signed in',
      });
      if (!ok) return;
      try { await api('/auth/logout', { method: 'POST' }); } catch {}
      clearSession();
      navigate('/admin/login', true);
      return;
    }
    if (event.target.closest('[data-add]')) {
      state.form = emptyForm();
      state.form.sort_order = state.items.length + 1;
      state.mode = 'create';
      state.saving = false;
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
      const item = state.items.find((entry) => String(entry.id) === String(editId));
      if (!item) return;
      state.form = {
        ...emptyForm(),
        ...item,
        image: mediaPath(item.image),
        tagsText: Array.isArray(item.tags) ? item.tags.join(', ') : '',
        gallery: normalizeGallery(item.gallery.length ? item.gallery : item.image ? [item.image] : []),
        status: statusOf(item),
        is_featured: !!item.is_featured,
      };
      state.mode = 'edit';
      state.saving = false;
      state.formError = '';
      state.modal = true;
      paint();
      return;
    }
    const dupId = event.target.closest('[data-dup]')?.dataset.dup;
    if (dupId) {
      const item = state.items.find((entry) => String(entry.id) === String(dupId));
      if (!item) return;
      state.form = {
        ...emptyForm(),
        ...item,
        id: null,
        title: `${item.title} (Copy)`,
        slug: '',
        tagsText: Array.isArray(item.tags) ? item.tags.join(', ') : '',
        gallery: normalizeGallery(item.gallery.length ? item.gallery : item.image ? [item.image] : []),
        status: 'draft',
        is_featured: false,
        sort_order: item.sort_order,
      };
      state.mode = 'duplicate';
      state.saving = false;
      state.formError = '';
      state.modal = true;
      paint();
      return;
    }
    const delId = event.target.closest('[data-del]')?.dataset.del;
    if (delId) {
      const item = state.items.find((entry) => String(entry.id) === String(delId));
      if (!item) return;
      const ok = await confirmDialog({
        title: 'Delete project?',
        message: `“${item.title}” will be permanently removed from the portfolio. This cannot be undone.`,
        confirmLabel: 'Delete project',
        cancelLabel: 'Keep project',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/portfolio?id=${item.id}`, { method: 'DELETE' });
        await load();
      } catch (err) {
        state.error = err.message || 'Delete failed';
        paint();
      }
      return;
    }
    if (event.target.closest('[data-cancel]') || (event.target.matches('[data-modal]') && pressStartedOnBackdrop)) {
      const ok = await confirmExit(root.querySelector('[data-save]'), state.baseline, 'project');
      if (!ok) return;
      state.modal = false;
      paint();
      return;
    }
    const moveBtn = event.target.closest('[data-move]');
    if (moveBtn) {
      const formEl = root.querySelector('[data-save]');
      if (formEl) state.form = readForm(formEl, state.form);
      const index = Number(moveBtn.dataset.move);
      const dir = Number(moveBtn.dataset.dir);
      const next = index + dir;
      if (next < 0 || next >= state.form.gallery.length) return;
      const copy = [...state.form.gallery];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      state.form.gallery = copy;
      paint();
      return;
    }
    const removeBtn = event.target.closest('[data-remove]');
    if (removeBtn) {
      const formEl = root.querySelector('[data-save]');
      if (formEl) state.form = readForm(formEl, state.form);
      state.form.gallery.splice(Number(removeBtn.dataset.remove), 1);
      paint();
    }
  };

  const onInput = (event) => {
    if (!event.target.matches('[data-search]')) return;
    state.search = event.target.value;
    const body = root.querySelector('.kg-admin-table tbody');
    if (!body) return;
    body.innerHTML = rowsHtml();
    enhanceSelects(body);
  };

  function addGalleryLink() {
    const formEl = root.querySelector('[data-save]');
    const input = root.querySelector('[data-link-input]');
    const url = String(input?.value || '').trim();
    if (!formEl || !url) return;
    state.form = readForm(formEl, state.form);
    const kind = mediaKind(url);
    if (state.form.category === PODCAST_TAB && !['youtube', 'instagram'].includes(kind)) {
      state.formError = 'Paste a YouTube Shorts or Instagram reel link.';
    } else if (kind === 'image') {
      state.formError = 'Paste a YouTube, Shorts, Instagram reel or .mp4 link.';
    } else if (!state.form.gallery.includes(url)) {
      state.form.gallery = [...state.form.gallery, url];
      state.formError = '';
    }
    paint();
  }

  const onKeydown = (event) => {
    if (event.key === 'Enter' && event.target.matches('[data-link-input]')) {
      event.preventDefault();
      addGalleryLink();
    }
  };

  const onChange = async (event) => {
    if (event.target.matches('[data-category]')) {
      state.category = event.target.value;
      paint();
      return;
    }
    if (event.target.matches('select[name="category"]')) {
      state.form = readForm(event.target.closest('[data-save]'), state.form);
      paint();
      return;
    }
    const filter = event.target.closest('[data-filter]');
    if (filter) {
      state.filter = filter.value;
      paint();
      return;
    }
    const statusSel = event.target.closest('[data-status]');
    if (statusSel) {
      const item = state.items.find((entry) => String(entry.id) === String(statusSel.dataset.status));
      if (!item) return;
      const previous = statusOf(item);
      try {
        await api(`/portfolio?id=${item.id}`, { method: 'PUT', body: { status: statusSel.value } });
        item.status = statusSel.value;
        item.is_published = statusSel.value === 'published';
      } catch (err) {
        state.error = err.message || 'Could not update status';
        item.status = previous;
      }
      paint();
      return;
    }
    const cover = event.target.closest('[data-cover]');
    if (cover && cover.files?.[0]) {
      const formEl = root.querySelector('[data-save]');
      if (formEl) state.form = readForm(formEl, state.form);
      state.uploading = true;
      state.formError = '';
      paint();
      try {
        state.form.image = await uploadFile(cover.files[0]);
        if (!state.form.gallery.includes(state.form.image)) state.form.gallery.unshift(state.form.image);
      } catch (err) {
        state.formError = err.message || 'Upload failed';
      } finally {
        state.uploading = false;
        paint();
      }
      return;
    }
    const gallery = event.target.closest('[data-gallery]');
    if (gallery && gallery.files?.length) await uploadGalleryFiles([...gallery.files]);
  };

  async function uploadGalleryFiles(files) {
    files = files.filter((f) => /^(image|video)\//.test(f.type));
    if (!files.length || state.uploading) return;
    const formEl = root.querySelector('[data-save]');
    if (formEl) state.form = readForm(formEl, state.form);
    state.uploading = true;
    state.formError = '';
    paint();
    try {
      for (const file of files) {
        const url = await uploadFile(file);
        if (!state.form.gallery.includes(url)) state.form.gallery.push(url);
        if (!state.form.image && mediaKind(url) === 'image') state.form.image = url;
      }
    } catch (err) {
      state.formError = err.message || 'Upload failed';
    } finally {
      state.uploading = false;
      paint();
    }
  }

  const onDragOver = (event) => {
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.add('is-over');
  };
  const onDragLeave = (event) => {
    const zone = event.target.closest('[data-dropzone]');
    if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('is-over');
  };
  const onDrop = (event) => {
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('is-over');
    uploadGalleryFiles([...(event.dataTransfer?.files || [])]);
  };

  const onSubmit = async (event) => {
    const formEl = event.target.closest('[data-save]');
    if (!formEl) return;
    event.preventDefault();
    state.form = readForm(formEl, state.form);
    if (event.submitter?.hasAttribute('data-draft')) state.form.status = 'draft';
    const isPreview = !!event.submitter?.hasAttribute('data-preview');
    // open the window now (inside the click) so the browser doesn't block it as a popup
    const previewWin = isPreview ? window.open('', '_blank') : null;
    if (isPreview && !state.form.id && state.form.status === 'published') state.form.status = 'draft';
    state.saving = true;
    state.formError = '';
    paint();
    try {
      const gallery = state.form.gallery.length ? state.form.gallery : state.form.image ? [state.form.image] : [];
      const payload = {
        title: state.form.title,
        slug: state.form.slug || undefined,
        category: state.form.category,
        tags: state.form.tagsText,
        summary: state.form.summary,
        content: state.form.content,
        image: state.form.image || gallery.find((url) => mediaKind(url) === 'image') || '',
        video_url: state.form.category === PODCAST_TAB ? state.form.video_url : '',
        gallery,
        seo_title: state.form.seo_title,
        seo_description: state.form.seo_description,
        seo_keywords: state.form.seo_keywords,
        sort_order: state.form.sort_order,
        status: state.form.status,
        is_featured: state.form.is_featured,
      };
      const res = state.form.id
        ? await api(`/portfolio?id=${state.form.id}`, { method: 'PUT', body: payload })
        : await api('/portfolio', { method: 'POST', body: payload });
      if (isPreview && res.item) {
        // keep the form open and show the saved project in a separate window
        state.form = { ...state.form, id: res.item.id, slug: res.item.slug, status: res.item.status || state.form.status };
        state.mode = 'edit';
        state.saving = false;
        const url = absUrl(`portfolio/${res.item.slug}?preview=1`);
        if (previewWin) previewWin.location.href = url;
        else window.open(url, '_blank');
        await load();
        return;
      }
      state.modal = false;
      state.saving = false;
      await load();
    } catch (err) {
      previewWin?.close();
      state.formError = err.message || 'Save failed';
      state.saving = false;
      paint();
    }
  };

  root.addEventListener('keydown', onKeydown);
  root.addEventListener('mousedown', onPointerDown);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('dragover', onDragOver);
  root.addEventListener('dragleave', onDragLeave);
  root.addEventListener('drop', onDrop);
  await load();

  // /admin?edit=ID opens that project's form (used by the "Edit" button on preview pages)
  const editParam = new URLSearchParams(location.search).get('edit');
  if (editParam) {
    history.replaceState({}, '', absUrl('admin'));
    root.querySelector(`[data-edit="${String(editParam).replace(/[^\w-]/g, '')}"]`)?.click();
  }

  return () => {
    root.removeEventListener('keydown', onKeydown);
    root.removeEventListener('mousedown', onPointerDown);
    root.removeEventListener('click', onClick);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange);
    root.removeEventListener('submit', onSubmit);
  };
}
