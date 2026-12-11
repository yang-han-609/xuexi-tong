import { api, requireLogin } from './api.js';
import {
  confirmAction,
  escapeHtml,
  formatDate,
  formatType,
  openModal,
  renderAiContent,
  renderFooter,
  renderNav,
  toast,
} from './common.js';
import { openAiDrawer } from './ai-drawer.js';

const state = {
  items: [],
  favorites: new Set(),
  mastered: 'all',
  category: '',
  open: new Set(),
  aiConfigured: false,
};

function filteredItems() {
  return state.items.filter((item) => {
    if (state.mastered !== 'all' && (item.mastered ? '1' : '0') !== state.mastered) return false;
    if (state.category && item.category !== state.category) return false;
    return true;
  });
}

function renderStats() {
  const total = state.items.length;
  const mastered = state.items.filter((item) => item.mastered).length;
  document.getElementById('wrong-stats').innerHTML = `
    <div class="stat"><strong>${total}</strong><span>错题总数</span></div>
    <div class="stat"><strong>${total - mastered}</strong><span>未掌握</span></div>
    <div class="stat"><strong>${mastered}</strong><span>已掌握</span></div>
  `;
}

function renderCategories() {
  const select = document.getElementById('category-filter');
  const categories = [...new Set(state.items.map((item) => item.category).filter(Boolean))];
  const current = state.category;
  select.innerHTML = `<option value="">全部分类</option>${categories
    .map((category) => `<option value="${escapeHtml(category)}" ${category === current ? 'selected' : ''}>${escapeHtml(category)}</option>`)
    .join('')}`;
}

function renderItem(item) {
  const open = state.open.has(item.id);
  const options = item.options
    .map(
      (option) => `
        <div class="wrong-option ${item.answer.includes(option.key) ? 'is-correct' : ''}">
          <span class="key">${option.key}</span>
          <span>${escapeHtml(option.text)}</span>
        </div>
      `,
    )
    .join('');

  return `
    <article class="wrong-item ${open ? 'is-open' : ''}" data-id="${item.id}">
      <div class="wrong-head">
        <div>
          <div class="question-type-line">
            <span class="tag tag--brick">${formatType(item.type)}</span>
            <span>${escapeHtml(item.category || '未分类')}</span>
            ${item.mastered ? '<span class="tag">已掌握</span>' : '<span class="tag tag--brick">未掌握</span>'}
            ${item.disabled ? '<span class="tag">题目已下架</span>' : ''}
          </div>
          <h3 class="wrong-stem">${escapeHtml(item.stem)}</h3>
        </div>
        <div class="wrong-side">
          <span class="tag">错 ${item.wrongCount} 次</span>
          <span>${escapeHtml(formatDate(item.lastWrongAt))}</span>
        </div>
      </div>

      <div class="wrong-actions">
        <button class="btn btn-secondary btn-sm" type="button" data-toggle>${open ? '收起解析' : '展开解析'}</button>
        <button class="btn ${item.mastered ? 'btn-ghost' : 'btn-primary'} btn-sm" type="button" data-mastered>${item.mastered ? '取消掌握' : '标记已掌握'}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-ai>AI 讲解</button>
        <button class="btn btn-ghost btn-sm" type="button" data-chat>追问</button>
        ${item.disabled
          ? '<button class="fav-btn" type="button" disabled title="题目已下架，无法收藏">☆ 收藏</button>'
          : `<button class="fav-btn ${state.favorites.has(item.id) ? 'is-active' : ''}" type="button" data-favorite="${item.id}" aria-pressed="${state.favorites.has(item.id)}">${state.favorites.has(item.id) ? '★ 已收藏' : '☆ 收藏'}</button>`}
        <button class="btn btn-ghost btn-sm" type="button" data-remove>移除</button>
      </div>

      ${open
        ? `
        <div class="wrong-detail">
          ${options}
          <div class="wrong-answer"><span>${item.type === 'short' ? '参考答案' : '正确答案'}：<strong class="answer-text">${escapeHtml(item.answer.join(item.type === 'short' ? '\n' : '、'))}</strong></span></div>
          <div class="review-analysis"><strong>解析</strong><br>${escapeHtml(item.analysis || '暂无解析')}</div>
          <div class="ai-box" id="ai-box-${item.id}" hidden></div>
        </div>`
        : ''}
    </article>
  `;
}

function render() {
  renderStats();
  renderCategories();
  const items = filteredItems();
  const list = document.getElementById('wrong-list');
  if (!state.items.length) {
    list.innerHTML = '<div class="empty"><strong>错题本还是空的</strong>去练习一组题，答错的题会自动出现在这里。</div>';
    return;
  }
  if (!items.length) {
    list.innerHTML = '<div class="empty"><strong>这个筛选下没有题</strong>换一个筛选条件试试。</div>';
    return;
  }
  list.innerHTML = items.map(renderItem).join('');
}

function findItem(id) {
  return state.items.find((item) => String(item.id) === String(id));
}

async function explain(item, button) {
  if (!state.aiConfigured) {
    toast('管理员尚未配置 AI 模型，可先阅读题目解析');
    return;
  }
  const box = document.getElementById(`ai-box-${item.id}`);
  if (!box) return;
  box.hidden = false;
  box.innerHTML = '<div class="loading">AI 正在写批注</div>';
  button.disabled = true;
  button.textContent = '生成中…';
  try {
    const data = await api('/api/ai/explain', { method: 'POST', body: { questionId: item.id } });
    box.innerHTML = `${renderAiContent(data.content)}<p class="tiny">模型：${escapeHtml(data.model?.name || 'AI')}${data.cached ? ' · 已缓存' : ''}</p>`;
  } catch (error) {
    box.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'AI 讲解';
  }
}

async function toggleFavorite(item, button) {
  const next = !state.favorites.has(item.id);
  button.disabled = true;
  try {
    await api(`/api/favorites/${item.id}`, { method: next ? 'POST' : 'DELETE' });
    if (next) state.favorites.add(item.id);
    else state.favorites.delete(item.id);
    button.classList.toggle('is-active', next);
    button.textContent = next ? '★ 已收藏' : '☆ 收藏';
    button.setAttribute('aria-pressed', String(next));
    toast(next ? '已收藏，可在我的题库查看' : '已取消收藏');
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

function bindEvents() {
  document.getElementById('wrong-filters')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mastered]');
    if (!button) return;
    state.mastered = button.dataset.mastered;
    document.querySelectorAll('[data-mastered]').forEach((item) => item.classList.toggle('is-active', item === button));
    render();
  });

  document.getElementById('category-filter')?.addEventListener('change', (event) => {
    state.category = event.target.value;
    render();
  });

  document.getElementById('retry-btn')?.addEventListener('click', () => {
    const unmastered = state.items.filter((item) => !item.mastered).length;
    if (!unmastered) {
      toast('没有未掌握的错题');
      return;
    }
    location.href = `/practice.html?mode=wrong&count=${Math.min(10, unmastered)}`;
  });

  document.getElementById('wrong-list')?.addEventListener('click', async (event) => {
    const article = event.target.closest('[data-id]');
    if (!article) return;
    const item = findItem(article.dataset.id);
    if (!item) return;

    if (event.target.closest('[data-toggle]')) {
      if (state.open.has(item.id)) state.open.delete(item.id);
      else state.open.add(item.id);
      render();
      return;
    }

    if (event.target.closest('[data-mastered]')) {
      try {
        await api(`/api/wrongbook/${item.id}`, {
          method: 'PATCH',
          body: { mastered: !item.mastered },
        });
        item.mastered = !item.mastered;
        toast(item.mastered ? '已标记为掌握' : '已取消掌握');
        render();
      } catch (error) {
        toast(error.message, 'error');
      }
      return;
    }

    if (event.target.closest('[data-ai]')) {
      explain(item, event.target.closest('[data-ai]'));
      return;
    }

    if (event.target.closest('[data-chat]')) {
      openAiDrawer({ questionId: item.id, title: item.stem.slice(0, 24) });
      return;
    }

    const favoriteButton = event.target.closest('[data-favorite]');
    if (favoriteButton) {
      toggleFavorite(item, favoriteButton);
      return;
    }

    if (event.target.closest('[data-remove]')) {
      const ok = await confirmAction('从错题本移除这道题？历史答题记录不会删除。', { confirmText: '移除' });
      if (!ok) return;
      try {
        await api(`/api/wrongbook/${item.id}`, { method: 'DELETE' });
        state.items = state.items.filter((row) => row.id !== item.id);
        state.open.delete(item.id);
        render();
        toast('已从错题本移除');
      } catch (error) {
        toast(error.message, 'error');
      }
    }
  });
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }
  renderNav('wrongbook');
  renderFooter();

  try {
    const [data, status, favorites] = await Promise.all([
      api('/api/wrongbook'),
      api('/api/ai/status').catch(() => ({ configured: false })),
      api('/api/favorites/ids').catch(() => ({ ids: [] })),
    ]);
    state.items = data.items;
    state.favorites = new Set(favorites.ids || []);
    state.aiConfigured = Boolean(status.configured);
    render();
    bindEvents();
  } catch (error) {
    document.getElementById('wrong-list').innerHTML = `<div class="empty"><strong>读取失败</strong>${escapeHtml(error.message)}</div>`;
  }
}

init();
