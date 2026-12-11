import { getUser, logout } from './api.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function formatPercent(value) {
  return `${Math.round((Number(value) || 0) * 100)}%`;
}

export function formatType(type) {
  return { single: '单选', multiple: '多选', judge: '判断', fill: '填空', short: '简答' }[type] || '题目';
}

export function formatMode(mode) {
  return { category: '分类练习', random: '随机练习', wrong: '错题重练', mine: '我的题库', favorite: '收藏练习' }[mode] || '练习';
}

export function query(name) {
  return new URLSearchParams(location.search).get(name);
}

export function renderNav(active = '') {
  const user = getUser();
  const isAdmin = user?.role === 'admin';
  const homeHref = isAdmin ? '/admin.html' : '/index.html';
  const displayName = user?.nickname?.trim() || user?.username || '';
  const studentLinks = `
    <a href="/index.html" data-nav="home" class="${active === 'home' ? 'is-active' : ''}">练习</a>
    <a href="/mybank.html" data-nav="mybank" class="${active === 'mybank' ? 'is-active' : ''}">我的题库</a>
    <a href="/wrongbook.html" data-nav="wrongbook" class="${active === 'wrongbook' ? 'is-active' : ''}">错题本</a>
    <a href="/stats.html" data-nav="stats" class="${active === 'stats' ? 'is-active' : ''}">学情</a>
  `;
  const adminLinks = `<a href="/admin.html" data-nav="admin" class="is-active">管理后台</a>`;

  const root = document.getElementById('nav-root');
  if (!root) return;

  root.innerHTML = `
    <header class="site-nav" id="site-nav">
      <div class="shell nav-inner">
        <a class="wordmark" href="${homeHref}">学习TONG<span>.</span></a>
        <button class="nav-toggle" id="nav-toggle" type="button" aria-label="打开菜单" aria-expanded="false">
          <span></span><span></span><span></span>
        </button>
        <div class="nav-menu" id="nav-menu">
          <nav class="nav-links" aria-label="主导航">
            ${isAdmin ? adminLinks : studentLinks}
          </nav>
          <div class="nav-user">
            <span class="nav-username" title="${escapeHtml(user?.username || '')}">${escapeHtml(displayName)}</span>
            <button class="icon-btn nav-profile" id="profile-btn" type="button">个人中心</button>
            <button class="icon-btn" id="logout-btn" type="button">退出</button>
          </div>
        </div>
      </div>
    </header>
  `;

  const nav = document.getElementById('site-nav');
  const toggle = document.getElementById('nav-toggle');
  const closeMenu = () => {
    nav?.classList.remove('menu-open');
    toggle?.setAttribute('aria-expanded', 'false');
  };

  document.getElementById('logout-btn')?.addEventListener('click', logout);
  toggle?.addEventListener('click', () => {
    const open = nav?.classList.toggle('menu-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.getElementById('profile-btn')?.addEventListener('click', () => {
    closeMenu();
    import('./profile.js').then((module) => module.openProfile());
  });
}

export function renderFooter() {
  const root = document.getElementById('footer-root');
  if (!root) return;
  const user = getUser();
  const isAdmin = user?.role === 'admin';
  const homeHref = isAdmin ? '/admin.html' : '/index.html';
  const links = isAdmin
    ? '<a href="/admin.html">管理后台</a>'
    : `
      <a href="/index.html">练习</a>
      <a href="/mybank.html">我的题库</a>
      <a href="/wrongbook.html">错题本</a>
      <a href="/stats.html">学情</a>
    `;
  root.innerHTML = `
    <footer class="site-footer">
      <div class="shell">
        <div class="footer-top">
          <div>
            <a class="wordmark" href="${homeHref}">学习TONG<span>.</span></a>
            <p class="footer-note">在线刷题与错题本。</p>
          </div>
          <div class="footer-links">
            ${links}
          </div>
        </div>
        <div class="footer-bottom">
          <span>本地运行</span>
          <span>学习TONG / 2026</span>
        </div>
      </div>
    </footer>
  `;
}

let toastTimer = null;
export function toast(message, type = '') {
  let element = document.querySelector('.toast');
  if (!element) {
    element = document.createElement('div');
    element.className = 'toast';
    document.body.appendChild(element);
  }
  element.textContent = message;
  element.classList.toggle('toast--error', type === 'error');
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 2800);
}

export function openModal({ title, body = '', footer = '', wide = false, onClose } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open';
  backdrop.innerHTML = `
    <div class="modal ${wide ? 'modal--wide' : ''}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-head">
        <h3>${escapeHtml(title)}</h3>
        <button class="icon-btn" type="button" data-close>关闭</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>
  `;
  document.body.appendChild(backdrop);

  const close = () => {
    backdrop.remove();
    onClose?.();
  };
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop || event.target.closest('[data-close]')) close();
  });
  const onKey = (event) => {
    if (event.key === 'Escape') {
      close();
      document.removeEventListener('keydown', onKey);
    }
  };
  document.addEventListener('keydown', onKey);

  return { element: backdrop.querySelector('.modal'), close };
}

export function confirmAction(message, { confirmText = '确认', cancelText = '取消', danger = true } = {}) {
  return new Promise((resolve) => {
    const modal = openModal({
      title: '请确认',
      body: `<p style="margin:0;color:var(--ink-2);">${escapeHtml(message)}</p>`,
      footer: `
        <button class="btn btn-secondary btn-sm" type="button" data-cancel>${escapeHtml(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" type="button" data-confirm>${escapeHtml(confirmText)}</button>
      `,
      onClose: () => resolve(false),
    });
    modal.element.querySelector('[data-cancel]')?.addEventListener('click', () => {
      resolve(false);
      modal.close();
    });
    modal.element.querySelector('[data-confirm]')?.addEventListener('click', () => {
      resolve(true);
      modal.close();
    });
  });
}

export function setBusy(button, busy, text = '处理中…') {
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.textContent = text;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

function renderMarkdownInline(value) {
  const codeSegments = [];
  const source = String(value ?? '').replace(/`([^`\n]+)`/g, (_, code) => {
    const token = `\u0000${codeSegments.length}\u0000`;
    codeSegments.push(code);
    return token;
  });

  const links = [];
  let html = escapeHtml(source);
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    const token = `\u0001${links.length}\u0001`;
    links.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    return token;
  });
  html = html
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/\u0001(\d+)\u0001/g, (_, index) => links[Number(index)] || '')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => `<code>${escapeHtml(codeSegments[Number(index)] || '')}</code>`);
  return html;
}

export function renderMarkdown(content) {
  const lines = String(content ?? '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let paragraph = [];
  let listType = null;
  let inCode = false;
  let codeLines = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    output.push(`<p>${paragraph.map(renderMarkdownInline).join('<br>')}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (!listType) return;
    output.push(`</${listType}>`);
    listType = null;
  };
  const closeCode = () => {
    output.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
    inCode = false;
    codeLines = [];
  };

  for (const line of lines) {
    const fence = line.match(/^\s*```[\w-]*\s*$/);
    if (fence) {
      if (inCode) closeCode();
      else {
        flushParagraph();
        closeList();
        inCode = true;
        codeLines = [];
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      closeList();
      continue;
    }

    const heading = line.match(/^\s*(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length;
      output.push(`<h${level}>${renderMarkdownInline(heading[2])}</h${level}>`);
      continue;
    }

    const unordered = line.match(/^\s*[-+*]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph();
      const nextType = unordered ? 'ul' : 'ol';
      if (listType !== nextType) {
        closeList();
        output.push(`<${nextType}>`);
        listType = nextType;
      }
      output.push(`<li>${renderMarkdownInline((unordered || ordered)[1])}</li>`);
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      closeList();
      output.push(`<blockquote>${renderMarkdownInline(quote[1])}</blockquote>`);
      continue;
    }

    closeList();
    paragraph.push(line.trim());
  }

  if (inCode) closeCode();
  flushParagraph();
  closeList();
  return `<div class="markdown-body">${output.join('')}</div>`;
}

export function renderAiContent(content) {
  if (!content) return '';
  let data = null;
  try {
    data = JSON.parse(content);
  } catch {
    return `<div class="ai-plain">${escapeHtml(content)}</div>`;
  }
  if (!data || typeof data !== 'object') {
    return `<div class="ai-plain">${escapeHtml(content)}</div>`;
  }
  const sections = [
    ['一句话结论', data.summary],
    ['正确项为什么对', data.whyCorrect],
    ['干扰项分析', data.whyWrong],
    ['知识点', Array.isArray(data.knowledgePoints) ? data.knowledgePoints.join('、') : data.knowledgePoints],
    ['记忆提示', data.mnemonic],
  ].filter(([, value]) => value);

  if (!sections.length) return `<div class="ai-plain">${escapeHtml(content)}</div>`;
  return `
    <div class="ai-content">
      ${sections
        .map(
          ([title, value]) => `
            <section>
              <h4>${escapeHtml(title)}</h4>
              <p>${escapeHtml(value)}</p>
            </section>`,
        )
        .join('')}
    </div>
  `;
}

export function optionText(question, key) {
  const option = (question.options || []).find((item) => item.key === key);
  return option ? option.text : '';
}

/* ==== 表单增强组件 ==== */

const FLOAT_TYPES = new Set(['text', 'password', 'email', 'search', 'url', 'tel']);

export function enhanceFloatingLabels(root = document) {
  root.querySelectorAll('.field').forEach((field) => {
    if (field.querySelector('.float-control')) return;
    const label = Array.from(field.children).find((element) => element.tagName === 'LABEL');
    const control = Array.from(field.children).find(
      (element) =>
        element.matches?.('input.input, input:not([type])') ||
        element.classList?.contains('input') ||
        element.classList?.contains('pw-wrap'),
    );
    if (!label || !control) return;
    const input = control.matches('input') ? control : control.querySelector('input');
    if (!input || input.disabled) return;
    const type = String(input.type || 'text').toLowerCase();
    if (!FLOAT_TYPES.has(type)) return;
    if (!input.placeholder) input.placeholder = ' ';

    const wrap = document.createElement('div');
    wrap.className = 'float-control';
    field.insertBefore(wrap, label);
    wrap.appendChild(label);
    if (control.parentElement === field) wrap.appendChild(control);

    const sync = () => {
      wrap.classList.toggle('is-filled', Boolean(input.value));
      wrap.classList.toggle('is-focused', document.activeElement === input);
    };
    input.addEventListener('input', sync);
    input.addEventListener('focus', sync);
    input.addEventListener('blur', sync);
    sync();
  });
}

export function setFieldError(input, message = '') {
  const field = input?.closest('.field');
  if (!field) return;
  let element = field.querySelector(':scope > .field-error');
  if (!element) {
    element = document.createElement('p');
    element.className = 'field-error';
    element.setAttribute('role', 'alert');
    field.appendChild(element);
  }
  element.textContent = message;
  input.classList.toggle('is-invalid', Boolean(message));
}

export function attachPasswordToggle(input) {
  if (!input || input.dataset.pwToggle === '1') return;
  input.dataset.pwToggle = '1';
  const wrap = document.createElement('span');
  wrap.className = 'pw-wrap';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pw-toggle';
  button.textContent = '显示';
  button.setAttribute('aria-label', '显示密码');
  wrap.appendChild(button);

  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? '隐藏' : '显示';
    button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    button.setAttribute('aria-pressed', String(show));
    input.focus();
  });
}

const STRENGTH_LABELS = ['未输入', '弱', '较弱', '较强', '强'];

export function attachPasswordStrength(input) {
  const field = input?.closest('.field');
  if (!field || field.querySelector('.pw-meter')) return;
  const meter = document.createElement('div');
  meter.className = 'pw-meter';
  meter.dataset.level = '0';
  meter.innerHTML = '<i></i><i></i><i></i><i></i>';
  const help = document.createElement('p');
  help.className = 'field-help';
  help.textContent = '密码强度：未输入';
  field.appendChild(meter);
  field.appendChild(help);

  const update = () => {
    const value = input.value;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
      pattern.test(value),
    ).length;
    let level = 0;
    if (value) {
      level = 1;
      if (value.length >= 9) level += 1;
      if (classes >= 2) level += 1;
      if (value.length >= 12 && classes >= 3) level += 1;
      if (value.length < 9 || classes < 2) level = Math.min(level, 2);
    }
    meter.dataset.level = String(level);
    help.textContent = `密码强度：${STRENGTH_LABELS[level]}`;
  };
  input.addEventListener('input', update);
  update();
}

export function attachAutocomplete(input, getOptions) {
  if (!input || input.dataset.autocomplete === '1') return;
  input.dataset.autocomplete = '1';
  input.removeAttribute('list');
  let host = input.closest('.float-control') || input.closest('.field');
  if (!host) {
    host = document.createElement('div');
    host.className = 'autocomplete-host';
    input.parentNode.insertBefore(host, input);
    host.appendChild(input);
  }
  host.classList.add('autocomplete-host');
  const panel = document.createElement('div');
  panel.className = 'autocomplete-panel';
  panel.hidden = true;
  host.appendChild(panel);

  let items = [];
  let active = -1;

  const close = () => {
    panel.hidden = true;
    panel.innerHTML = '';
    items = [];
    active = -1;
  };

  const render = () => {
    const keyword = input.value.trim().toLowerCase();
    const options = (getOptions() || []).filter(
      (option) => typeof option === 'string' && option && (!keyword || option.toLowerCase().includes(keyword)),
    );
    items = options.slice(0, 8);
    if (!items.length) {
      close();
      return;
    }
    panel.innerHTML = items
      .map((item, index) => `<div class="autocomplete-item${index === active ? ' is-active' : ''}" data-index="${index}">${escapeHtml(item)}</div>`)
      .join('');
    panel.hidden = false;
  };

  const choose = (value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close();
  };

  input.addEventListener('input', () => {
    active = -1;
    render();
  });
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (event) => {
    if (panel.hidden) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      active = Math.min(active + 1, items.length - 1);
      render();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      active = Math.max(active - 1, 0);
      render();
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(items[active]);
    } else if (event.key === 'Escape') {
      close();
    }
  });
  panel.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const item = event.target.closest('[data-index]');
    if (item) choose(items[Number(item.dataset.index)]);
  });
}

export function bindFileDrop({ zone, input, accept = [], maxMB = 10, onSelect, onReject }) {
  if (!zone || !input) return;
  const validate = (file) => {
    const ext = `.${String(file.name.split('.').pop() || '').toLowerCase()}`;
    if (accept.length && !accept.includes(ext)) return `仅支持 ${accept.join('、')} 格式`;
    if (file.size > maxMB * 1024 * 1024) return `文件不能超过 ${maxMB}MB`;
    return '';
  };
  const handle = (file) => {
    if (!file) return;
    const error = validate(file);
    if (error) {
      onReject?.(error);
      return;
    }
    onSelect?.(file);
  };

  zone.addEventListener('click', (event) => {
    if (event.target.closest('.dropzone-remove')) return;
    input.click();
  });
  zone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', () => {
    handle(input.files?.[0] || null);
    input.value = '';
  });
  ['dragenter', 'dragover'].forEach((type) => {
    zone.addEventListener(type, (event) => {
      event.preventDefault();
      zone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'dragend', 'drop'].forEach((type) => {
    zone.addEventListener(type, () => zone.classList.remove('is-dragover'));
  });
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    handle(event.dataTransfer?.files?.[0] || null);
  });
}
