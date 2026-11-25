import { esc, mediaPath } from './util.js?v=36';

/** Logo for one case study. Empty until a logo is uploaded in the admin. */
export function studyLogoHtml(image, alt, className) {
  const src = mediaPath(image);
  if (!src) return '';
  return `<img class="${className}" src="${esc(src)}" alt="${esc(alt || '')}">`;
}
