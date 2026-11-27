import { api, clearSession } from './api.js?v=36';
import { confirmDialog, confirmExit, formSignature, shellHtml } from './admin.js?v=40';
import { initRichEditors } from './rich.js?v=37';
import { enhanceSelects } from './select.js?v=36';
import { absUrl, esc } from './util.js?v=36';

const STATUSES = [['published', 'Published'], ['draft', 'Draft'], ['unpublished', 'Unpublished']];
const statusOf = (item) => item.status || (item.is_published ? 'published' : 'unpublished');
const statusOptions = (current) => STATUSES.map(([value, label]) => `<option value="${value}"${current === value ? ' selected' : ''}>${label}</option>`).join('');

function emptyForm(category = 'SEO & GEO') {
  return {
    id: null,
    title: '',
    slug: '',
    headline: '',
    category,
    summary: '',
    result: '',
    stats: [],
    facts: [],
    content: '',
    custom_html: '',
    use_custom_html: false,
    image: '',
    seo_title: '',
    seo_description: '',
    seo_keywords: '',
    sort_order: 0,
    status: 'published',
  };
}

function pairRow(leftName, rightName, leftValue, rightValue, leftHint, rightHint) {
  return `
    <div class="kg-admin-pair">
      <input name="${leftName}" placeholder="${leftHint}" value="${esc(leftValue)}">
      <input name="${rightName}" placeholder="${rightHint}" value="${esc(rightValue)}">
      <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-remove-pair>Remove</button>
    </div>
  `;
}

function readPairs(form, leftName, rightName) {
  const left = [...form.querySelectorAll(`[name="${leftName}"]`)];
  const right = [...form.querySelectorAll(`[name="${rightName}"]`)];
  return left.map((input, index) => ({
    [leftName]: input.value.trim(),
    [rightName]: (right[index]?.value || '').trim(),
  })).filter((row) => row[leftName] || row[rightName]);
}

function readForm(formEl, current) {
  const data = new FormData(formEl);
  return {
    ...current,
    title: String(data.get('title') || ''),
    slug: String(data.get('slug') || ''),
    headline: String(data.get('headline') || ''),
    category: String(data.get('category_pick') === '__new__' ? data.get('category_new') || '' : data.get('category_pick') || ''),
    summary: String(data.get('summary') || ''),
    result: String(data.get('result') || ''),
    content: String(data.get('content') || ''),
    use_custom_html: data.get('layout') === 'custom',
    custom_html: String(data.get('custom_html') || ''),
    image: String(data.get('image') || ''),
    seo_title: String(data.get('seo_title') || ''),
    seo_description: String(data.get('seo_description') || ''),
    seo_keywords: String(data.get('seo_keywords') || ''),
    sort_order: Number(data.get('sort_order') || 0),
    status: String(data.get('status') || 'published'),
    stats: readPairs(formEl, 'stat_value', 'stat_label').map((row) => ({ value: row.stat_value, label: row.stat_label })),
    facts: readPairs(formEl, 'fact_label', 'fact_value').map((row) => ({ label: row.fact_label, value: row.fact_value })),
  };
}

function modalHtml(form, sections, mode, saving, uploading, formError) {
  const heading = mode === 'edit' ? 'Edit case study' : 'Add case study';
  const categories = [...new Set([...(sections || []).map((section) => section.category), form.category].filter(Boolean))];
  const custom = !!form.use_custom_html;
  return `
    <form class="kg-ed" data-save data-layout="${custom ? 'custom' : 'standard'}">
      <div class="kg-ed__bar">
        <button type="button" class="kg-ed__back" data-cancel>← Case studies</button>
        <div class="kg-ed__heading">
          <h2>${heading}</h2>
          <p>${esc(form.title || 'Untitled case study')}</p>
        </div>
        <div class="kg-ed__actions">
          <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-cancel>Cancel</button>
          <button type="submit" class="kg-admin-btn" ${saving ? 'disabled' : ''}>${saving ? 'Saving…' : 'Save case study'}</button>
        </div>
      </div>
      ${formError ? `<p class="kg-ed__error">${esc(formError)}</p>` : ''}
      <div class="kg-ed__layout">
        <div class="kg-ed__main">
          <section class="kg-ed-card">
            <header>
              <h3>Page layout</h3>
              <p>Choose how this case study page is built.</p>
            </header>
            <div class="kg-ed-switch">
              <label>
                <input type="radio" name="layout" value="standard" data-layout-radio ${custom ? '' : 'checked'}>
                <strong>Standard layout</strong>
                <span>Banner, facts, stats and a story, built from the fields below.</span>
              </label>
              <label>
                <input type="radio" name="layout" value="custom" data-layout-radio ${custom ? 'checked' : ''}>
                <strong>Custom HTML</strong>
                <span>Paste your own HTML, CSS and scripts, like a WordPress HTML block.</span>
              </label>
            </div>
          </section>

          <section class="kg-ed-card" data-only="custom">
            <header>
              <h3>Custom HTML</h3>
              <p>Replaces everything between the site header and footer. Include your own &lt;style&gt; and font links. The code is isolated, so site styles will not change how it looks.</p>
            </header>
            <textarea class="kg-ed-code" name="custom_html" spellcheck="false" placeholder="&lt;style&gt;…&lt;/style&gt;&#10;&lt;article&gt;…&lt;/article&gt;">${esc(form.custom_html)}</textarea>
          </section>

          <section class="kg-ed-card">
            <header><h3>Basics</h3></header>
            <div class="kg-admin-grid">
              <label>Title *
                <input name="title" required value="${esc(form.title)}">
              </label>
              <label>URL slug
                <input name="slug" placeholder="auto from title" value="${esc(form.slug)}">
              </label>
            </div>
            <label data-only="standard">Page headline
              <input name="headline" placeholder="Shown as the big title on the case study page" value="${esc(form.headline)}">
            </label>
          </section>

          <section class="kg-ed-card">
            <header>
              <h3>Card on the case studies page</h3>
              <p>What visitors see in the list before opening this case study.</p>
            </header>
            <label>Summary
              <textarea name="summary" rows="3">${esc(form.summary)}</textarea>
            </label>
            <label>Card result
              <input name="result" placeholder="+40.7% organic traffic" value="${esc(form.result)}">
              <small>Optional. If empty, the card shows up to three of the stats below.</small>
            </label>
          </section>

          <section class="kg-ed-card">
            <header>
              <h3>Stats</h3>
              <p>Key numbers, for example 331,067 / Impressions.</p>
            </header>
            <div class="kg-admin-block" data-stats>
              ${(form.stats || []).map((stat) => pairRow('stat_value', 'stat_label', stat.value, stat.label, '331,067', 'Impressions')).join('')}
              <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-add-stat>+ Add stat</button>
            </div>
          </section>

          <section class="kg-ed-card" data-only="standard">
            <header>
              <h3>Facts</h3>
              <p>Short details under the headline, such as industry, service or website. A website can be a full https:// link.</p>
            </header>
            <div class="kg-admin-block" data-facts>
              ${(form.facts || []).map((fact) => pairRow('fact_label', 'fact_value', fact.label, fact.value, 'Industry', 'Industrial pumps')).join('')}
              <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-add-fact>+ Add fact</button>
            </div>
          </section>

          <section class="kg-ed-card" data-only="standard">
            <header><h3>Story</h3></header>
            <textarea name="content" data-rich rows="10">${esc(form.content)}</textarea>
          </section>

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
            <label>Status
              <select name="status">${statusOptions(form.status)}</select>
            </label>
            <label>Section *
              <select name="category_pick" data-cat-pick>
                ${categories.map((cat) => `<option value="${esc(cat)}"${cat === form.category ? ' selected' : ''}>${esc(cat)}</option>`).join('')}
                <option value="__new__">+ New section…</option>
              </select>
              <input name="category_new" data-cat-new placeholder="New section name" hidden>
              <small>Choose where this case study appears. Pick “New section” to create a group.</small>
            </label>
            <label>Sort order
              <input name="sort_order" type="number" value="${esc(form.sort_order)}">
            </label>
          </section>
          <section class="kg-ed-card">
            <header>
              <h3>Logo</h3>
              <p>Shown beside the title. A transparent PNG works best.</p>
            </header>
            ${form.image ? `<img class="kg-admin-preview kg-admin-logo-preview" alt="" src="${esc(form.image)}">` : ''}
            <input type="file" accept="image/*" data-file hidden>
            <button type="button" class="kg-admin-btn kg-admin-btn--ghost" data-upload ${uploading ? 'disabled' : ''}>${uploading ? 'Uploading…' : form.image ? 'Replace logo' : 'Upload logo'}</button>
            <label>Or logo URL
              <input name="image" value="${esc(form.image)}" placeholder="/uploads/portfolio/logo.png">
            </label>
          </section>
        </aside>
      </div>
    </form>
  `;
}

export async function renderAdminCases(root, navigate) {
  try {
    await api('/auth/me');
  } catch {
    navigate('/admin/login', true);
    return () => {};
  }

  const state = {
    items: [],
    sections: [],
    loading: false,
    error: '',
    modal: false,
    mode: 'create',
    baseline: null,
    saving: false,
    uploading: false,
    formError: '',
    form: emptyForm(),
    search: '',
  };

  async function load() {
    state.loading = true;
    state.error = '';
    paint();
    try {
      const data = await api('/case-studies');
      state.items = data.items || [];
      state.sections = data.sections || [];
    } catch (err) {
      state.error = err.message || 'Failed to load case studies';
    } finally {
      state.loading = false;
      paint();
      const edit = new URLSearchParams(location.search).get('edit');
      if (edit) {
        const item = state.items.find((entry) => String(entry.id) === edit);
        if (item) openForm(item, 'edit');
        history.replaceState({}, '', absUrl('admin/case-studies'));
      }
    }
  }

  function openForm(item, mode) {
    state.form = item
      ? { ...emptyForm(), ...item, stats: item.stats || [], facts: item.facts || [], status: statusOf(item) }
      : emptyForm(state.sections[0]?.category || 'SEO & GEO');
    if (!item) state.form.sort_order = state.items.length + 1;
    state.mode = mode;
    state.saving = false;
    state.formError = '';
    state.modal = true;
    paint();
  }

  function visibleItems() {
    const q = state.search.trim().toLowerCase();
    if (!q) return state.items;
    return state.items.filter((item) => [item.title, item.summary, item.category, item.slug, item.result]
      .some((value) => String(value || '').toLowerCase().includes(q)));
  }

  function rowsHtml() {
    const list = visibleItems();
    if (!list.length) return `<tr><td colspan="5" class="kg-muted">${state.loading ? 'Loading…' : 'No case studies yet.'}</td></tr>`;
    return list.map((item) => `
      <tr>
        <td><strong>${esc(item.title)}</strong><div class="kg-muted">${esc(item.result || item.summary || '—')}</div></td>
        <td>${esc(item.category)}</td>
        <td>${esc(item.sort_order)}</td>
        <td><select class="kg-status-select is-${statusOf(item)}" data-status="${item.id}" aria-label="Status">${statusOptions(statusOf(item))}</select></td>
        <td>
          <div class="kg-admin-row-actions">
            <a href="${esc(absUrl(`case-studies/${item.slug}`) + (statusOf(item) === 'published' ? '' : '?preview=1'))}" target="_blank" rel="noopener">${statusOf(item) === 'published' ? 'View' : 'Preview'}</a>
            <button type="button" data-edit="${item.id}">Edit</button>
            <button type="button" data-dup="${item.id}">Duplicate</button>
            <button type="button" class="danger" data-del="${item.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  function sectionsHtml() {
    return `
      <section class="kg-admin-sections">
        <div>
          <h2>Sections</h2>
          <p class="kg-admin-note">Each section is a group on the case studies page. The section name must match the case study’s section field. The heading and introduction are what visitors see.</p>
        </div>
        ${state.sections.map((section) => `
          <form class="kg-admin-section-card" data-section="${section.id}">
            <div class="kg-admin-grid">
              <label>Section name
                <input name="category" required value="${esc(section.category)}">
              </label>
              <label>Heading
                <input name="title" required value="${esc(section.title)}">
              </label>
              <label>Order
                <input name="sort_order" type="number" value="${esc(section.sort_order)}">
              </label>
            </div>
            <label>Introduction
              <textarea name="intro" rows="2">${esc(section.intro || '')}</textarea>
            </label>
            <div class="kg-admin-row-actions">
              <button type="submit" class="kg-admin-btn">Save section</button>
              <button type="button" class="kg-admin-btn kg-admin-btn--ghost danger" data-del-section="${section.id}">Delete</button>
            </div>
          </form>
        `).join('')}
        <form class="kg-admin-section-add" data-new-section>
          <h3>Add a section</h3>
          <div class="kg-admin-grid">
            <label>Section name *
              <input name="category" required placeholder="Google Ads">
            </label>
            <label>Heading *
              <input name="title" required placeholder="Google Ads Case Studies">
            </label>
          </div>
          <label>Introduction
            <textarea name="intro" rows="2" placeholder="One or two sentences shown above the cards."></textarea>
          </label>
          <button type="submit" class="kg-admin-btn">Add section</button>
        </form>
      </section>
    `;
  }

  function paint() {
    const keepY = state.modal && root.querySelector('.kg-ed') ? window.scrollY : 0;
    const list = `
      <div class="kg-admin-portfolio">
        <div class="kg-admin-toolbar">
          <button type="button" class="kg-admin-btn" data-add>Add case study</button>
          <a class="kg-admin-btn kg-admin-btn--ghost" href="${absUrl('case-studies')}" target="_blank" rel="noopener">View page</a>
          <input type="search" class="kg-admin-search" data-search placeholder="Search case studies…" value="${esc(state.search)}" aria-label="Search case studies">
        </div>
        ${state.error ? `<p class="kg-admin-login__error">${esc(state.error)}</p>` : ''}
        <div class="kg-admin-table-wrap">
          <table class="kg-admin-table">
            <thead>
              <tr><th>Title</th><th>Section</th><th>Order</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>${rowsHtml()}</tbody>
          </table>
        </div>
        ${sectionsHtml()}
      </div>
    `;
    root.innerHTML = shellHtml(
      state.modal ? (state.mode === 'edit' ? 'Edit case study' : 'Add case study') : 'Case studies',
      state.modal ? modalHtml(state.form, state.sections, state.mode, state.saving, state.uploading, state.formError) : list,
      'cases',
    );
    initRichEditors(root);
    enhanceSelects(root);
    window.scrollTo(0, keepY);
    const editor = root.querySelector('[data-save]');
    if (!state.modal || !editor) state.baseline = null;
    else if (!state.baseline) state.baseline = formSignature(editor);
  }

  function blankPair(kind) {
    const box = root.querySelector(kind === 'stat' ? '[data-stats]' : '[data-facts]');
    const button = box?.querySelector(kind === 'stat' ? '[data-add-stat]' : '[data-add-fact]');
    if (!box || !button) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = kind === 'stat'
      ? pairRow('stat_value', 'stat_label', '', '', '331,067', 'Impressions')
      : pairRow('fact_label', 'fact_value', '', '', 'Industry', 'Industrial pumps');
    button.before(wrap.firstElementChild);
  }

  const onClick = async (event) => {
    if (event.target.closest('[data-logout]')) {
      const ok = await confirmDialog({
        title: 'Log out?',
        message: 'You will need to sign in again to manage case studies.',
        confirmLabel: 'Log out',
        cancelLabel: 'Stay signed in',
      });
      if (!ok) return;
      try { await api('/auth/logout', { method: 'POST' }); } catch { /* session already gone */ }
      clearSession();
      navigate('/admin/login', true);
      return;
    }
    if (event.target.closest('[data-add-stat]')) {
      blankPair('stat');
      return;
    }
    if (event.target.closest('[data-add-fact]')) {
      blankPair('fact');
      return;
    }
    if (event.target.closest('[data-remove-pair]')) {
      event.target.closest('.kg-admin-pair')?.remove();
      return;
    }
    if (event.target.closest('[data-upload]')) {
      root.querySelector('[data-file]')?.click();
      return;
    }
    if (event.target.closest('[data-add]')) {
      openForm(null, 'create');
      return;
    }
    const editId = event.target.closest('[data-edit]')?.dataset.edit;
    if (editId) {
      const item = state.items.find((entry) => String(entry.id) === editId);
      if (item) openForm(item, 'edit');
      return;
    }
    const dupId = event.target.closest('[data-dup]')?.dataset.dup;
    if (dupId) {
      const item = state.items.find((entry) => String(entry.id) === dupId);
      if (!item) return;
      openForm({ ...item, id: null, title: `${item.title} (Copy)`, slug: '', status: 'draft' }, 'create');
      return;
    }
    const delId = event.target.closest('[data-del]')?.dataset.del;
    if (delId) {
      const item = state.items.find((entry) => String(entry.id) === delId);
      if (!item) return;
      const ok = await confirmDialog({
        title: 'Delete case study?',
        message: `“${item.title}” will be removed from the website. This cannot be undone.`,
        confirmLabel: 'Delete case study',
        cancelLabel: 'Keep it',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/case-studies?id=${item.id}`, { method: 'DELETE' });
        await load();
      } catch (err) {
        state.error = err.message || 'Delete failed';
        paint();
      }
      return;
    }
    const delSection = event.target.closest('[data-del-section]')?.dataset.delSection;
    if (delSection) {
      const section = state.sections.find((entry) => String(entry.id) === delSection);
      if (!section) return;
      const ok = await confirmDialog({
        title: 'Delete section?',
        message: `“${section.title}” can be deleted when it has no case studies.`,
        confirmLabel: 'Delete section',
        cancelLabel: 'Keep it',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/case-sections?id=${section.id}`, { method: 'DELETE' });
        await load();
      } catch (err) {
        state.error = err.message || 'Could not delete section';
        paint();
      }
      return;
    }
    if (event.target.closest('[data-cancel]') || event.target.matches('[data-modal]')) {
      if (!(await confirmExit(root.querySelector('[data-save]'), state.baseline, 'case study'))) return;
      state.modal = false;
      paint();
    }
  };

  const onSubmit = async (event) => {
    const sectionForm = event.target.closest('[data-section]');
    const newSection = event.target.closest('[data-new-section]');
    const studyForm = event.target.closest('[data-save]');
    if (!sectionForm && !newSection && !studyForm) return;
    event.preventDefault();

    if (sectionForm || newSection) {
      const data = new FormData(sectionForm || newSection);
      const body = {
        category: String(data.get('category') || '').trim(),
        title: String(data.get('title') || '').trim(),
        intro: String(data.get('intro') || '').trim(),
        sort_order: Number(data.get('sort_order') || 0),
      };
      try {
        if (sectionForm) {
          await api(`/case-sections?id=${sectionForm.dataset.section}`, { method: 'PUT', body });
        } else {
          await api('/case-sections', { method: 'POST', body });
        }
        await load();
      } catch (err) {
        state.error = err.message || 'Could not save section';
        paint();
      }
      return;
    }

    state.form = readForm(studyForm, state.form);
    if (!state.form.title.trim() || !state.form.category.trim()) {
      state.formError = 'Title and section are required.';
      paint();
      return;
    }
    state.saving = true;
    state.formError = '';
    paint();
    const payload = { ...state.form };
    delete payload.id;
    try {
      if (state.mode === 'edit' && state.form.id) {
        await api(`/case-studies?id=${state.form.id}`, { method: 'PUT', body: payload });
      } else {
        await api('/case-studies', { method: 'POST', body: payload });
      }
      state.modal = false;
      await load();
    } catch (err) {
      state.saving = false;
      state.formError = err.message || 'Could not save case study';
      paint();
    }
  };

  const onChange = async (event) => {
    if (event.target.matches('[data-layout-radio]')) {
      const formEl = event.target.closest('[data-save]');
      if (formEl) formEl.dataset.layout = event.target.value === 'custom' ? 'custom' : 'standard';
      return;
    }
    if (event.target.matches('[data-cat-pick]')) {
      const input = event.target.closest('label')?.querySelector('[data-cat-new]');
      if (input) {
        const isNew = event.target.value === '__new__';
        input.hidden = !isNew;
        input.required = isNew;
        if (isNew) input.focus();
      }
      return;
    }
    const status = event.target.closest('[data-status]');
    if (status) {
      const item = state.items.find((entry) => String(entry.id) === status.dataset.status);
      if (!item) return;
      try {
        await api(`/case-studies?id=${item.id}`, { method: 'PUT', body: { status: status.value } });
        item.status = status.value;
        item.is_published = status.value === 'published';
        status.className = `kg-status-select is-${status.value}`;
      } catch (err) {
        state.error = err.message || 'Could not update status';
        paint();
      }
      return;
    }
    const file = event.target.closest('[data-file]');
    if (!file || !file.files?.[0]) return;
    const formEl = root.querySelector('[data-save]');
    if (formEl) state.form = readForm(formEl, state.form);
    state.uploading = true;
    paint();
    try {
      const body = new FormData();
      body.append('file', file.files[0]);
      const data = await api('/upload/portfolio', { method: 'POST', form: body });
      state.form.image = data.url;
    } catch (err) {
      state.formError = err.message || 'Upload failed';
    } finally {
      state.uploading = false;
      paint();
    }
  };

  const onInput = (event) => {
    if (!event.target.matches('[data-search]')) return;
    state.search = event.target.value;
    const body = root.querySelector('.kg-admin-table tbody');
    if (body) {
      body.innerHTML = rowsHtml();
      enhanceSelects(body);
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('change', onChange);
  root.addEventListener('input', onInput);
  await load();
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
    root.removeEventListener('change', onChange);
    root.removeEventListener('input', onInput);
  };
}
