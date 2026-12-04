import { api } from './api.js?v=36';
import { ensureRichStyles, isHtml, sanitizeHtml } from './rich.js?v=37';
import { CATEGORIES, PODCAST_TAB, mediaKind, embedSrc, embedRatio, normalizeCategory, youtubeId, ICON_ARROW, ICON_EXPAND, ICON_NEXT, ICON_PREV, LOGO_DARK, LOGO_LIGHT, absUrl, esc, mediaPath, setMeta, shuffle, splitParas, unique } from './util.js?v=36';
import { studyLogoHtml } from './study-marks.js?v=2';

const DEFAULT_TITLE = 'Selected works & brand stories';
const DEFAULT_TEXT = 'Branding, print, digital, and visual projects for growing businesses.';
const CASES_TAB = 'Case Studies';
// Hidden from the public site for now. The projects stay in the database.
const HIDDEN_CATEGORIES = new Set(['Web', 'Print', 'Photo', 'Corporate Gifting & Custom Uniform']);

export function headerHtml(variant = 'overlay', options = {}) {
  const solid = variant === 'solid';
  const backHref = options.backHref ?? '';
  const backLabel = options.backLabel ?? 'Portfolio';
  const showCases = options.caseLink !== false;
  const casesLink = `<a class="kg-site-header__cases" href="${absUrl('case-studies')}">Case studies</a>`;
  return `
    <header class="kg-site-header${solid ? ' is-solid' : ''}" data-site-header>
      <div class="kg-site-header__inner">
        ${solid ? `
          <a href="${absUrl(backHref)}" class="kg-site-header__back">
            ${ICON_PREV}
            <span>${esc(backLabel)}</span>
          </a>
        ` : (showCases ? casesLink : '<span class="kg-site-header__start" aria-hidden="true"></span>')}
        <a href="${absUrl('')}" class="kg-logo" aria-label="Kreativefolio">
          <img class="kg-logo__img kg-logo__img--light" src="${LOGO_LIGHT}" alt="Kreativefolio" width="260" height="60">
          <img class="kg-logo__img kg-logo__img--dark" src="${LOGO_DARK}" alt="Kreativefolio" width="260" height="60">
        </a>
        <div class="kg-site-header__actions">
          ${solid && showCases ? casesLink : ''}
          <a class="kg-site-header__contact" href="https://kreativefolio.com/contact-us/" data-external>Contact</a>
        </div>
      </div>
    </header>
  `;
}

export function footerHtml() {
  return `
    <footer class="kg-site-footer">
      <p>© ${new Date().getFullYear()} <strong>Kreativefolio</strong> — <a href="https://kreativefolio.com" target="_blank" rel="noopener noreferrer">kreativefolio.com</a></p>
    </footer>
  `;
}

export function bindHeader(root) {
  const header = root.querySelector('[data-site-header]');
  if (!header) return () => {};
  if (header.classList.contains('is-solid')) return () => {};
  const onScroll = () => {
    header.classList.toggle('is-sticky', window.scrollY > 24);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  return () => window.removeEventListener('scroll', onScroll);
}

function bindReveals(root) {
  const nodes = root.querySelectorAll('.kg-pf-reveal');
  nodes.forEach((node) => node.classList.add('is-inview'));
  return () => {};
}

/** Slide the gold underline under the active filter tab. */
function moveInk(root) {
  const bar = root.querySelector('.kg-portfolio__filters');
  const btn = bar?.querySelector('.is-active');
  if (!bar || !btn) return;
  let ink = bar.querySelector('.kg-portfolio__ink');
  if (!ink) {
    ink = document.createElement('span');
    ink.className = 'kg-portfolio__ink';
    ink.setAttribute('aria-hidden', 'true');
    bar.append(ink);
  }
  ink.style.width = `${btn.offsetWidth}px`;
  ink.style.transform = `translate(${btn.offsetLeft}px, ${btn.offsetTop + btn.offsetHeight - 2}px)`;
}

function categoryList(items) {
  const extras = unique(items.map((item) => item.category)).filter((cat) => cat && !CATEGORIES.includes(cat) && !HIDDEN_CATEGORIES.has(cat));
  const last = CATEGORIES[CATEGORIES.length - 1];
  const main = CATEGORIES.filter((cat) => cat !== last && !HIDDEN_CATEGORIES.has(cat));
  return ['All', ...main, ...extras, PODCAST_TAB, ...(HIDDEN_CATEGORIES.has(last) ? [] : [last]), CASES_TAB];
}

function studyGroups(sections, items) {
  const used = new Set();
  const groups = (sections || []).map((section) => {
    const entries = items.filter((item) => item.category === section.category);
    entries.forEach((item) => used.add(item.slug));
    return { ...section, items: entries };
  }).filter((section) => section.items.length);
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

function studyCard(item) {
  const stats = item.result ? [] : (item.stats || []).filter((stat) => stat.value || stat.label).slice(0, 3);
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

function studiesPanel(sections, items) {
  const groups = studyGroups(sections, items);
  if (!groups.length) {
    return '<div class="container"><div class="kg-portfolio__empty">Case studies are coming soon.</div></div>';
  }
  return groups.map((group, index) => `
    <section class="kg-studies${index % 2 ? ' is-alt' : ''}">
      <header class="kg-studies__head">
        <p class="kg-studies__kicker">${esc(group.category)}</p>
        <h2>${esc(group.title || group.category)}</h2>
        ${group.intro ? `<p>${esc(group.intro)}</p>` : ''}
      </header>
      <div class="kg-studies__grid" data-count="${group.items.length}">
        ${group.items.map(studyCard).join('')}
      </div>
    </section>
  `).join('');
}

function matchesFilter(item, filter) {
  if (filter === 'All') return true;
  return item.category === filter;
}

let itemsCache = null;
let settingsCache = null;

function normalizeItems(items) {
  return (items || []).map((item) => ({ ...item, category: normalizeCategory(item.category), image: mediaPath(item.image) }));
}

function fileBelongsToSlug(url, slug) {
  const name = String(url || '').split('/').pop().split('?')[0] || '';
  const base = name.replace(/\.[^.]+$/, '');
  if (!slug || !base) return false;
  if (base === slug) return true;
  const safe = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${safe}-g\\d+$`).test(base);
}

function projectGallery(item) {
  return unique([item.image, ...(item.gallery || [])].map(mediaPath)
    .filter((url) => !url.includes('/assets/media/') || fileBelongsToSlug(url, item.slug)));
}

function relatedItems(list, item) {
  let related = list
    .filter((entry) => entry.slug !== item.slug)
    .filter((entry) => entry.category === item.category || (entry.tags || []).some((tag) => (item.tags || []).includes(tag)))
    .slice(0, 3);
  if (related.length < 3) {
    const extra = list
      .filter((entry) => entry.slug !== item.slug && !related.some((rel) => rel.slug === entry.slug))
      .slice(0, 3 - related.length);
    related = [...related, ...extra];
  }
  return related;
}

async function loadPortfolioItems() {
  if (itemsCache?.length) return itemsCache;
  try {
    const data = await api('/portfolio?public=1');
    const items = normalizeItems(data.items || []);
    if (items.length) {
      itemsCache = items;
      return items;
    }
  } catch {
    // fall through to local JSON
  }
  try {
    const res = await fetch(absUrl('app/portfolio-data.json'));
    const data = await res.json();
    itemsCache = normalizeItems(data.items || []);
    return itemsCache;
  } catch {
    return [];
  }
}

export async function renderHome(root) {
  let heroTitle = DEFAULT_TITLE;
  let heroText = DEFAULT_TEXT;
  let items = [];

  const [settingsRes, loaded, caseData] = await Promise.all([
    settingsCache
      ? Promise.resolve({ settings: settingsCache })
      : api('/settings').catch(() => ({ settings: {} })),
    loadPortfolioItems(),
    api('/case-studies?public=1').catch(() => ({ sections: [], items: [] })),
  ]);
  const settings = settingsRes.settings || {};
  settingsCache = settings;
  const podcasts = loaded.filter((item) => item.category === PODCAST_TAB && youtubeId(item.video_url));
  items = loaded.filter((item) => item.category !== PODCAST_TAB && !HIDDEN_CATEGORIES.has(item.category));
  setMeta(
    settings['pages.portfolio.title'] || settings['seo.default_title'] || 'Kreativefolio | Portfolio',
    settings['pages.portfolio.description'] || heroText,
  );

  const filters = categoryList(items);
  let active = 'All';
  let order = shuffle(items).map((item) => item.slug);
  let shuffled = true;

  const visible = () => {
    const filtered = items.filter((item) => matchesFilter(item, active));
    if (!shuffled || !order.length) return filtered;
    const map = new Map(filtered.map((item) => [item.slug, item]));
    const first = order.map((slug) => map.get(slug)).filter(Boolean);
    const rest = filtered.filter((item) => !order.includes(item.slug));
    return [...first, ...rest];
  };

  const paintPodcasts = () => {
    const box = root.querySelector('[data-podcasts]');
    if (!box) return;
    box.hidden = active !== PODCAST_TAB;
    if (box.hidden || box.dataset.ready) return;
    box.dataset.ready = '1';
    const reels = unique(podcasts.flatMap((video) => (video.gallery || []).filter((url) => ['youtube', 'instagram'].includes(mediaKind(url)))));
    const reelsHtml = reels.length ? `
      <section class="container kg-reels" aria-label="Reels">
        <div class="kg-reels__head">
          <h2>Reels</h2>
          <div class="kg-reels__nav">
            <button type="button" data-reels-prev aria-label="Previous reels">${ICON_PREV}</button>
            <button type="button" data-reels-next aria-label="Next reels">${ICON_NEXT}</button>
          </div>
        </div>
        <div class="kg-reels__track" data-reels-track>${reels.map((url, i) => `
          <div class="kg-reel"><iframe src="${esc(embedSrc(url))}" title="Reel ${i + 1}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><button type="button" class="kg-reel__expand" data-reel-expand="${i}" aria-label="View reel ${i + 1} full screen">${ICON_EXPAND}</button></div>`).join('')}
        </div>
      </section>` : '';
    box.innerHTML = podcasts.length
      ? `<div class="container kg-podcasts__list">${podcasts.map((video) => `
          <article class="kg-podcast">
            <div class="kg-podcast__frame">
              <iframe src="https://www.youtube-nocookie.com/embed/${esc(youtubeId(video.video_url))}" title="${esc(video.title)}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
            </div>
            <div class="kg-podcast__body">
              <h3>${esc(video.title)}</h3>
              ${video.content || video.summary ? `<div class="kg-rich">${isHtml(video.content || video.summary) ? sanitizeHtml(video.content || video.summary) : `<p>${esc(video.content || video.summary)}</p>`}</div>` : ''}
            </div>
          </article>`).join('')}</div>${reelsHtml}`
      : '<div class="container"><div class="kg-portfolio__empty">Podcast episodes are coming soon.</div></div>';
    // Expand the SAME iframe with CSS (no reload) so a reel that is already playing keeps playing.
    let expanded = null;
    const collapse = () => {
      if (!expanded) return;
      expanded.classList.remove('is-expanded');
      document.querySelector('.kg-reel-backdrop')?.remove();
      document.body.style.overflow = '';
      expanded = null;
    };
    box.querySelectorAll('[data-reel-expand]').forEach((btn) => btn.addEventListener('click', () => {
      const reel = btn.closest('.kg-reel');
      if (expanded === reel) return collapse();
      collapse();
      expanded = reel;
      reel.classList.add('is-expanded');
      const back = document.createElement('div');
      back.className = 'kg-reel-backdrop';
      back.innerHTML = '<button type="button" class="kg-reel-backdrop__close" aria-label="Close">&times;</button>';
      back.addEventListener('click', collapse);
      document.body.appendChild(back);
      document.body.style.overflow = 'hidden';
    }));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') collapse(); });
    const track = box.querySelector('[data-reels-track]');
    if (track) {
      const step = (dir) => track.scrollBy({ left: dir * Math.max(track.clientWidth * 0.8, 240), behavior: 'smooth' });
      box.querySelector('[data-reels-prev]').addEventListener('click', () => step(-1));
      box.querySelector('[data-reels-next]').addEventListener('click', () => step(1));
    }
  };

  const paintGrid = () => {
    const special = active === PODCAST_TAB || active === CASES_TAB;
    const list = special ? [] : visible();
    const grid = root.querySelector('[data-grid]');
    const empty = root.querySelector('[data-empty]');
    if (!grid) return;
    grid.hidden = special;
    const casesBox = root.querySelector('[data-cases]');
    if (casesBox) casesBox.hidden = active !== CASES_TAB;
    paintPodcasts();
    grid.innerHTML = list.map((item, index) => `
      <article class="kg-portfolio__tile kg-pf-reveal is-inview is-${esc(item.size || 'md')}" style="--d:0s;--i:${index}" data-slug="${esc(item.slug)}">
        <div class="kg-portfolio__media">
          <img src="${esc(item.image)}" alt="${esc(item.title)}">
          <div class="kg-portfolio__shade"></div>
          <div class="kg-portfolio__content">
            <div class="kg-portfolio__top">
              <span class="kg-portfolio__cat">${esc(item.category)}</span>
              <span class="kg-portfolio__index">${String(index + 1).padStart(2, '0')}</span>
            </div>
            <div class="kg-portfolio__bottom">
              <h3>${esc(item.title)}</h3>
              <p>${esc(item.summary || '')}</p>
              <span class="kg-portfolio__view">View ${ICON_ARROW}</span>
            </div>
          </div>
        </div>
        <a href="${esc(absUrl(`portfolio/${item.slug}`))}" class="kg-portfolio__link" aria-label="Open ${esc(item.title)}"></a>
      </article>
    `).join('');
    if (empty) empty.hidden = list.length > 0 || special;
    root.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filter === active);
    });
    moveInk(root);
  };

  root.innerHTML = `
    <div class="kg-site">
      ${headerHtml()}
      <main>
        <section class="kg-text-banner">
          <div class="kg-text-banner__glow" aria-hidden="true"></div>
          <div class="kg-text-banner__inner">
            <p class="kg-text-banner__eyebrow">Our Portfolio</p>
            <h1>${esc(heroTitle)}</h1>
            <span class="kg-text-banner__rule" aria-hidden="true"></span>
            <p class="kg-text-banner__lead">${esc(heroText)}</p>
          </div>
        </section>
        <div class="kg-pf-body">
          <section id="kg-portfolio-work" class="kg-portfolio">
            <div class="kg-portfolio__toolbar">
              <div class="container">
                <div class="kg-portfolio__lead">
                  <div class="kg-portfolio__lead-copy">
                    <p class="kg-pf-kicker">Selected work</p>
                    <h2>Selected projects</h2>
                    <p class="kg-portfolio__lead-text">Branding, social, and podcast marketing — crafted to feel premium and on-brand.</p>
                  </div>
                  <div class="kg-portfolio__filters" role="tablist" aria-label="Portfolio filters">
                    ${filters.map((filter) => `
                      <button type="button" class="kg-portfolio__filter${filter === 'All' ? ' is-active' : ''}" data-filter="${esc(filter)}">${esc(filter)}</button>
                    `).join('')}
                  </div>
                </div>
              </div>
            </div>
            <div class="kg-portfolio__bento" data-grid></div>
            <section class="kg-podcasts" data-podcasts hidden></section>
            <div class="kg-home-studies" data-cases hidden>
              ${studiesPanel(caseData.sections || [], caseData.items || [])}
            </div>
            <div class="container" data-empty hidden>
              <div class="kg-portfolio__empty">No projects in this category yet.</div>
            </div>
          </section>
        </div>
      </main>
      ${footerHtml()}
    </div>
  `;

  const stopHeader = bindHeader(root);
  let stopReveals = () => {};
  const originalPaint = paintGrid;
  const paint = () => {
    stopReveals();
    originalPaint();
    const grid = root.querySelector('[data-grid]');
    stopReveals = grid ? bindReveals(grid) : () => {};
  };
  paint();

  const onClick = (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    active = btn.dataset.filter;
    const source = items.filter((item) => matchesFilter(item, active));
    order = shuffle(source).map((item) => item.slug);
    shuffled = true;
    paint();
  };
  const onResize = () => moveInk(root);
  window.addEventListener('resize', onResize);
  document.fonts?.ready.then(onResize);
  root.addEventListener('click', onClick);

  return () => {
    window.removeEventListener('resize', onResize);
    stopHeader();
    stopReveals();
    root.removeEventListener('click', onClick);
  };
}

/** Row sizes that always fill evenly: 1 -> [1], 4 -> [2,2], 5 -> [3,2], 7 -> [3,2,2] ... */
function galleryRows(count) {
  if (count <= 3) return count ? [count] : [];
  const rows = Array(Math.floor(count / 3)).fill(3);
  const rest = count % 3;
  if (rest === 2) rows.push(2);
  if (rest === 1) {
    rows.pop();
    rows.push(2, 2);
  }
  return rows;
}

function previewBarHtml(item) {
  const live = item.status === 'published' || item.is_published;
  const label = live ? 'Published' : item.status === 'unpublished' ? 'Unpublished' : 'Draft';
  return `
    <div class="kg-preview-bar" data-preview-bar>
      <span class="kg-preview-bar__badge${live ? ' is-live' : ''}">${label} preview</span>
      <span class="kg-preview-bar__text">${live ? 'This project is live on the website.' : 'Only you can see this page. Visitors cannot.'}</span>
      <span class="kg-preview-bar__error" data-pv-error hidden></span>
      <a class="kg-preview-bar__btn is-ghost" href="${esc(absUrl(`admin?edit=${item.id}`))}">Edit</a>
      ${live ? '' : '<button type="button" class="kg-preview-bar__btn" data-pv-publish>Publish</button>'}
    </div>`;
}

function tileHtml(url, i, title) {
  const kind = mediaKind(url);
  if (kind === 'video') {
    return `
      <button type="button" class="kg-case-gallery__item is-video" data-open="${i}" aria-label="Play reel ${i + 1}">
        <video src="${esc(url)}#t=0.1" muted playsinline preload="metadata"></video>
        <span class="kg-case-gallery__play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span>
      </button>`;
  }
  if (kind === 'youtube' || kind === 'instagram') {
    return `
      <div class="kg-case-gallery__item is-embed" data-ratio="${embedRatio(url)}">
        <iframe src="${esc(embedSrc(url))}" title="${esc(title)} reel ${i + 1}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>`;
  }
  return `
    <button type="button" class="kg-case-gallery__item" data-open="${i}">
      <img src="${esc(url)}" alt="${esc(title)} ${i + 1}" loading="lazy" decoding="async">
      <span class="kg-case-gallery__zoom" aria-hidden="true">${ICON_EXPAND}</span>
    </button>`;
}

/** Give each tile its media's real proportions so every row lines up with equal heights and no gaps. */
function layoutGallery(root) {
  root.querySelectorAll('.kg-case-gallery__item').forEach((tile) => {
    const setRatio = (ratio) => {
      tile.style.setProperty('--r', ratio.toFixed(3));
      tile.style.flexGrow = ratio.toFixed(3);
      // keep rows of tall reels from becoming taller than ~760px
      const row = tile.parentElement;
      const sum = [...row.children].reduce((total, el) => total + (Number(el.style.getPropertyValue('--r')) || 1.25), 0);
      row.style.maxWidth = `${Math.round(sum * 760 + (row.children.length - 1) * 16)}px`;
    };
    if (tile.dataset.ratio) {
      setRatio(Number(tile.dataset.ratio));
      return;
    }
    const video = tile.querySelector('video');
    if (video) {
      const applyVideo = () => {
        if (video.videoWidth && video.videoHeight) setRatio(Math.min(1.78, Math.max(0.5, video.videoWidth / video.videoHeight)));
      };
      if (video.readyState >= 1) applyVideo();
      else video.addEventListener('loadedmetadata', applyVideo, { once: true });
      setRatio(0.5625);
      return;
    }
    const img = tile.querySelector('img');
    const apply = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const min = { 1: 1.2, 2: 1, 3: 0.85 }[tile.parentElement.children.length] || 0.85;
      setRatio(Math.min(1.7, Math.max(min, img.naturalWidth / img.naturalHeight)));
    };
    if (img.complete) apply();
    else img.addEventListener('load', apply, { once: true });
  });
}

export async function renderItem(root, slug, { preview = false } = {}) {
  let item = null;
  let related = [];
  try {
    const list = await loadPortfolioItems().catch(() => []);
    if (preview) {
      // admin-only: load the project even if it is a draft / unpublished
      const data = await api(`/portfolio/item?slug=${encodeURIComponent(slug)}`);
      item = normalizeItems([data.item])[0] || null;
    } else {
      item = list.find((entry) => entry.slug === slug) || null;
    }
    if (!item || item.category === PODCAST_TAB || (!preview && HIDDEN_CATEGORIES.has(item.category))) throw new Error('missing');
    related = relatedItems(list.filter((entry) => entry.category !== PODCAST_TAB && !HIDDEN_CATEGORIES.has(entry.category)), item);
  } catch {
    root.innerHTML = `
      <div class="kg-site">
        ${headerHtml('solid')}
        <section class="kg-404">
          <div>
            <h1>Project not found</h1>
            <p>This work is unavailable or unpublished.</p>
            <p><a href="${absUrl('')}">Back to portfolio</a></p>
          </div>
        </section>
        ${footerHtml()}
      </div>
    `;
    return bindHeader(root);
  }

  const gallery = projectGallery(item);
  const rawContent = item.content || item.summary || '';
  const richHtml = isHtml(rawContent) ? sanitizeHtml(rawContent) : '';
  const paras = richHtml ? [richHtml] : splitParas(rawContent);
  ensureRichStyles();
  const coverIndex = Math.max(0, gallery.findIndex((url) => mediaKind(url) === 'image'));
  const cover = gallery[coverIndex] || item.image;
  const openable = gallery.map((url, i) => (['image', 'video'].includes(mediaKind(url)) ? i : -1)).filter((i) => i >= 0);
  const hasVideo = gallery.some((url) => mediaKind(url) !== 'image');
  const step = (from, dir) => {
    if (!openable.length) return -1;
    const pos = openable.indexOf(from);
    return openable[(pos + dir + openable.length) % openable.length];
  };

  setMeta(item.seo_title || `${item.title} | Kreativefolio`, item.seo_description || item.summary || '');

  let lightbox = -1;

  const lightboxHtml = () => {
    if (lightbox < 0 || !gallery.length) return '';
    const url = gallery[lightbox];
    const media = mediaKind(url) === 'video'
      ? `<video src="${esc(url)}" controls autoplay playsinline></video>`
      : `<img src="${esc(url)}" alt="${esc(item.title)} ${lightbox + 1}">`;
    return `
      <div class="kg-case-lightbox" data-lightbox role="dialog" aria-modal="true" aria-label="Project gallery">
        <button type="button" class="kg-case-lightbox__close" data-lb-close>Close</button>
        ${openable.length > 1 ? `<button type="button" class="kg-case-lightbox__nav is-prev" data-lb-prev aria-label="Previous">${ICON_PREV}</button>` : ''}
        <figure class="kg-case-lightbox__figure">
          ${media}
          <figcaption>${openable.indexOf(lightbox) + 1} / ${openable.length}</figcaption>
        </figure>
        ${openable.length > 1 ? `<button type="button" class="kg-case-lightbox__nav is-next" data-lb-next aria-label="Next">${ICON_NEXT}</button>` : ''}
      </div>
    `;
  };

  const paint = () => {
    document.body.style.overflow = lightbox >= 0 ? 'hidden' : '';
    const host = root.querySelector('[data-lb-host]');
    if (host) host.innerHTML = lightboxHtml();
  };

  root.innerHTML = `
    <div class="kg-site">
      ${headerHtml('solid')}
      ${preview ? previewBarHtml(item) : ''}
      <main class="kg-case">
        <section class="kg-service-hero">
          <div class="container">
            <div class="kg-service-hero__frame">
              <div class="kg-service-hero__bg">
                ${gallery.length ? `
                  <button type="button" class="kg-case-hero-open" data-open="${coverIndex}" aria-label="Open project gallery">
                    <img src="${esc(cover)}" alt="${esc(item.title)}" decoding="async">
                    <div class="kg-service-hero__overlay"></div>
                  </button>
                ` : `
                  <img src="${esc(cover)}" alt="${esc(item.title)}" decoding="async">
                  <div class="kg-service-hero__overlay"></div>
                `}
              </div>
              <div class="kg-service-hero__inner">
                <nav class="kg-service-hero__crumb" aria-label="Breadcrumb">
                  <ol>
                    <li><a href="${absUrl('')}">Portfolio</a></li>
                    <li aria-current="page"><span>${esc(item.category)}</span></li>
                  </ol>
                </nav>
                <h1 class="kg-service-hero__title">${esc(item.title)}</h1>
                <span class="kg-service-hero__accent" aria-hidden="true"></span>
                <p class="kg-service-hero__text">${esc(item.summary || '')}</p>
              </div>
            </div>
          </div>
        </section>
        <section class="kg-case-meta-band">
          <div class="container">
            <ul class="kg-case-meta">
              <li><span>Category</span><strong>${esc(item.category)}</strong></li>
              ${(item.tags || []).length ? `<li><span>Focus</span><strong>${esc((item.tags || []).join(' · '))}</strong></li>` : ''}
              <li><span>Studio</span><strong>Kreativefolio</strong></li>
              <li><span>Visuals</span><strong>${gallery.length} ${hasVideo ? (gallery.length === 1 ? 'visual' : 'visuals') : (gallery.length === 1 ? 'image' : 'images')}</strong></li>
            </ul>
          </div>
        </section>
        <div class="kg-case-body">
          ${paras.length ? `
            <section class="kg-case-overview">
              <div class="container">
                <div class="kg-case-overview__grid is-text-only">
                  <div class="kg-case-overview__head">
                    <p class="kg-pf-kicker">Overview</p>
                    <h2>${esc(item.title)}</h2>
                    <span class="kg-case-overview__rule" aria-hidden="true"></span>
                  </div>
                  <div class="kg-case-overview__copy">
                    ${richHtml ? `<div class="kg-rich">${richHtml}</div>` : paras.map((para) => `<p>${esc(para)}</p>`).join('')}
                  </div>
                </div>
              </div>
            </section>
          ` : ''}
          ${gallery.length ? `
            <section class="kg-case-gallery">
              <div class="container">
                <div class="kg-case-gallery__head">
                  <div>
                    <p class="kg-pf-kicker">Project gallery</p>
                    <h2>${gallery.length === 1 ? 'Project visual' : 'All project visuals'}</h2>
                  </div>
                  <p class="kg-case-gallery__hint">Click any image to open the gallery</p>
                </div>
                <div class="kg-case-gallery__grid" data-count="${Math.min(gallery.length, 8)}">
                  ${(() => {
                    let index = 0;
                    return galleryRows(gallery.length).map((size) => `
                      <div class="kg-case-gallery__row">
                        ${Array.from({ length: size }, () => {
                          const i = index++;
                          return tileHtml(gallery[i], i, item.title);
                        }).join('')}
                      </div>`).join('');
                  })()}
                </div>
              </div>
            </section>
          ` : ''}
          ${related.length ? `
            <section class="kg-case-related">
              <div class="container">
                <div class="kg-case-related__head">
                  <p class="kg-pf-kicker">More work</p>
                  <h2>Related projects</h2>
                </div>
                <div class="kg-case-related__grid">
                  ${related.map((entry) => `
                    <a class="kg-case-related__card" href="${esc(absUrl(`portfolio/${entry.slug}`))}">
                      <div class="kg-case-related__media">
                        <img src="${esc(mediaPath(entry.image))}" alt="${esc(entry.title)}" loading="lazy" decoding="async">
                      </div>
                      <div class="kg-case-related__copy">
                        <em>${esc(entry.category)}</em>
                        <h3>${esc(entry.title)}</h3>
                      </div>
                    </a>
                  `).join('')}
                </div>
              </div>
            </section>
          ` : ''}
        </div>
      </main>
      ${footerHtml()}
      <div data-lb-host></div>
    </div>
  `;

  layoutGallery(root);
  const stopHeader = bindHeader(root);

  const onClick = async (event) => {
    const publish = event.target.closest('[data-pv-publish]');
    if (publish) {
      publish.disabled = true;
      publish.textContent = 'Publishing…';
      try {
        await api(`/portfolio?id=${item.id}`, { method: 'PUT', body: { status: 'published' } });
        itemsCache = null;
        // reload onto the real, public project page
        location.replace(absUrl(`portfolio/${item.slug}`));
      } catch (err) {
        publish.disabled = false;
        publish.textContent = 'Publish';
        const box = root.querySelector('[data-pv-error]');
        if (box) {
          box.hidden = false;
          box.textContent = err.message || 'Could not publish';
        }
      }
      return;
    }
    if (event.target.closest('[data-lb-close]') || event.target.matches('[data-lightbox]')) {
      lightbox = -1;
      paint();
      return;
    }
    if (event.target.closest('[data-lb-prev]')) {
      lightbox = step(lightbox, -1);
      paint();
      return;
    }
    if (event.target.closest('[data-lb-next]')) {
      lightbox = step(lightbox, 1);
      paint();
      return;
    }
    const open = event.target.closest('[data-open]');
    if (open && openable.includes(Number(open.dataset.open))) {
      lightbox = Number(open.dataset.open);
      paint();
    }
  };

  const onKey = (event) => {
    if (lightbox < 0) return;
    if (event.key === 'Escape') lightbox = -1;
    if (event.key === 'ArrowLeft') lightbox = step(lightbox, -1);
    if (event.key === 'ArrowRight') lightbox = step(lightbox, 1);
    paint();
  };

  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);

  return () => {
    stopHeader();
    document.body.style.overflow = '';
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}

export function renderNotFound(root) {
  setMeta('Page not found | Kreativefolio', '');
  root.innerHTML = `
    <div class="kg-site">
      ${headerHtml('solid')}
      <section class="kg-404">
        <div>
          <h1>Page not found</h1>
          <p>This site is a portfolio. The page you opened is no longer part of the website.</p>
          <p><a href="${absUrl('')}">View the portfolio</a></p>
        </div>
      </section>
      ${footerHtml()}
    </div>
  `;
  return bindHeader(root);
}
