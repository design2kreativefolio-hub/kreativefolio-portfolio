export function siteRoot() {
  const script = document.querySelector('script[src*="app/main.js"]');
  if (script?.src) {
    const path = new URL(script.src, location.href).pathname;
    return path.replace(/app\/main\.js$/, '') || '/';
  }
  return '/';
}

export function absUrl(path) {
  const root = siteRoot();
  const clean = String(path || '/').replace(/^\/+/, '');
  if (!clean) return root;
  return `${root}${clean}`;
}

export function pagePath() {
  const root = siteRoot().replace(/\/+$/, '');
  let path = location.pathname || '/';
  if (root && path.toLowerCase().startsWith(root.toLowerCase())) {
    path = path.slice(root.length) || '/';
  }
  return path.replace(/\/+$/, '') || '/';
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

export function splitParas(text) {
  return String(text || '')
    .trim()
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function mediaPath(path) {
  if (!path || typeof path !== 'string') return '';
  let next = path.replace(/\/assets\/imgs\//g, '/assets/media/');
  if (next.startsWith('/assets/') || next.startsWith('/api/')) {
    return absUrl(next.replace(/^\/+/, ''));
  }
  return next;
}

export function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

export function shuffle(list) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function setMeta(title, description) {
  document.title = title || 'Kreativefolio | Portfolio';
  let tag = document.head.querySelector('meta[name="description"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', 'description');
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', description || '');
}

export const CATEGORIES = [
  'Branding',
  'Web',
  'Print',
  'Social',
  'Photo',
  'Corporate Gifting & Custom Uniform',
];

/** 'video' (uploaded file), 'youtube', 'instagram' (embedded), or 'image'. */
export function mediaKind(url) {
  const u = String(url || '');
  if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u)) return 'video';
  if (/(youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(u) && youtubeId(u)) return 'youtube';
  if (/instagram\.com\/(?:reels?|p|tv)\/[\w-]+/i.test(u)) return 'instagram';
  return 'image';
}

export function embedSrc(url) {
  const kind = mediaKind(url);
  if (kind === 'youtube') return `https://www.youtube-nocookie.com/embed/${youtubeId(url)}?rel=0&playsinline=1`;
  if (kind === 'instagram') {
    const code = String(url).match(/instagram\.com\/(?:reels?|p|tv)\/([\w-]+)/i)?.[1];
    return code ? `https://www.instagram.com/reel/${code}/embed/` : '';
  }
  return '';
}

/** width / height used to size embedded reels. */
export function embedRatio(url) {
  const kind = mediaKind(url);
  if (kind === 'youtube') return /\/shorts\//i.test(url) ? 0.5625 : 1.7778;
  return 0.56;
}

export const PODCAST_TAB = 'Podcast Marketing';

export function normalizeCategory(category) {
  return category === 'Corporate Gifts' || category === 'Custom Uniform' ? CATEGORIES[CATEGORIES.length - 1] : category;
}

export function youtubeId(url) {
  const text = String(url || '').trim();
  if (/^[\w-]{11}$/.test(text)) return text;
  const match = text.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i);
  return match ? match[1] : '';
}

export const LOGO_LIGHT = absUrl('assets/media/logo/kreativegen-logo-light.png');
export const LOGO_DARK = absUrl('assets/media/logo/kreativegen-logo-dark.png');

export const ICON_ARROW = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_EXPAND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_PREV = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><path d="M15 5 8 12l7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ICON_NEXT = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
