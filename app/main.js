import { renderHome, renderItem, renderNotFound } from './public.js?v=40';
import { renderCases, renderCase } from './cases.js?v=41';
import { renderAdmin, renderLogin } from './admin.js?v=40';
import { renderAdminCases } from './admin-cases.js?v=41';
import { renderAdminMedia } from './admin-media.js?v=1';
import { renderAdminUsers } from './admin-users.js?v=39';
import { renderAdminSettings } from './admin-settings.js?v=37';
import { absUrl, pagePath, siteRoot } from './util.js?v=36';

const app = document.querySelector('#app');
let teardown = null;

function route() {
  const path = pagePath();
  if (path === '/' || path === '/portfolio') return { name: 'home' };
  const item = path.match(/^\/portfolio\/([^/]+)$/);
  if (item) return { name: 'item', slug: decodeURIComponent(item[1]), preview: new URLSearchParams(location.search).get('preview') === '1' };
  if (path === '/case-studies') return { name: 'cases' };
  const study = path.match(/^\/case-studies\/([^/]+)$/);
  if (study) return { name: 'case', slug: decodeURIComponent(study[1]), preview: new URLSearchParams(location.search).get('preview') === '1' };
  if (path === '/admin' || path === '/admin/portfolio') return { name: 'admin' };
  if (path === '/admin/case-studies') return { name: 'admin-cases' };
  if (path === '/admin/settings') return { name: 'settings' };
  if (path === '/admin/media') return { name: 'media' };
  if (path === '/admin/users') return { name: 'users' };
  if (path === '/admin/login') return { name: 'login' };
  return { name: 'notfound' };
}

export function navigate(href, replace = false) {
  let next;
  if (/^https?:/i.test(href)) {
    next = href;
  } else {
    const [rawPath, ...rest] = href.split('?');
    const search = rest.length ? `?${rest.join('?')}` : '';
    next = absUrl((rawPath || '/').replace(/^\//, '')) + search;
  }
  if (replace) history.replaceState({}, '', next);
  else history.pushState({}, '', next);
  render();
}

async function render() {
  if (typeof teardown === 'function') {
    teardown();
    teardown = null;
  }
  const current = route();
  if (current.name === 'home' && pagePath() === '/portfolio') {
    history.replaceState({}, '', absUrl(''));
  }
  window.scrollTo(0, 0);
  if (current.name === 'home') teardown = await renderHome(app);
  else if (current.name === 'item') teardown = await renderItem(app, current.slug, { preview: current.preview });
  else if (current.name === 'cases') teardown = await renderCases(app);
  else if (current.name === 'case') teardown = await renderCase(app, current.slug, { preview: current.preview });
  else if (current.name === 'login') teardown = await renderLogin(app, navigate);
  else if (current.name === 'admin-cases') teardown = await renderAdminCases(app, navigate);
  else if (current.name === 'settings') teardown = await renderAdminSettings(app, navigate);
  else if (current.name === 'media') teardown = await renderAdminMedia(app, navigate);
  else if (current.name === 'users') teardown = await renderAdminUsers(app, navigate);
  else if (current.name === 'admin') teardown = await renderAdmin(app, navigate);
  else teardown = renderNotFound(app);

  const boot = document.querySelector('#boot-preloader');
  if (boot) {
    boot.classList.add('is-done');
    setTimeout(() => boot.remove(), 400);
  }
}

function closestFromEvent(event, selector) {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  for (const node of path) {
    if (node && node.nodeType === 1 && node.matches?.(selector)) return node;
  }
  return event.target?.closest?.(selector) || null;
}

document.addEventListener('click', (event) => {
  const link = closestFromEvent(event, 'a[href]');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === '_blank' || link.hasAttribute('download') || link.hasAttribute('data-external')) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin) return;
  const root = siteRoot().replace(/\/+$/, '');
  const apiPath = `${root}/api`;
  if (url.pathname === apiPath || url.pathname.startsWith(`${apiPath}/`)) return;
  event.preventDefault();
  if (url.pathname === location.pathname && url.search === location.search) return;
  let path = url.pathname;
  if (root && path.toLowerCase().startsWith(root.toLowerCase())) {
    path = path.slice(root.length) || '/';
  }
  navigate(path + url.search);
});

window.addEventListener('popstate', render);
render();
