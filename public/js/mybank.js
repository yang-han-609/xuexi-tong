import { api, requireLogin, uploadWithProgress } from './api.js';
import {
  attachAutocomplete,
  bindFileDrop,
  confirmAction,
  enhanceFloatingLabels,
  escapeHtml,
  formatDate,
  formatType,
  renderFooter,
  renderNav,
  toast,
} from './common.js';
import { openQuestionForm } from './question-form.js';

const state = {
  items: [],
  categories: [],
  favorites: [],
  status: 'all',
  category: '',
  search: '',
  selected: new Set(),
};

const SOURCE_LABELS = { manual: '手动', import: '文档', ai: 'AI', promoted: '收录' };
const STATUS_LABELS = { draft: '草稿', published: '已上架', hidden: '已下架', disabled: '已禁用' };

function filteredItems() {
  const keyword = state.search.trim().toLowerCase();
  if (state.status === 'favorite') {
    return state.favorites.filter((item) => {
      if (state.category && item.category !== state.category) return false;
      if (keyword && !item.stem.toLowerCase().includes(keyword)) return false;
      return true;
    });
  }
  return state.items.filter((item) => {
    if (state.status !== 'all' && item.status !== state.status) return false;
    if (state.category && item.category !== state.category) return false;
    if (keyword && !item.stem.toLowerCase().includes(keyword)) return false;
    return true;
  });
}

function renderStats() {
  const total = state.items.length;
  const published = state.items.filter((item) => item.status === 'published').length;
  const rest = total - published;
  document.getElementById('bank-stats').innerHTML = `
    <div class="stat"><strong>${total}</strong><span>全部题目</span></div>
    <div class="stat"><strong>${published}</strong><span>已上架</span></div>
    <div class="stat"><strong>${rest}</strong><span>草稿 / 下架</span></div>
    <div class="stat"><strong>5</strong><span>今日导入上限</span></div>
  `;
}

function renderCategories() {
  const select = document.getElementById('bank-category');
  const source = state.status === 'favorite' ? state.favorites : state.items;
  const categories = [...new Set(source.map((item) => item.category).filter(Boolean))];
  const current = state.category;
  select.innerHTML = `<option value="">全部分类</option>${categories
    .map((category) => `<option value="${escapeHtml(category)}" ${category === current ? 'selected' : ''}>${escapeHtml(category)}</option>`)
    .join('')}`;
  document.getElementById('bank-category-options').innerHTML = categories
    .map((category) => `<option value="${escapeHtml(category)}"></option>`)
    .join('');
}

function renderTable() {
  const body = document.getElementById('bank-body');
  const favoriteView = state.status === 'favorite';
  document.querySelector('.table-wrap')?.classList.toggle('is-favorites', favoriteView);

  if (favoriteView) {
    if (!state.favorites.length) {
      body.innerHTML = '<tr><td colspan="8"><div class="empty"><strong>还没有收藏题目</strong>在练习或结果页点「☆ 收藏」就能在这里复习。</div></td></tr>';
      renderSelection();
      return;
    }
    const favoriteItems = filteredItems();
    if (!favoriteItems.length) {
      body.innerHTML = '<tr><td colspan="8"><div class="empty"><strong>这个筛选下没有收藏题</strong>换一个条件试试。</div></td></tr>';
      renderSelection();
      return;
    }
    body.innerHTML = favoriteItems
      .map(
        (item) => `
          <tr>
            <td class="bank-select"></td>
            <td class="muted">Q${String(item.id).padStart(3, '0')}</td>
            <td class="stem-cell bank-stem">
              ${escapeHtml(item.stem)}
              ${item.available ? '' : '<div class="tiny">已下架或不可用，暂不能练习</div>'}
            </td>
            <td>收藏</td>
            <td>${escapeHtml(item.category || '未分类')}</td>
            <td><span class="tag ${item.available ? 'tag--ink' : ''}">${item.available ? '可练习' : '不可用'}</span></td>
            <td class="muted">${escapeHtml(formatDate(item.favoritedAt))}</td>
            <td class="actions">
              <div class="bank-actions">
                <button class="btn btn-ghost btn-sm" type="button" data-unfavorite="${item.id}">取消收藏</button>
              </div>
            </td>
          </tr>
        `,
      )
      .join('');
    renderSelection();
    return;
  }

  const items = filteredItems();
  if (!state.items.length) {
    body.innerHTML = '<tr><td colspan="8"><div class="empty"><strong>我的题库还空着</strong>新增一道题，或导入一份文档。</div></td></tr>';
    renderSelection();
    return;
  }
  if (!items.length) {
    body.innerHTML = '<tr><td colspan="8"><div class="empty"><strong>这个筛选下没有题</strong>换一个条件试试。</div></td></tr>';
    renderSelection();
    return;
  }

  body.innerHTML = items
    .map(
      (item) => `
        <tr class="${state.selected.has(item.id) ? 'is-selected' : ''}">
          <td class="bank-select"><input type="checkbox" data-select="${item.id}" aria-label="选择题 ${item.id}" ${state.selected.has(item.id) ? 'checked' : ''}></td>
          <td class="muted">M${String(item.id).padStart(3, '0')}</td>
          <td class="stem-cell bank-stem">
            ${escapeHtml(item.stem)}
            ${item.aiGenerated ? '<div class="tiny">AI 生成 · 待复核</div>' : ''}
          </td>
          <td>${SOURCE_LABELS[item.source] || item.source}</td>
          <td>${escapeHtml(item.category)}</td>
          <td><span class="tag ${item.status === 'published' ? 'tag--ink' : ''}">${STATUS_LABELS[item.status] || item.status}</span></td>
          <td class="muted">${escapeHtml(formatDate(item.updatedAt))}</td>
          <td class="actions">
            <div class="bank-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-edit="${item.id}">编辑</button>
              <button class="btn btn-ghost btn-sm" type="button" data-toggle="${item.id}">
                ${item.status === 'published' ? '下架' : '上架'}
              </button>
              <button class="btn btn-ghost btn-sm" type="button" data-delete="${item.id}">删除</button>
            </div>
          </td>
        </tr>
      `,
    )
    .join('');
  renderSelection();
}

function renderSelection() {
  if (state.status === 'favorite') {
    document.getElementById('bank-batch').hidden = true;
    return;
  }
  const visible = filteredItems();
  const visibleSelected = visible.filter((item) => state.selected.has(item.id)).length;
  const all = document.getElementById('bank-all');
  all.checked = visible.length > 0 && visibleSelected === visible.length;
  all.indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
  document.getElementById('bank-selected-count').textContent = String(state.selected.size);
  document.getElementById('bank-batch').hidden = state.selected.size === 0;
}

function render() {
  renderStats();
  renderCategories();
  renderTable();
  const chip = document.querySelector('[data-status="favorite"]');
  if (chip) chip.textContent = `收藏 ${state.favorites.length}`;
}

function findItem(id) {
  return state.items.find((item) => String(item.id) === String(id));
}

async function load() {
  const [data, categories, favorites] = await Promise.all([
    api('/api/my/questions'),
    api('/api/my/questions/categories'),
    api('/api/favorites'),
  ]);
  state.items = data.items;
  state.categories = categories.items;
  state.favorites = favorites.items;
  state.selected.clear();
  render();
}

function currentCategories() {
  return state.categories.map((item) => item.category).filter(Boolean);
}

function openCreate() {
  openQuestionForm({
    title: '新增题目',
    categories: state.categories.map((item) => item.category),
    onSubmit: async (payload) => {
      await api('/api/my/questions', { method: 'POST', body: payload });
      toast('题目已加入我的题库');
      await load();
    },
  });
}

function openEdit(item) {
  openQuestionForm({
    title: '编辑题目',
    initial: item,
    categories: state.categories.map((category) => category.category),
    onSubmit: async (payload) => {
      await api(`/api/my/questions/${item.id}`, { method: 'PUT', body: payload });
      toast('已保存');
      await load();
    },
  });
}

async function toggleStatus(item) {
  const next = item.status === 'published' ? 'hidden' : 'published';
  try {
    await api(`/api/my/questions/${item.id}/status`, { method: 'PATCH', body: { status: next } });
    toast(next === 'published' ? '已上架' : '已下架');
    await load();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function remove(item) {
  const ok = await confirmAction(
    '删除后不可恢复：这道题的作答记录、错题本条目和 AI 讲解会一并删除，学情数据会立即更新。',
    { confirmText: '彻底删除' },
  );
  if (!ok) return;
  try {
    const result = await api(`/api/my/questions/${item.id}`, { method: 'DELETE' });
    const removed = result.removed || {};
    toast(
      `已删除题目${removed.answers ? `，同时清理 ${removed.answers} 条作答记录` : ''}${removed.wrongs ? `、${removed.wrongs} 条错题记录` : ''}`,
    );
    await load();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function removeFavorite(id) {
  try {
    await api(`/api/favorites/${id}`, { method: 'DELETE' });
    toast('已取消收藏');
    await load();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function runBatchAction(action) {
  const ids = [...state.selected];
  if (!ids.length) return;

  const body = { ids, action };
  if (action === 'category') {
    body.category = document.getElementById('bank-batch-category').value.trim();
    if (!body.category) {
      toast('请输入或选择统一分类', 'error');
      return;
    }
  }
  if (action === 'published' || action === 'hidden') {
    body.action = 'status';
    body.status = action;
  }
  if (action === 'delete') {
    const ok = await confirmAction(
      `确定彻底删除选中的 ${ids.length} 道题？相关作答记录、错题本条目和 AI 讲解会一并删除，且无法恢复。`,
      { confirmText: '彻底删除' },
    );
    if (!ok) return;
  }

  const buttons = document.querySelectorAll('[data-batch]');
  buttons.forEach((button) => {
    button.disabled = true;
  });
  try {
    const result = await api('/api/my/questions/batch', { method: 'POST', body });
    if (action === 'category') toast(`已将 ${result.updated} 道题归入「${body.category}」`);
    else if (body.action === 'status') toast(`已${body.status === 'published' ? '上架' : '下架'} ${result.updated} 道题`);
    else
      toast(
        `已删除 ${result.deleted} 道题${result.removedAnswers ? `，清理 ${result.removedAnswers} 条作答记录` : ''}${result.removedWrongs ? `、${result.removedWrongs} 条错题记录` : ''}`,
      );
    await load();
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    buttons.forEach((button) => {
      button.disabled = false;
    });
  }
}

function bindEvents() {
  document.getElementById('add-btn')?.addEventListener('click', openCreate);

  document.getElementById('practice-btn')?.addEventListener('click', () => {
    const published = state.items.filter((item) => item.status === 'published').length;
    if (!published) {
      toast('还没有已上架的私有题');
      return;
    }
    location.href = `/practice.html?mode=mine&count=${Math.min(20, published)}`;
  });

  document.getElementById('favorite-practice-btn')?.addEventListener('click', () => {
    const available = state.favorites.filter((item) => item.available).length;
    if (!available) {
      toast('还没有可练习的收藏题');
      return;
    }
    location.href = `/practice.html?mode=favorite&count=${Math.min(20, available)}`;
  });

  document.getElementById('bank-filters')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-status]');
    if (!button) return;
    state.status = button.dataset.status;
    state.selected.clear();
    document.querySelectorAll('[data-status]').forEach((item) => item.classList.toggle('is-active', item === button));
    renderCategories();
    renderTable();
  });

  document.getElementById('bank-category')?.addEventListener('change', (event) => {
    state.category = event.target.value;
    state.selected.clear();
    renderTable();
  });

  let searchTimer = null;
  document.getElementById('bank-search')?.addEventListener('input', (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = event.target.value;
      state.selected.clear();
      renderTable();
    }, 180);
  });

  document.getElementById('bank-all')?.addEventListener('change', (event) => {
    filteredItems().forEach((item) => {
      if (event.target.checked) state.selected.add(item.id);
      else state.selected.delete(item.id);
    });
    renderTable();
  });

  document.getElementById('bank-batch')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-batch]');
    if (button) runBatchAction(button.dataset.batch);
  });

  document.getElementById('bank-body')?.addEventListener('change', (event) => {
    const input = event.target.closest('[data-select]');
    if (!input) return;
    const id = Number(input.dataset.select);
    if (input.checked) state.selected.add(id);
    else state.selected.delete(id);
    renderSelection();
    input.closest('tr')?.classList.toggle('is-selected', input.checked);
  });

  document.getElementById('bank-body')?.addEventListener('click', (event) => {
    const unfavorite = event.target.closest('[data-unfavorite]');
    if (unfavorite) {
      removeFavorite(Number(unfavorite.dataset.unfavorite));
      return;
    }
    const edit = event.target.closest('[data-edit]');
    if (edit) {
      const item = findItem(edit.dataset.edit);
      if (item) openEdit(item);
      return;
    }
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      const item = findItem(toggle.dataset.toggle);
      if (item) toggleStatus(item);
      return;
    }
    const removeButton = event.target.closest('[data-delete]');
    if (removeButton) {
      const item = findItem(removeButton.dataset.delete);
      if (item) remove(item);
    }
  });

  document.getElementById('import-btn')?.addEventListener('click', openImportDrawer);
}

function openImportDrawer() {
  const root = document.createElement('div');
  root.innerHTML = `
    <div class="drawer-backdrop" data-close></div>
    <aside class="drawer" aria-label="导入文档">
      <div class="drawer-head">
        <div>
          <div class="issue">文档导入</div>
          <h3>上传题库文档</h3>
        </div>
        <button class="icon-btn" type="button" data-close>关闭</button>
      </div>
      <div class="drawer-body">
        <div class="import-step">
          <h4>1 选择文件</h4>
          <div class="dropzone" id="imp-drop" role="button" tabindex="0" aria-label="选择或拖拽文件">
            <p class="dropzone-title">拖拽文件到此处，或<span class="dropzone-link">点击选择</span></p>
            <p class="dropzone-hint">支持 .docx、文字版 .pdf、.txt、.md、.json；单个文件最大 10MB</p>
            <div class="dropzone-file" id="imp-file-card" hidden>
              <div class="dropzone-file-main">
                <strong id="imp-file-name"></strong>
                <span id="imp-file-meta"></span>
              </div>
              <button class="dropzone-remove" type="button" id="imp-file-remove" aria-label="移除已选文件">×</button>
              <div class="progress dropzone-progress" id="imp-file-progress" hidden><i style="--w:0%"></i></div>
            </div>
            <input id="imp-file" type="file" accept=".docx,.pdf,.txt,.md,.json" hidden>
          </div>
        </div>

        <div class="import-step">
          <h4>2 解析方式</h4>
          <label class="answer-check" style="display:flex;margin-bottom:8px;">
            <input type="radio" name="imp-mode" value="ai" checked>
            AI 解析（格式不固定时推荐）
          </label>
          <label class="answer-check" style="display:flex;">
            <input type="radio" name="imp-mode" value="rule">
            规则解析（题号 / 选项 / 答案格式较固定）
          </label>
          <p class="hint mt-8">未配置 AI 模型时会自动退回规则解析。</p>
        </div>

        <div class="import-step">
          <h4>3 统一分类（选填）</h4>
          <input class="input" id="imp-category" placeholder="输入或选择已有分类" maxlength="40">
          <p class="hint mt-8">填写后，本次勾选导入的题全部使用此分类；留空则保留每道题解析出的分类。</p>
        </div>

        <div class="import-step">
          <h4>4 解析与确认</h4>
          <button class="btn btn-primary" type="button" id="imp-start" disabled>开始解析</button>
          <div class="import-progress hidden" id="imp-progress">
            <span id="imp-progress-text">正在解析…</span>
            <div class="progress"><i style="--w:30%"></i></div>
          </div>
        </div>

        <div id="imp-preview"></div>
      </div>
      <div class="drawer-foot">
        <div class="import-actions">
          <span class="tiny" id="imp-count">解析后在这里预览</span>
          <button class="btn btn-primary" type="button" id="imp-confirm" disabled>确认导入</button>
        </div>
      </div>
    </aside>
  `;
  document.body.appendChild(root);

  const drawer = root.querySelector('.drawer');
  const backdrop = root.querySelector('.drawer-backdrop');
  const fileInput = root.querySelector('#imp-file');
  const dropZone = root.querySelector('#imp-drop');
  const fileCard = root.querySelector('#imp-file-card');
  const fileName = root.querySelector('#imp-file-name');
  const fileMeta = root.querySelector('#imp-file-meta');
  const fileRemove = root.querySelector('#imp-file-remove');
  const fileProgress = root.querySelector('#imp-file-progress');
  const start = root.querySelector('#imp-start');
  const progress = root.querySelector('#imp-progress');
  const progressText = root.querySelector('#imp-progress-text');
  const preview = root.querySelector('#imp-preview');
  const count = root.querySelector('#imp-count');
  const confirm = root.querySelector('#imp-confirm');
  const categoryInput = root.querySelector('#imp-category');

  let file = null;
  let jobId = null;
  let drafts = [];
  let failed = [];
  let warnings = [];
  let selected = new Set();

  enhanceFloatingLabels(root);
  attachAutocomplete(categoryInput, () => currentCategories());

  const setFile = (nextFile) => {
    file = nextFile;
    if (!nextFile) {
      fileCard.hidden = true;
      fileInput.value = '';
      start.disabled = true;
      fileProgress.hidden = true;
      return;
    }
    fileName.textContent = nextFile.name;
    fileMeta.textContent = `${(nextFile.size / 1024).toFixed(0)} KB`;
    fileCard.hidden = false;
    fileProgress.hidden = true;
    fileProgress.firstElementChild.style.setProperty('--w', '0%');
    start.disabled = false;
  };

  bindFileDrop({
    zone: dropZone,
    input: fileInput,
    accept: ['.docx', '.pdf', '.txt', '.md', '.json'],
    maxMB: 10,
    onSelect: setFile,
    onReject: (message) => toast(message, 'error'),
  });

  fileRemove.addEventListener('click', (event) => {
    event.stopPropagation();
    setFile(null);
    preview.innerHTML = '';
    count.textContent = '解析后在这里预览';
    confirm.disabled = true;
    start.textContent = '开始解析';
  });

  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event) => {
    if (event.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  root.querySelectorAll('[data-close]').forEach((item) => item.addEventListener('click', close));

  function renderPreview() {
    if (!drafts.length && !failed.length) {
      preview.innerHTML = '';
      confirm.disabled = true;
      count.textContent = '没有解析到题目';
      return;
    }

    const unifiedCategory = categoryInput.value.trim();
    preview.innerHTML = `
      ${warnings.length ? `<div class="import-warning">${warnings.map(escapeHtml).join('<br>')}</div>` : ''}
      ${failed.length ? `<div class="import-warning">有 ${failed.length} 条未通过，需修改后可手工新增或重新导入。</div>` : ''}
      <div class="import-preview">
        <div class="import-preview-head">
          <label class="answer-check"><input type="checkbox" id="imp-all" ${selected.size === drafts.length && drafts.length ? 'checked' : ''}>全选通过项</label>
          <span>通过 ${drafts.length} 条 · 失败 ${failed.length} 条</span>
        </div>
        ${drafts
          .map(
            (draft, index) => `
              <div class="import-row" data-draft="${index}">
                <input type="checkbox" data-select="${index}" ${selected.has(index) ? 'checked' : ''}>
                <div>
                  <div class="stem">${escapeHtml(draft.stem)}</div>
                  <div>${formatType(draft.type)} · ${escapeHtml(unifiedCategory || draft.category || '未分类')}</div>
                </div>
                <span class="category">${escapeHtml(unifiedCategory || draft.category || '')}</span>
                <span>${draft.source === 'ai' ? 'AI' : '规则'}</span>
                <button type="button" class="row-action" data-edit-draft="${index}">编辑</button>
              </div>
            `,
          )
          .join('')}
        ${failed
          .map(
            (item) => `
              <div class="import-row is-failed">
                <span></span>
                <div>
                  <div class="stem">${escapeHtml(item.stem || '未识别条目')}</div>
                  <div class="reason">${escapeHtml((item.errors || []).join('；'))}</div>
                </div>
                <span></span><span></span><span></span>
              </div>
            `,
          )
          .join('')}
      </div>
    `;

    preview.querySelector('#imp-all')?.addEventListener('change', (event) => {
      selected = event.target.checked ? new Set(drafts.map((_, index) => index)) : new Set();
      renderPreview();
    });

    preview.querySelectorAll('[data-select]').forEach((input) => {
      input.addEventListener('change', () => {
        const index = Number(input.dataset.select);
        if (input.checked) selected.add(index);
        else selected.delete(index);
        count.textContent = `已选 ${selected.size} / ${drafts.length} 条`;
        confirm.disabled = selected.size === 0;
        const all = preview.querySelector('#imp-all');
        if (all) all.checked = selected.size === drafts.length && drafts.length > 0;
      });
    });

    preview.querySelectorAll('[data-edit-draft]').forEach((button) => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.editDraft);
        openQuestionForm({
          title: '编辑导入草稿',
          initial: drafts[index],
          categories: drafts.map((draft) => draft.category).filter(Boolean),
          onSubmit: async (payload) => {
            drafts[index] = { ...drafts[index], ...payload };
            renderPreview();
          },
        });
      });
    });

    count.textContent = `已选 ${selected.size} / ${drafts.length} 条`;
    confirm.disabled = selected.size === 0;
  }

  categoryInput.addEventListener('change', () => {
    if (drafts.length || failed.length) renderPreview();
  });

  start.addEventListener('click', async () => {
    if (!file) return;
    const mode = root.querySelector('input[name="imp-mode"]:checked')?.value || 'rule';
    const formData = new FormData();
    formData.append('file', file);
    formData.append('parseMode', mode);

    start.disabled = true;
    start.textContent = '解析中…';
    progress.classList.remove('hidden');
    progressText.textContent =
      mode === 'ai' ? '正在提取文本并请求 AI 解析…' : '正在提取文本并规则解析…';
    preview.innerHTML = '';
    warnings = [];
    fileProgress.hidden = false;
    fileProgress.firstElementChild.style.setProperty('--w', '0%');

    try {
      const data = await uploadWithProgress('/api/my/import', formData, (ratio) => {
        fileProgress.firstElementChild.style.setProperty(
          '--w',
          `${Math.round(Math.min(ratio, 1) * 100)}%`,
        );
      });
      fileProgress.firstElementChild.style.setProperty('--w', '100%');
      jobId = data.job.id;
      drafts = data.drafts || [];
      failed = data.failed || [];
      warnings = data.warnings || [];
      selected = new Set(drafts.map((_, index) => index));
      progress.classList.add('hidden');
      start.textContent = '重新解析';
      renderPreview();
      if (!drafts.length) toast('没有识别到可导入的题目');
    } catch (error) {
      progress.classList.add('hidden');
      fileProgress.hidden = true;
      start.disabled = false;
      start.textContent = '开始解析';
      preview.innerHTML = `<div class="import-warning">${escapeHtml(error.message)}</div>`;
    }
  });

  confirm.addEventListener('click', async () => {
    if (!jobId || !selected.size) return;
    confirm.disabled = true;
    confirm.textContent = '导入中…';
    try {
      const result = await api(`/api/my/import/${jobId}/confirm`, {
        method: 'POST',
        body: { indexes: [...selected], questions: drafts, category: categoryInput.value.trim() },
      });
      toast(`已导入 ${result.imported} 道题${result.skipped.length ? `，跳过 ${result.skipped.length} 道` : ''}`);
      close();
      await load();
    } catch (error) {
      toast(error.message, 'error');
      confirm.disabled = false;
      confirm.textContent = '确认导入';
    }
  });

  requestAnimationFrame(() => drawer.classList.add('open'));
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }
  renderNav('mybank');
  renderFooter();
  bindEvents();

  try {
    await load();
  } catch (error) {
    document.getElementById('bank-body').innerHTML = `<tr><td colspan="8"><div class="empty"><strong>读取失败</strong>${escapeHtml(error.message)}</div></td></tr>`;
  }
}

init();
