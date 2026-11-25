let openMenu = null;

function closeMenu() {
  if (!openMenu) return;
  openMenu.menu.remove();
  openMenu.btn.setAttribute('aria-expanded', 'false');
  openMenu = null;
}

document.addEventListener('mousedown', (event) => {
  if (openMenu && !openMenu.menu.contains(event.target) && !openMenu.btn.contains(event.target)) closeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMenu();
});
window.addEventListener('resize', closeMenu);
window.addEventListener('scroll', (event) => {
  if (openMenu && !openMenu.menu.contains(event.target)) closeMenu();
}, true);

function labelOf(select) {
  return select.options[select.selectedIndex]?.textContent.trim() || '';
}

function syncButton(select, btn) {
  btn.querySelector('.kg-dd__label').textContent = labelOf(select);
  btn.className = `kg-dd__btn ${[...select.classList].filter((c) => c.startsWith('is-')).join(' ')}`.trim();
}

function open(select, btn) {
  closeMenu();
  const menu = document.createElement('ul');
  menu.className = 'kg-dd__menu';
  menu.setAttribute('role', 'listbox');
  [...select.options].forEach((opt) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.dataset.value = opt.value;
    li.textContent = opt.textContent.trim();
    if (opt.value === select.value) li.classList.add('is-selected');
    li.addEventListener('click', () => {
      closeMenu();
      if (select.value === opt.value) return;
      select.value = opt.value;
      select.classList.remove('is-published', 'is-draft', 'is-unpublished');
      if (select.classList.contains('kg-status-select')) select.classList.add(`is-${opt.value}`);
      syncButton(select, btn);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    menu.append(li);
  });
  document.body.append(menu);
  const rect = btn.getBoundingClientRect();
  menu.style.minWidth = `${rect.width}px`;
  const below = window.innerHeight - rect.bottom;
  const height = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.top = below < height + 8 && rect.top > below ? `${rect.top - height - 4}px` : `${rect.bottom + 4}px`;
  btn.setAttribute('aria-expanded', 'true');
  openMenu = { menu, btn };
}

/** Replace native <select> elements inside root with a styled dropdown. The select stays in the DOM (hidden) so forms and change handlers keep working. */
export function enhanceSelects(root) {
  closeMenu();
  root.querySelectorAll('select:not(.kg-rte select):not([data-dd-ready])').forEach((select) => {
    select.dataset.ddReady = '1';
    select.classList.add('kg-dd__native');

    const wrap = document.createElement('div');
    wrap.className = 'kg-dd';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    if (select.getAttribute('aria-label')) btn.setAttribute('aria-label', select.getAttribute('aria-label'));
    btn.innerHTML = '<span class="kg-dd__label"></span><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    syncButton(select, btn);
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      if (openMenu?.btn === btn) closeMenu();
      else open(select, btn);
    });
    if (select.classList.contains('kg-admin-filter')) wrap.classList.add('kg-dd--filter');
    if (select.classList.contains('kg-status-select')) wrap.classList.add('kg-dd--status');

    select.before(wrap);
    wrap.append(btn, select);
  });
}
