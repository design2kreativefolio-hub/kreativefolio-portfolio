const TAGS = new Set(['P', 'BR', 'H2', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'SPAN', 'FONT', 'A', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'HR', 'DIV', 'SUB', 'SUP', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const STYLE_PROPS = new Set(['color', 'background-color', 'text-align', 'font-size']);
const HTML_RE = /<\/?[a-z][\s\S]*>/i;

export function isHtml(text) {
  return HTML_RE.test(String(text || ''));
}

function cleanStyle(value) {
  return String(value || '')
    .split(';')
    .map((rule) => rule.split(':').map((part) => part.trim()))
    .filter(([prop, val]) => STYLE_PROPS.has(prop) && val && /^[#\w\s.,%()-]+$/.test(val))
    .map(([prop, val]) => `${prop}:${val}`)
    .join(';');
}

function cleanNode(node) {
  [...node.childNodes].forEach((child) => {
    if (child.nodeType === 3) return;
    if (child.nodeType !== 1) {
      child.remove();
      return;
    }
    if (!TAGS.has(child.tagName)) {
      if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(child.tagName)) {
        child.remove();
        return;
      }
      cleanNode(child);
      child.replaceWith(...child.childNodes);
      return;
    }
    [...child.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name === 'style') {
        const style = cleanStyle(attr.value);
        if (style) child.setAttribute('style', style);
        else child.removeAttribute('style');
      } else if (name === 'color' && child.tagName === 'FONT' && /^[#\w]+$/.test(attr.value)) {
        // keep
      } else if (name === 'href' && child.tagName === 'A' && /^(https?:|mailto:|tel:|\/|#)/i.test(attr.value.trim())) {
        // keep
      } else if (name === 'target' && child.tagName === 'A') {
        // keep
      } else {
        child.removeAttribute(attr.name);
      }
    });
    if (child.tagName === 'A') {
      child.setAttribute('target', '_blank');
      child.setAttribute('rel', 'noopener noreferrer');
    }
    cleanNode(child);
    // Headings wrapping blocks (e.g. <h2><p>…</p><ul>…</ul></h2>) make everything inside render as a bold heading.
    if (/^H[2-4]$/.test(child.tagName)) {
      if (child.querySelector('p,ul,ol,div,blockquote,h2,h3,h4')) child.replaceWith(...child.childNodes);
      else if (!child.textContent.trim()) child.remove();
    }
  });
}

export function sanitizeHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  cleanNode(tpl.content);
  const box = document.createElement('div');
  box.append(tpl.content);
  return box.innerHTML;
}

const CSS = `
.kg-rich{font-size:1rem;line-height:1.75}
.kg-rich>*:first-child{margin-top:0}
.kg-rich p{margin:0 0 1em}
.kg-rich h2,.kg-rich h3,.kg-rich h4{margin:1.2em 0 .5em;line-height:1.25}
.kg-rich ul,.kg-rich ol{margin:0 0 1em;padding-left:1.4em}
.kg-rich ul{list-style:disc}.kg-rich ol{list-style:decimal}
.kg-rich li{margin:.25em 0}
.kg-rich li>p{margin:0}
.kg-rich blockquote{margin:1em 0;padding:.4em 1em;border-left:3px solid #cc9b6f;opacity:.9}
.kg-rich a{color:#cc9b6f;text-decoration:underline}
.kg-rich table{width:100%;border-collapse:collapse;margin:0 0 1.2em;font-size:.95rem}
.kg-rich th,.kg-rich td{border:1px solid #e6e3f2;padding:10px 12px;text-align:left;vertical-align:top}
.kg-rich th{background:#f7f6fc;color:#1e1851;font-weight:600}
.kg-rich hr{border:0;border-top:1px solid rgba(128,128,128,.3);margin:1.5em 0}
.kg-rte{border:1px solid #d9d6e8;border-radius:10px;background:#fff;margin-top:6px;overflow:hidden}
.kg-rte__bar{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px;border-bottom:1px solid #e6e3f2;background:#f7f6fc}
.kg-rte__bar button,.kg-rte__bar select{height:30px;min-width:30px;padding:0 8px;border:1px solid transparent;border-radius:6px;background:transparent;color:#1e1851;font:inherit;font-size:13px;cursor:pointer}
.kg-rte__bar button:hover,.kg-rte__bar select:hover{background:#ebe8f7}
.kg-rte__bar button.is-on{background:#1e1851;color:#fff}
.kg-rte__bar label{display:inline-flex;align-items:center;gap:4px;margin:0;font-size:12px;cursor:pointer}
.kg-rte__bar input[type=color]{width:26px;height:26px;padding:0;border:1px solid #d9d6e8;border-radius:6px;background:none;cursor:pointer}
.kg-rte__sep{width:1px;height:20px;background:#d9d6e8;margin:0 2px}
.kg-rte__area{min-height:200px;max-height:55vh;overflow:auto;padding:14px;outline:none;color:#121212}
.kg-rte__area:empty:before{content:attr(data-placeholder);color:#9a97b0}
.kg-rte__src{display:none;width:100%;min-height:200px;border:0;padding:14px;font:12px/1.5 monospace;resize:vertical;box-sizing:border-box}
.kg-rte.is-src .kg-rte__area{display:none}.kg-rte.is-src .kg-rte__src{display:block}
`;

export function ensureRichStyles() {
  if (document.getElementById('kg-rich-css')) return;
  const style = document.createElement('style');
  style.id = 'kg-rich-css';
  style.textContent = CSS;
  document.head.append(style);
}

const BTNS = [
  ['bold', 'B', 'Bold', 'font-weight:700'],
  ['italic', 'I', 'Italic', 'font-style:italic'],
  ['underline', 'U', 'Underline', 'text-decoration:underline'],
  ['strikeThrough', 'S', 'Strikethrough', 'text-decoration:line-through'],
  '|',
  ['justifyLeft', '⇤', 'Align left'],
  ['justifyCenter', '↔', 'Align center'],
  ['justifyRight', '⇥', 'Align right'],
  ['justifyFull', '☰', 'Justify'],
  '|',
  ['insertUnorderedList', '• List', 'Bulleted list'],
  ['insertOrderedList', '1. List', 'Numbered list'],
  ['formatBlock:blockquote', '❝', 'Quote'],
  ['insertHorizontalRule', '―', 'Divider'],
  '|',
  ['createLink', '🔗', 'Insert link'],
  ['unlink', '⛓', 'Remove link'],
  ['removeFormat', 'Tx', 'Clear formatting'],
  '|',
  ['undo', '↶', 'Undo'],
  ['redo', '↷', 'Redo'],
];

function toolbarHtml() {
  const btns = BTNS.map((b) => {
    if (b === '|') return '<span class="kg-rte__sep"></span>';
    const [cmd, label, title, style] = b;
    return `<button type="button" data-cmd="${cmd}" title="${title}"${style ? ` style="${style}"` : ''}>${label}</button>`;
  }).join('');
  return `
    <select data-block title="Paragraph style">
      <option value="p">Paragraph</option>
      <option value="h2">Heading 1</option>
      <option value="h3">Heading 2</option>
      <option value="h4">Heading 3</option>
    </select>
    <select data-size title="Text size">
      <option value="">Size</option>
      <option value="2">Small</option>
      <option value="3">Normal</option>
      <option value="5">Large</option>
      <option value="6">X-Large</option>
    </select>
    <span class="kg-rte__sep"></span>
    ${btns}
    <span class="kg-rte__sep"></span>
    <label title="Text colour">A<input type="color" data-color="foreColor" value="#1e1851"></label>
    <label title="Highlight">▮<input type="color" data-color="hiliteColor" value="#ffe58a"></label>
    <span class="kg-rte__sep"></span>
    <button type="button" data-src title="Edit HTML">&lt;/&gt;</button>
  `;
}

/** Turn every textarea[data-rich] inside root into a rich text editor. The textarea keeps the HTML value. */
export function initRichEditors(root) {
  ensureRichStyles();
  root.querySelectorAll('textarea[data-rich]:not([data-rich-ready])').forEach((ta) => {
    ta.dataset.richReady = '1';
    ta.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'kg-rte';
    wrap.innerHTML = `
      <div class="kg-rte__bar">${toolbarHtml()}</div>
      <div class="kg-rte__area kg-rich" contenteditable="true" data-placeholder="Write your project description…"></div>
      <textarea class="kg-rte__src" spellcheck="false"></textarea>
    `;
    ta.after(wrap);

    const area = wrap.querySelector('.kg-rte__area');
    const src = wrap.querySelector('.kg-rte__src');
    const blockSel = wrap.querySelector('[data-block]');

    const raw = ta.value;
    area.innerHTML = isHtml(raw)
      ? sanitizeHtml(raw)
      : raw.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
        .map((part) => `<p>${part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`).join('');

    const sync = () => {
      const html = sanitizeHtml(area.innerHTML);
      ta.value = area.textContent.trim() || /<(hr|ul|ol)/i.test(html) ? html : '';
    };
    const run = (cmd, val = null) => {
      area.focus();
      document.execCommand('styleWithCSS', false, ['hiliteColor', 'foreColor', 'fontSize'].includes(cmd));
      document.execCommand(cmd, false, val);
      sync();
    };

    area.addEventListener('input', sync);
    area.addEventListener('paste', (event) => {
      event.preventDefault();
      const html = event.clipboardData.getData('text/html');
      const text = event.clipboardData.getData('text/plain');
      document.execCommand('insertHTML', false, html ? sanitizeHtml(html) : text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'));
      sync();
    });
    area.addEventListener('keyup', () => {
      const block = document.queryCommandValue('formatBlock').toLowerCase().replace(/[<>]/g, '');
      blockSel.value = ['h2', 'h3', 'h4'].includes(block) ? block : 'p';
    });

    wrap.querySelector('.kg-rte__bar').addEventListener('mousedown', (event) => {
      if (!event.target.closest('select, input')) event.preventDefault();
    });
    wrap.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn) return;
      if (btn.hasAttribute('data-src')) {
        const on = wrap.classList.toggle('is-src');
        btn.classList.toggle('is-on', on);
        if (on) src.value = sanitizeHtml(area.innerHTML);
        else {
          area.innerHTML = sanitizeHtml(src.value);
          sync();
        }
        return;
      }
      const cmd = btn.dataset.cmd;
      if (!cmd || wrap.classList.contains('is-src')) return;
      if (cmd === 'createLink') {
        const url = window.prompt('Link URL (https://…)');
        if (url) run('createLink', url);
      } else if (cmd.startsWith('formatBlock:')) {
        run('formatBlock', cmd.split(':')[1]);
      } else {
        run(cmd);
      }
    });
    blockSel.addEventListener('change', () => run('formatBlock', blockSel.value));
    wrap.querySelector('[data-size]').addEventListener('change', (event) => {
      if (event.target.value) run('fontSize', event.target.value);
      event.target.value = '';
    });
    wrap.querySelectorAll('[data-color]').forEach((input) => {
      input.addEventListener('input', () => run(input.dataset.color, input.value));
    });
    src.addEventListener('input', () => {
      ta.value = sanitizeHtml(src.value);
    });

    sync();
  });
}
