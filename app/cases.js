import { api } from './api.js?v=36';
import { ensureRichStyles, isHtml, sanitizeHtml } from './rich.js?v=37';
import { absUrl, esc, setMeta } from './util.js?v=36';
import { studyLogoHtml } from './study-marks.js?v=2';
import { bindHeader, footerHtml, headerHtml } from './public.js?v=41';

function groupStudies(sections, items) {
  const used = new Set();
  const groups = (sections || []).map((section) => {
    const entries = items.filter((item) => item.category === section.category);
    entries.forEach((item) => used.add(item.slug));
    return { ...section, items: entries };
  });

  const extras = new Map();
  items.forEach((item) => {
    if (used.has(item.slug)) return;
    if (!extras.has(item.category)) extras.set(item.category, []);
    extras.get(item.category).push(item);
  });
  extras.forEach((entries, category) => {
    groups.push({ category, title: category, intro: '', items: entries });
  });
  return groups;
}

function cardStats(item) {
  if (item.result) return [];
  return (item.stats || []).filter((stat) => stat.value || stat.label).slice(0, 3);
}

function cardHtml(item) {
  const stats = cardStats(item);
  return `
    <a class="kg-study-card" href="${esc(absUrl(`case-studies/${item.slug}`))}">
      <div class="kg-study-card__title">
        ${studyLogoHtml(item.image, item.title, 'kg-study-card__logo')}
        <h3>${esc(item.title)}</h3>
      </div>
      ${stats.length ? `
        <div class="kg-study-card__stats">
          ${stats.map((stat) => `<div><strong>${esc(stat.value)}</strong><span>${esc(stat.label)}</span></div>`).join('')}
        </div>
      ` : ''}
      ${item.summary ? `<p>${esc(item.summary)}</p>` : ''}
      ${item.result ? `<strong class="kg-study-card__result">${esc(item.result)}</strong>` : ''}
      <span class="kg-study-card__link">Read case study →</span>
    </a>
  `;
}

function factHtml(fact) {
  const value = String(fact.value || '');
  const body = /^https?:\/\//i.test(value)
    ? `<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">${esc(value.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>`
    : esc(value);
  return `<li><span>${esc(fact.label)}</span><strong>${body}</strong></li>`;
}

export async function renderCases(root) {
  let sections = [];
  let items = [];
  try {
    const data = await api('/case-studies?public=1');
    sections = data.sections || [];
    items = data.items || [];
  } catch {
    sections = [];
    items = [];
  }

  setMeta(
    'Case studies | Kreativefolio',
    'SEO, GEO, Meta Ads and Google Ads case studies from Kreativefolio.',
  );
  const groups = groupStudies(sections, items);

  root.innerHTML = `
    <div class="kg-site kg-studies-page">
      ${headerHtml('solid', { backHref: '', backLabel: 'Portfolio', caseLink: false })}
      <section class="kg-text-banner kg-study-hero">
        <div class="kg-text-banner__glow" aria-hidden="true"></div>
        <div class="kg-text-banner__inner">
          <p class="kg-text-banner__eyebrow">Kreativefolio</p>
          <h1>Case studies</h1>
          <span class="kg-text-banner__rule" aria-hidden="true"></span>
          <p class="kg-text-banner__lead">SEO, GEO and paid campaigns for businesses in the UAE and the UK.</p>
        </div>
      </section>
      ${groups.length ? groups.map((group, index) => `
        <section class="kg-studies${index % 2 ? ' is-alt' : ''}">
          <header class="kg-studies__head">
            <p class="kg-studies__kicker">${esc(group.category)}</p>
            <h2>${esc(group.title || group.category)}</h2>
            ${group.intro ? `<p>${esc(group.intro)}</p>` : ''}
          </header>
          ${group.items.length ? `<div class="kg-studies__grid" data-count="${group.items.length}">
            ${group.items.map(cardHtml).join('')}
          </div>` : '<p class="kg-studies__soon">Case studies for this section are coming soon.</p>'}
        </section>
      `).join('') : '<p class="kg-studies__empty">Case studies are coming soon.</p>'}
      ${footerHtml()}
    </div>
  `;
  return bindHeader(root);
}

/** Mounts admin-authored HTML in an isolated shadow root so site CSS cannot alter it. */
function mountCustomHtml(host, html) {
  const shadow = host.attachShadow({ mode: 'open' });
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const scripts = [...tpl.content.querySelectorAll('script')].map((old) => {
    const next = document.createElement('script');
    [...old.attributes].forEach((attr) => next.setAttribute(attr.name, attr.value));
    next.textContent = old.textContent;
    old.replaceWith(document.createComment('script'));
    return next;
  });
  // @font-face and web-font links only work from the main document, so hoist them there.
  tpl.content.querySelectorAll('link[rel~="stylesheet"], link[rel~="preconnect"]').forEach((link) => {
    if (!document.head.querySelector(`link[href="${link.getAttribute('href')}"][rel="${link.getAttribute('rel')}"]`)) {
      document.head.appendChild(link.cloneNode());
    }
  });
  const base = document.createElement('style');
  base.textContent = ':host{display:block}';
  shadow.append(base, tpl.content);
  scripts.forEach((script) => shadow.appendChild(script));
}

export async function renderCase(root, slug, { preview = false } = {}) {
  let item = null;
  let related = [];
  try {
    const data = await api(`/case-studies/item?slug=${encodeURIComponent(slug)}${preview ? '' : '&public=1'}`);
    item = data.item;
    if (!item) throw new Error('missing');
    const list = await api('/case-studies?public=1').catch(() => ({ items: [] }));
    related = (list.items || [])
      .filter((entry) => entry.slug !== item.slug && entry.category === item.category)
      .slice(0, 3);
  } catch {
    root.innerHTML = `
      <div class="kg-site">
        ${headerHtml('solid', { backHref: 'case-studies', backLabel: 'Case studies', caseLink: false })}
        <section class="kg-404">
          <div>
            <h1>Case study not found</h1>
            <p>This case study is unavailable or unpublished.</p>
            <p><a href="${absUrl('case-studies')}">Back to case studies</a></p>
          </div>
        </section>
        ${footerHtml()}
      </div>
    `;
    return bindHeader(root);
  }

  const raw = item.content || '';
  const rich = isHtml(raw) ? sanitizeHtml(raw) : '';
  ensureRichStyles();
  const stats = (item.stats || []).filter((stat) => stat.value || stat.label);
  const facts = (item.facts || []).filter((fact) => fact.label || fact.value);
  setMeta(item.seo_title || `${item.title} Case Study | Kreativefolio`, item.seo_description || item.summary || '');

  const live = item.status === 'published' || item.is_published;
  const previewBar = preview ? `
    <div class="kg-preview-bar">
      <span class="kg-preview-bar__badge${live ? ' is-live' : ''}">${live ? 'Published' : item.status === 'unpublished' ? 'Unpublished' : 'Draft'} preview</span>
      <span class="kg-preview-bar__text">${live ? 'This case study is live on the website.' : 'Only you can see this page. Visitors cannot.'}</span>
      <span class="kg-preview-bar__error" data-pv-error hidden></span>
      <a class="kg-preview-bar__btn is-ghost" href="${esc(absUrl(`admin/case-studies?edit=${item.id}`))}">Edit</a>
      ${live ? '' : '<button type="button" class="kg-preview-bar__btn" data-pv-publish>Publish</button>'}
    </div>
  ` : '';

  const custom = !!item.use_custom_html && String(item.custom_html || '').trim() !== '';

  root.innerHTML = `
    <div class="kg-site kg-studies-page">
      ${headerHtml('solid', { backHref: 'case-studies', backLabel: 'Case studies', caseLink: false })}
      ${previewBar}
      <main>
        ${custom ? '<div class="kg-study-custom" data-custom-host></div>' : `
        <section class="kg-text-banner kg-study-hero">
          <div class="kg-text-banner__glow" aria-hidden="true"></div>
          <div class="kg-text-banner__inner">
            <nav class="kg-study-crumb" aria-label="Breadcrumb">
              <ol>
                <li><a href="${absUrl('')}">Portfolio</a></li>
                <li><a href="${absUrl('case-studies')}">Case studies</a></li>
                <li aria-current="page">${esc(item.category)}</li>
              </ol>
            </nav>
            ${item.image ? `<span class="kg-study-hero__logo">${studyLogoHtml(item.image, item.title, 'kg-study-hero__logo-img')}</span>` : ''}
            <p class="kg-text-banner__eyebrow">${esc(item.category)}</p>
            <h1>${esc(item.headline || item.title)}</h1>
            <span class="kg-text-banner__rule" aria-hidden="true"></span>
            ${item.summary ? `<p class="kg-text-banner__lead">${esc(item.summary)}</p>` : ''}
          </div>
        </section>
        ${facts.length ? `<section class="kg-study-facts"><ul>${facts.map(factHtml).join('')}</ul></section>` : ''}
        ${stats.length ? `
          <section class="kg-study-stats">
            <div class="kg-study-stats__grid" data-count="${Math.min(stats.length, 4)}">
              ${stats.map((stat) => `<div class="kg-study-stat"><strong>${esc(stat.value)}</strong><span>${esc(stat.label)}</span></div>`).join('')}
            </div>
          </section>
        ` : ''}
        ${rich ? `<section class="kg-study-body"><div class="kg-study-body__inner"><div class="kg-rich">${rich}</div></div></section>` : ''}
        `}
        ${!custom && related.length ? `
          <section class="kg-study-related">
            <div class="kg-study-related__head">
              <p class="kg-studies__kicker">More case studies</p>
              <h2>${esc(item.category)}</h2>
            </div>
            <div class="kg-study-related__grid">
              ${related.map((entry) => `
                <a href="${esc(absUrl(`case-studies/${entry.slug}`))}">
                  ${studyLogoHtml(entry.image, entry.title, 'kg-study-related__logo')}
                  <span>
                    <em>${esc(entry.category)}</em>
                    <h3>${esc(entry.title)}</h3>
                  </span>
                </a>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </main>
      ${footerHtml()}
    </div>
  `;

  if (custom) mountCustomHtml(root.querySelector('[data-custom-host]'), item.custom_html);
  const stopHeader = bindHeader(root);
  const onClick = async (event) => {
    const publish = event.target.closest('[data-pv-publish]');
    if (!publish) return;
    publish.disabled = true;
    publish.textContent = 'Publishing…';
    try {
      await api(`/case-studies?id=${item.id}`, { method: 'PUT', body: { status: 'published' } });
      location.replace(absUrl(`case-studies/${item.slug}`));
    } catch (err) {
      publish.disabled = false;
      publish.textContent = 'Publish';
      const box = root.querySelector('[data-pv-error]');
      if (box) {
        box.hidden = false;
        box.textContent = err.message || 'Could not publish';
      }
    }
  };
  root.addEventListener('click', onClick);
  return () => {
    stopHeader();
    root.removeEventListener('click', onClick);
  };
}
