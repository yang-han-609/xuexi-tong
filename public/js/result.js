import { api, requireLogin } from './api.js';
import {
  escapeHtml,
  formatDuration,
  formatMode,
  formatPercent,
  formatType,
  query,
  renderAiContent,
  renderFooter,
  renderNav,
  toast,
} from './common.js';
import { openAiDrawer } from './ai-drawer.js';

const state = {
  session: null,
  questions: [],
  favorites: new Set(),
  aiConfigured: false,
};

function renderHeader() {
  const session = state.session;
  const pendingCount = state.questions.filter((question) => question.needsReview).length;
  document.getElementById('result-lead').textContent = pendingCount
    ? `答对 ${session.correctCount} 题，正确率 ${formatPercent(session.correctRate)}。另有 ${pendingCount} 道简答题待你根据参考答案自评。`
    : `答对 ${session.correctCount} 题，正确率 ${formatPercent(session.correctRate)}。错的题已自动收进错题本。`;
  document.getElementById('score-number').innerHTML = `${session.correctCount}<small> / ${session.total}</small>`;
  document.getElementById('result-stats').innerHTML = `
    <div class="result-stat"><strong>${session.correctCount}</strong><span>答对</span></div>
    <div class="result-stat"><strong>${formatPercent(session.correctRate)}</strong><span>正确率</span></div>
    <div class="result-stat"><strong>${formatDuration(session.durationSec)}</strong><span>用时</span></div>
    <div class="result-stat"><strong>${escapeHtml(formatMode(session.mode))}</strong><span>练习范围</span></div>
  `;
}

function optionMark(question, option) {
  const isCorrect = question.answer.includes(option.key);
  const isUser = question.userAnswer.includes(option.key);
  if (isCorrect && isUser) return '你的选择 · 正确';
  if (isCorrect) return '正确答案';
  if (isUser) return '你的选择';
  return '';
}

function renderQuestion(question, index) {
  const options = question.options
    .map((option) => {
      const isCorrect = question.answer.includes(option.key);
      const isUser = question.userAnswer.includes(option.key);
      const classes = [
        isCorrect ? 'is-correct' : '',
        isUser && !isCorrect ? 'is-wrong' : '',
        isCorrect && isUser ? 'is-user' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const mark = optionMark(question, option);
      return `
        <div class="review-option ${classes}">
          <span class="key">${option.key}</span>
          <span>${escapeHtml(option.text)}</span>
          ${mark ? `<span class="mark">${mark}</span>` : ''}
        </div>
      `;
    })
    .join('');

  const userAnswer = question.userAnswer.length ? question.userAnswer.join('、') : '未作答';

  return `
    <article class="review-card" data-question="${question.id}">
      <div class="review-head">
        <div class="question-type-line">
          <span class="tag tag--brick">${formatType(question.type)}</span>
          <span>${escapeHtml(question.category || '未分类')}</span>
          ${question.status !== 'published' ? '<span class="tag">已下架</span>' : ''}
        </div>
        <div class="review-head-right">
          <button class="fav-btn ${state.favorites.has(question.id) ? 'is-active' : ''}" type="button" data-favorite="${question.id}" aria-pressed="${state.favorites.has(question.id)}">${state.favorites.has(question.id) ? '★ 已收藏' : '☆ 收藏'}</button>
          <span>第 ${index + 1} 题 · ${question.needsReview ? '待自评' : question.isCorrect ? '答对' : '答错'}</span>
        </div>
      </div>
      <h3 class="review-stem">${escapeHtml(question.stem)}</h3>
      ${question.options.length ? `<div class="review-options">${options}</div>` : ''}
      ${question.type === 'short'
        ? `
        <div class="review-short">
          <div><strong>你的答案</strong><p>${escapeHtml(question.userAnswer.join('\n') || '未作答')}</p></div>
          <div><strong>参考答案</strong><p>${escapeHtml(question.answer.join('\n'))}</p></div>
        </div>`
        : `
        <div class="review-answer">
          <span>你的答案：<strong class="${question.isCorrect ? '' : 'wrong'}">${escapeHtml(userAnswer)}</strong></span>
          <span>正确答案：<strong>${escapeHtml(question.answer.join('、'))}</strong></span>
          <span>结果：<strong class="${question.isCorrect ? '' : 'wrong'}">${question.isCorrect ? '答对' : '答错'}</strong></span>
        </div>`}
      ${question.needsReview
        ? `
        <div class="review-self">
          <strong>AI 暂未评分，请对照参考答案自评</strong>
          <p>根据答案要点和语义是否完整、准确，选择你的作答结果。</p>
          <div class="review-self-actions">
            <button class="btn btn-secondary btn-sm" type="button" data-self-review="${question.id}" data-correct="1">我答对了</button>
            <button class="btn btn-ghost btn-sm" type="button" data-self-review="${question.id}" data-correct="0">我答错了</button>
          </div>
        </div>`
        : ''}
      <div class="review-analysis">
        <strong>解析</strong><br>
        ${escapeHtml(question.analysis || '暂无解析')}
      </div>
      <div class="review-ai">
        <button class="btn btn-secondary btn-sm" type="button" data-ai="${question.id}">AI 讲解</button>
        <button class="btn btn-ghost btn-sm" type="button" data-chat="${question.id}">继续追问</button>
        <div class="ai-box" id="ai-box-${question.id}" hidden></div>
      </div>
    </article>
  `;
}

function renderReview() {
  document.getElementById('review-list').innerHTML = state.questions
    .map((question, index) => renderQuestion(question, index))
    .join('');
}

function findQuestion(id) {
  return state.questions.find((question) => String(question.id) === String(id));
}

async function explain(question, button) {
  if (!state.aiConfigured) {
    toast('管理员尚未配置 AI 模型，可先阅读题目解析');
    return;
  }
  const box = document.getElementById(`ai-box-${question.id}`);
  if (!box) return;
  box.hidden = false;
  box.innerHTML = '<div class="loading">AI 正在写批注</div>';
  button.disabled = true;
  button.textContent = '生成中…';
  try {
    const data = await api('/api/ai/explain', {
      method: 'POST',
      body: { questionId: question.id },
    });
    box.innerHTML = `${renderAiContent(data.content)}<p class="tiny">模型：${escapeHtml(data.model?.name || 'AI')}${data.cached ? ' · 已缓存' : ''}</p>`;
  } catch (error) {
    box.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = 'AI 讲解';
  }
}

async function selfReview(question, button) {
  const isCorrect = button.dataset.correct === '1';
  const buttons = document.querySelectorAll(`[data-self-review="${question.id}"]`);
  buttons.forEach((item) => {
    item.disabled = true;
  });

  try {
    const data = await api(`/api/practice/${state.session.id}/answers/${question.id}`, {
      method: 'PATCH',
      body: { isCorrect },
    });
    state.session = data.session;
    state.questions = data.questions;
    renderHeader();
    renderReview();
    toast(isCorrect ? '已记为答对，成绩已更新' : '已记为答错，并加入错题本');
  } catch (error) {
    buttons.forEach((item) => {
      item.disabled = false;
    });
    toast(error.message, 'error');
  }
}

async function toggleFavorite(button) {
  const id = Number(button.dataset.favorite);
  const next = !state.favorites.has(id);
  button.disabled = true;
  try {
    await api(`/api/favorites/${id}`, { method: next ? 'POST' : 'DELETE' });
    if (next) state.favorites.add(id);
    else state.favorites.delete(id);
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
  document.getElementById('review-list')?.addEventListener('click', (event) => {
    const favoriteButton = event.target.closest('[data-favorite]');
    if (favoriteButton) {
      toggleFavorite(favoriteButton);
      return;
    }

    const reviewButton = event.target.closest('[data-self-review]');
    if (reviewButton) {
      const question = findQuestion(reviewButton.dataset.selfReview);
      if (question) selfReview(question, reviewButton);
      return;
    }

    const aiButton = event.target.closest('[data-ai]');
    if (aiButton) {
      const question = findQuestion(aiButton.dataset.ai);
      if (question) explain(question, aiButton);
      return;
    }
    const chatButton = event.target.closest('[data-chat]');
    if (chatButton) {
      const question = findQuestion(chatButton.dataset.chat);
      if (question) {
        openAiDrawer({ questionId: question.id, title: question.stem.slice(0, 24) });
      }
    }
  });

  document.getElementById('again-btn')?.addEventListener('click', () => {
    const params = new URLSearchParams({ mode: state.session.mode, count: String(state.session.total) });
    if (state.session.category) params.set('category', state.session.category);
    location.href = `/practice.html?${params.toString()}`;
  });
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }
  renderNav('');
  renderFooter();

  const sessionId = Number(query('session'));
  if (!sessionId) {
    location.replace('/index.html');
    return;
  }

  try {
    const [data, status, favorites] = await Promise.all([
      api(`/api/practice/${sessionId}`),
      api('/api/ai/status').catch(() => ({ configured: false })),
      api('/api/favorites/ids').catch(() => ({ ids: [] })),
    ]);
    state.favorites = new Set(favorites.ids || []);
    if (!data.session.submittedAt) {
      location.replace(`/practice.html?session=${sessionId}`);
      return;
    }
    state.session = data.session;
    state.questions = data.questions;
    state.aiConfigured = Boolean(status.configured);
    renderHeader();
    renderReview();
    bindEvents();
  } catch (error) {
    document.getElementById('review-list').innerHTML = `
      <div class="empty"><strong>读不到这次结果</strong>${escapeHtml(error.message)}<div class="mt-16"><a class="btn btn-secondary" href="/index.html">回大厅</a></div></div>
    `;
  }
}

init();
