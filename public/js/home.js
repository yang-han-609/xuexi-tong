import { api, requireLogin } from './api.js';
import {
  escapeHtml,
  formatDate,
  formatMode,
  formatPercent,
  openModal,
  renderFooter,
  renderNav,
  toast,
} from './common.js';

const state = {
  stats: null,
  categories: [],
  myCount: 0,
  today: null,
  selected: new Set(),
  checked: false,
};

function renderStats() {
  const element = document.getElementById('stat-strip');
  if (!element || !state.stats) return;
  const totals = state.stats.totals;
  element.innerHTML = `
    <div class="stat"><strong>${totals.total}</strong><span>累计答题</span></div>
    <div class="stat"><strong>${formatPercent(totals.rate)}</strong><span>总正确率</span></div>
    <div class="stat"><strong>${totals.unmastered}</strong><span>未掌握错题</span></div>
    <div class="stat"><strong>${totals.sessionCount}</strong><span>已完成练习</span></div>
  `;
}

function renderCategories() {
  const element = document.getElementById('category-list');
  if (!element) return;
  if (!state.categories.length) {
    element.innerHTML = '<div class="empty"><strong>题库还是空的</strong>先让管理员导入题目，或去我的题库添加。</div>';
    return;
  }
  element.innerHTML = state.categories
    .map(
      (item) => `
        <button class="category-item" type="button" data-category="${escapeHtml(item.category)}">
          <strong>${escapeHtml(item.category)}</strong>
          <span>${item.count} 题</span>
        </button>
      `,
    )
    .join('');

  element.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => openStartDialog({ mode: 'category', category: button.dataset.category }));
  });
}

function renderBank() {
  const meta = document.getElementById('bank-meta');
  if (meta) {
    meta.textContent = state.myCount
      ? `已有 ${state.myCount} 道私有题，可导入文档或手工新增。`
      : '还没有私有题。导入一份 Word 或文字版 PDF，就能开始。';
  }
}

function renderRecent(items) {
  const element = document.getElementById('recent-list');
  if (!element) return;
  if (!items.length) {
    element.innerHTML = '<div class="empty"><strong>还没有练习记录</strong>开始第一组题，结果会出现在这里。</div>';
    return;
  }
  element.innerHTML = items
    .slice(0, 5)
    .map(
      (item) => `
        <div class="recent-row">
          <a href="/result.html?session=${item.id}">${escapeHtml(formatMode(item.mode))}${item.category ? ` · ${escapeHtml(item.category)}` : ''}</a>
          <span class="recent-date muted">${escapeHtml(formatDate(item.startedAt))}</span>
          <span class="score">${item.correctCount}/${item.total}</span>
          <span class="muted">${formatPercent(item.correctRate)}</span>
        </div>
      `,
    )
    .join('');
}

function renderRecommendations(data) {
  const root = document.getElementById('recommend-list');
  const tasks = data.tasks.map((task) => `
    <article class="recommend-card">
      <span class="tag ${task.userId ? 'tag--brick' : ''}">${task.userId ? '个人推荐' : '全体推荐'}</span>
      <h3>强化「${escapeHtml(task.category)}」</h3>
      <p>${escapeHtml(task.note || `管理员推荐 ${task.count} 道公共题`)}</p>
      ${task.completed ? `<p>已完成 · 正确率 ${formatPercent(task.completion.correctRate)}</p>` : ''}
      <button class="btn btn-secondary btn-sm" type="button" data-practice data-task="${task.id}">${task.completed ? '再练一次' : `开始 ${task.count} 题`}</button>
    </article>`);
  const suggestions = data.suggestions.map((item) => `
    <article class="recommend-card">
      <span class="tag">为你推荐</span>
      <h3>${escapeHtml(item.title)}</h3>
      <p>${escapeHtml(item.reason)}</p>
      <button class="btn btn-primary btn-sm" type="button" data-practice data-mode="${item.mode}" data-category="${escapeHtml(item.category || '')}" data-count="${item.count}">开始 ${item.count} 题</button>
    </article>`);
  root.innerHTML = [...tasks, ...suggestions].join('');

  root.querySelectorAll('[data-practice]').forEach((button) => {
    button.addEventListener('click', () => {
      const params = new URLSearchParams({
        mode: button.dataset.mode || 'category',
        count: button.dataset.count || '10',
      });
      if (button.dataset.category) params.set('category', button.dataset.category);
      if (button.dataset.task) params.set('taskId', button.dataset.task);
      location.href = `/practice.html?${params.toString()}`;
    });
  });
}

function renderToday() {
  const body = document.getElementById('today-body');
  const meta = document.getElementById('today-meta');
  if (!body || !state.today) return;
  const question = state.today;
  state.checked = false;
  state.selected = new Set();

  if (meta) meta.textContent = `${question.category} · ${question.type === 'multiple' ? '多选' : question.type === 'judge' ? '判断' : '单选'}`;

  body.classList.remove('loading');
  body.innerHTML = `
    <div class="today-stem">${escapeHtml(question.stem)}</div>
    <div class="option-list mt-16" id="today-options">
      ${question.options
        .map(
          (option) => `
            <button class="option" type="button" data-key="${option.key}">
              <span class="key">${option.key}</span>
              <span>${escapeHtml(option.text)}</span>
            </button>
          `,
        )
        .join('')}
    </div>
    <div class="today-actions">
      <button class="btn btn-primary btn-sm" id="today-check" type="button">检查答案</button>
      <button class="btn btn-ghost btn-sm" id="today-next" type="button">换一题</button>
    </div>
    <div id="today-result"></div>
  `;

  body.querySelectorAll('[data-key]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.checked) return;
      const key = button.dataset.key;
      if (question.type === 'multiple') {
        if (state.selected.has(key)) state.selected.delete(key);
        else state.selected.add(key);
      } else {
        state.selected = new Set([key]);
      }
      body.querySelectorAll('[data-key]').forEach((item) => {
        item.classList.toggle('is-selected', state.selected.has(item.dataset.key));
      });
    });
  });

  document.getElementById('today-check')?.addEventListener('click', async () => {
    if (!state.selected.size) {
      toast('先选择一个答案');
      return;
    }
    const button = document.getElementById('today-check');
    button.disabled = true;
    button.textContent = '检查中…';
    try {
      const result = await api(`/api/questions/${question.id}/check`, {
        method: 'POST',
        body: { answer: [...state.selected] },
      });
      state.checked = true;
      body.querySelectorAll('[data-key]').forEach((item) => {
        const key = item.dataset.key;
        item.disabled = true;
        item.classList.toggle('is-correct', result.answer.includes(key));
        item.classList.toggle('is-wrong', state.selected.has(key) && !result.answer.includes(key));
        item.classList.toggle('is-muted', !result.answer.includes(key) && !state.selected.has(key));
      });
      document.getElementById('today-result').innerHTML = `
        <div class="today-result">
          <strong>${result.isCorrect ? '答对了' : '再看一眼'}</strong>
          <span class="muted">正确答案：${escapeHtml(result.answer.join('、'))}</span>
          <div class="mt-8">${escapeHtml(result.analysis || '暂无解析')}</div>
        </div>
      `;
      button.remove();
    } catch (error) {
      toast(error.message, 'error');
      button.disabled = false;
      button.textContent = '检查答案';
    }
  });

  document.getElementById('today-next')?.addEventListener('click', loadToday);
}

async function loadToday() {
  const body = document.getElementById('today-body');
  if (body) {
    body.classList.add('loading');
    body.textContent = '正在抽取';
  }
  try {
    const data = await api('/api/questions/today');
    state.today = data.question;
    renderToday();
  } catch (error) {
    const body = document.getElementById('today-body');
    if (body) {
      body.classList.remove('loading');
      body.innerHTML = `<div class="empty"><strong>暂时抽不到题</strong>${escapeHtml(error.message)}</div>`;
    }
  }
}

function openStartDialog(preset = {}) {
  let mode = preset.mode || 'random';
  let category = preset.category || '';
  let count = 10;

  const modal = openModal({
    title: '开始练习',
    body: `
      <div class="field">
        <label>练习范围</label>
        <div class="chip-row" id="start-modes">
          <button class="chip ${mode === 'random' ? 'is-active' : ''}" type="button" data-mode="random">随机</button>
          <button class="chip ${mode === 'category' ? 'is-active' : ''}" type="button" data-mode="category">分类</button>
          <button class="chip ${mode === 'wrong' ? 'is-active' : ''}" type="button" data-mode="wrong">错题</button>
          <button class="chip ${mode === 'mine' ? 'is-active' : ''}" type="button" data-mode="mine">我的题</button>
        </div>
      </div>
      <div class="field ${mode === 'category' ? '' : 'hidden'}" id="start-category-field">
        <label for="start-category">分类</label>
        <select class="select" id="start-category">
          ${state.categories
            .map(
              (item) =>
                `<option value="${escapeHtml(item.category)}" ${item.category === category ? 'selected' : ''}>${escapeHtml(item.category)}（${item.count} 题）</option>`,
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label>题量</label>
        <div class="chip-row" id="start-counts">
          ${[5, 10, 20]
            .map((value) => `<button class="chip ${value === count ? 'is-active' : ''}" type="button" data-count="${value}">${value} 题</button>`)
            .join('')}
        </div>
      </div>
      <div class="start-summary" id="start-summary"></div>
    `,
    footer: '<button class="btn btn-primary" type="button" data-start>开始</button>',
  });

  const root = modal.element;
  const summary = root.querySelector('#start-summary');
  const categoryField = root.querySelector('#start-category-field');

  const updateSummary = () => {
    const labels = { random: '随机练习', category: '分类练习', wrong: '错题重练', mine: '我的题库' };
    const currentCategory = root.querySelector('#start-category')?.value || category;
    summary.textContent = `${labels[mode]} · ${count} 题${mode === 'category' && currentCategory ? ` · ${currentCategory}` : ''}`;
    categoryField.classList.toggle('hidden', mode !== 'category');
  };

  root.querySelectorAll('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      root.querySelectorAll('[data-mode]').forEach((item) => item.classList.toggle('is-active', item === button));
      updateSummary();
    });
  });

  root.querySelectorAll('[data-count]').forEach((button) => {
    button.addEventListener('click', () => {
      count = Number(button.dataset.count);
      root.querySelectorAll('[data-count]').forEach((item) => item.classList.toggle('is-active', item === button));
      updateSummary();
    });
  });

  root.querySelector('#start-category')?.addEventListener('change', (event) => {
    category = event.target.value;
    updateSummary();
  });

  root.querySelector('[data-start]')?.addEventListener('click', () => {
    if (mode === 'wrong' && state.stats?.totals?.unmastered === 0) {
      toast('暂时没有未掌握的错题');
      return;
    }
    if (mode === 'mine' && state.myCount === 0) {
      toast('我的题库还没有题目');
      return;
    }
    const params = new URLSearchParams({ mode, count: String(count) });
    if (mode === 'category') params.set('category', root.querySelector('#start-category')?.value || category);
    modal.close();
    location.href = `/practice.html?${params.toString()}`;
  });

  updateSummary();
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }
  renderNav('home');
  renderFooter();

  document.getElementById('start-btn')?.addEventListener('click', () => openStartDialog());
  document.getElementById('mine-btn')?.addEventListener('click', () => openStartDialog({ mode: 'mine' }));

  try {
    const [stats, categories, mine, history, recommendations] = await Promise.all([
      api('/api/stats/overview'),
      api('/api/questions/categories'),
      api('/api/my/questions'),
      api('/api/practice/history'),
      api('/api/practice/recommendations'),
    ]);
    state.stats = stats;
    state.categories = categories.items;
    state.myCount = mine.items.length;
    renderStats();
    renderCategories();
    renderBank();
    renderRecent(history.items);
    renderRecommendations(recommendations);
  } catch (error) {
    toast(error.message, 'error');
  }

  loadToday();
}

init();
