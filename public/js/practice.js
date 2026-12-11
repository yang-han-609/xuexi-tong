import { api, requireLogin } from './api.js';
import {
  confirmAction,
  escapeHtml,
  formatMode,
  formatType,
  query,
  toast,
} from './common.js';

const state = {
  session: null,
  questions: [],
  index: 0,
  answers: new Map(),
  favorites: new Set(),
  submitted: false,
  startedAt: 0,
  timer: null,
};

const mode = query('mode') || 'random';
const count = Number(query('count')) || 10;
const category = query('category') || '';
const taskId = Number(query('taskId')) || null;

function answeredCount() {
  let total = 0;
  for (const value of state.answers.values()) {
    if (value && value.length) total += 1;
  }
  return total;
}

function renderError(message) {
  const root = document.getElementById('question-root');
  root.innerHTML = `
    <div class="practice-error">
      <div class="issue">无法开始</div>
      <h2>${escapeHtml(message)}</h2>
      <p>换一个范围，或先到我的题库准备题目。</p>
      <div class="btn-row" style="justify-content:center;">
        <a class="btn btn-primary" href="/index.html">返回大厅</a>
        <a class="btn btn-secondary" href="/mybank.html">我的题库</a>
      </div>
    </div>
  `;
  document.getElementById('practice-actions').hidden = true;
  document.getElementById('sheet-panel').hidden = true;
}

function renderQuestion() {
  const root = document.getElementById('question-root');
  const question = state.questions[state.index];
  if (!question) return;
  const selected = state.answers.get(question.id) || [];

  root.innerHTML = `
    <div class="question-meta">
      <div class="question-type-line">
        <span class="tag tag--brick">${formatType(question.type)}</span>
        <span>${escapeHtml(question.category || '未分类')}</span>
      </div>
      <div class="question-meta-right">
        <button class="fav-btn ${state.favorites.has(question.id) ? 'is-active' : ''}" type="button" data-favorite="${question.id}" aria-pressed="${state.favorites.has(question.id)}">${state.favorites.has(question.id) ? '★ 已收藏' : '☆ 收藏'}</button>
        <span>${state.index + 1} / ${state.questions.length}</span>
      </div>
    </div>
    <div class="q-number">${String(state.index + 1).padStart(2, '0')}</div>
    <div class="q-stem">${escapeHtml(question.stem)}</div>
    ${question.type === 'fill' || question.type === 'short'
      ? `
        <div class="field" style="margin-top:20px;">
          ${question.type === 'short'
            ? `<textarea class="textarea" id="fill-input" rows="6" maxlength="2000" placeholder="写出你的答案要点">${escapeHtml(selected[0] || '')}</textarea>`
            : `<input class="input" id="fill-input" type="text" maxlength="200" placeholder="填写答案" value="${escapeHtml(selected[0] || '')}">`}
        </div>
      `
      : `
        <div class="option-list">
          ${question.options
            .map(
              (option) => `
                <button class="option ${selected.includes(option.key) ? 'is-selected' : ''}" type="button" data-key="${option.key}" aria-pressed="${selected.includes(option.key)}">
                  <span class="key">${option.key}</span>
                  <span>${escapeHtml(option.text)}</span>
                </button>
              `,
            )
            .join('')}
        </div>
      `}
    <p class="hint mt-24">${
      question.type === 'fill'
        ? '填空题：填写答案即可，多个可接受答案任意一个正确即得分。'
        : question.type === 'short'
          ? '简答题：写出答案要点，提交后由 AI 参考参考答案评分。'
          : question.type === 'multiple'
            ? '多选题：可选择多个选项，全部选对才得分。'
            : '选择一个答案，然后进入下一题。'
    }</p>
  `;

  const fillInput = root.querySelector('#fill-input');
  if (fillInput) {
    fillInput.addEventListener('input', () => {
      const value = fillInput.value.trim();
      state.answers.set(question.id, value ? [value] : []);
      renderSheet();
      updateProgress();
    });
  }

  root.querySelectorAll('[data-key]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.key;
      if (question.type === 'multiple') {
        const next = new Set(selected);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        state.answers.set(question.id, [...next].sort());
      } else {
        state.answers.set(question.id, [key]);
      }
      renderQuestion();
      renderSheet();
      updateProgress();
    });
  });

  root.querySelector('[data-favorite]')?.addEventListener('click', (event) => toggleFavorite(event.currentTarget));

  document.getElementById('prev-btn').disabled = state.index === 0;
  const next = document.getElementById('next-btn');
  if (state.index >= state.questions.length - 1) {
    next.textContent = '最后一题';
    next.disabled = true;
  } else {
    next.textContent = '下一题';
    next.disabled = false;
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

function renderSheet() {
  const sheet = document.getElementById('answer-sheet');
  sheet.innerHTML = state.questions
    .map((question, index) => {
      const answered = (state.answers.get(question.id) || []).length > 0;
      return `<button type="button" class="${answered ? 'is-answered' : ''} ${index === state.index ? 'is-current' : ''}" data-index="${index}" aria-label="第 ${index + 1} 题${answered ? '，已答' : '，未答'}">${index + 1}</button>`;
    })
    .join('');

  sheet.querySelectorAll('[data-index]').forEach((button) => {
    button.addEventListener('click', () => {
      state.index = Number(button.dataset.index);
      renderQuestion();
      renderSheet();
      updateProgress();
    });
  });

  document.getElementById('sheet-count').textContent = `${answeredCount()} / ${state.questions.length}`;
}

function updateProgress() {
  const total = state.questions.length;
  const done = answeredCount();
  document.getElementById('progress-text').textContent = `第 ${state.index + 1} / ${total} 题`;
  document.getElementById('answered-text').textContent = `已答 ${done} 题`;
  document.getElementById('progress-bar').style.setProperty('--w', `${total ? ((state.index + 1) / total) * 100 : 0}%`);
}

function tick() {
  const seconds = Math.floor((Date.now() - state.startedAt) / 1000);
  document.getElementById('timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

async function submit() {
  const unanswered = state.questions.length - answeredCount();
  if (unanswered > 0) {
    const ok = await confirmAction(`还有 ${unanswered} 题未作答，确定交卷吗？未作答按错误处理。`, {
      confirmText: '仍然交卷',
    });
    if (!ok) return;
  }

  const buttons = [...document.querySelectorAll('#submit-btn')];
  buttons.forEach((button) => {
    button.disabled = true;
    button.textContent = '判分中…';
  });

  try {
    const answers = state.questions.map((question) => ({
      questionId: question.id,
      answer: state.answers.get(question.id) || [],
    }));
    const result = await api('/api/practice/submit', {
      method: 'POST',
      body: { sessionId: state.session.id, answers },
    });
    state.submitted = true;
    clearInterval(state.timer);
    location.href = `/result.html?session=${result.session.id}`;
  } catch (error) {
    toast(error.message, 'error');
    buttons.forEach((button) => {
      button.disabled = false;
      button.textContent = '交卷';
    });
  }
}

function bindEvents() {
  document.getElementById('prev-btn')?.addEventListener('click', () => {
    if (state.index > 0) {
      state.index -= 1;
      renderQuestion();
      renderSheet();
      updateProgress();
    }
  });

  document.getElementById('next-btn')?.addEventListener('click', () => {
    if (state.index < state.questions.length - 1) {
      state.index += 1;
      renderQuestion();
      renderSheet();
      updateProgress();
    }
  });

  document.getElementById('submit-btn')?.addEventListener('click', submit);

  document.getElementById('quit-btn')?.addEventListener('click', async () => {
    if (state.submitted) {
      location.href = '/index.html';
      return;
    }
    const ok = await confirmAction('退出后本次作答不会保存，确定退出吗？', { confirmText: '退出练习' });
    if (ok) location.href = '/index.html';
  });

  document.addEventListener('keydown', (event) => {
    if (event.target.matches('input, textarea, select')) return;
    if (event.key === 'ArrowLeft') {
      document.getElementById('prev-btn')?.click();
    } else if (event.key === 'ArrowRight') {
      document.getElementById('next-btn')?.click();
    } else {
      const key = event.key.toUpperCase();
      const question = state.questions[state.index];
      if (!question) return;
      if (question.options.some((option) => option.key === key)) {
        const button = document.querySelector(`#question-root [data-key="${key}"]`);
        button?.click();
      }
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (!state.submitted && answeredCount() > 0) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }

  document.getElementById('mode-label').textContent = formatMode(mode);

  try {
    const [data, favorites] = await Promise.all([
      api('/api/practice/start', {
        method: 'POST',
        body: { mode, category: category || undefined, count, taskId },
      }),
      api('/api/favorites/ids').catch(() => ({ ids: [] })),
    ]);
    state.favorites = new Set(favorites.ids || []);
    state.session = data.session;
    state.questions = data.questions;
    state.startedAt = Date.now();
    state.timer = setInterval(tick, 1000);
    tick();

    document.getElementById('practice-actions').hidden = false;
    document.getElementById('sheet-panel').hidden = false;
    renderQuestion();
    renderSheet();
    updateProgress();
    bindEvents();
  } catch (error) {
    renderError(error.message);
  }
}

init();
