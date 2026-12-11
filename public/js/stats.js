import { api, requireLogin } from './api.js';
import {
  escapeHtml,
  formatDate,
  formatMode,
  formatPercent,
  renderFooter,
  renderNav,
  toast,
} from './common.js';

function renderOverview(data) {
  const totals = data.totals;
  document.getElementById('stats-strip').innerHTML = `
    <div class="stat"><strong>${totals.total}</strong><span>累计答题</span></div>
    <div class="stat"><strong>${formatPercent(totals.rate)}</strong><span>总正确率</span></div>
    <div class="stat"><strong>${totals.unmastered}</strong><span>未掌握错题</span></div>
    <div class="stat"><strong>${totals.sessionCount}</strong><span>已完成练习</span></div>
    <div class="stat"><strong>${totals.pendingReview}</strong><span>待自评简答</span></div>
  `;
}

function renderCategories(data) {
  const element = document.getElementById('category-bars');
  if (!data.byCategory.length) {
    element.innerHTML = '<div class="empty"><strong>还没有足够的数据</strong>完成一组练习后，这里会出现分类正确率。</div>';
    return;
  }
  element.innerHTML = data.byCategory
    .map(
      (item) => `
        <div class="bar-row">
          <span class="small">${escapeHtml(item.category)}</span>
          <div class="bar-track"><div class="bar-fill" style="--w:${Math.round(item.rate * 100)}%"></div></div>
          <span class="bar-value">${Math.round(item.rate * 100)}%</span>
        </div>
      `,
    )
    .join('');
}

function renderDays(data, days) {
  const element = document.getElementById('day-chart');
  const map = new Map(data.trend.map((item) => [item.day, item]));
  const values = [];
  for (let index = days - 1; index >= 0; index -= 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - index);
    const key = date.toISOString().slice(0, 10);
    values.push({ key, ...(map.get(key) || { total: 0, correct: 0, rate: 0 }) });
  }
  const max = Math.max(1, ...values.map((day) => day.total));
  element.innerHTML = `
    <div class="day-chart">
      ${values
        .map(
          (day) => `
            <div class="day-bar" title="${day.key}：${day.total} 题，正确率 ${Math.round(day.rate * 100)}%">
              <i style="--h:${Math.round((day.total / max) * 100)}%"></i>
              <span>${day.key.slice(5)}</span>
              <span>${day.total}</span>
            </div>
          `,
        )
        .join('')}
    </div>
  `;
}

function renderWeak(data) {
  const element = document.getElementById('weak-list');
  const weak = data.byCategory
    .filter((item) => item.total >= 3)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 4);

  if (!weak.length) {
    element.innerHTML = '<div class="empty"><strong>样本还不够</strong>每个分类至少作答 3 次后，才能判断薄弱项。</div>';
    return;
  }

  element.innerHTML = weak
    .map(
      (item) => `
        <div class="weak-item">
          <div>
            <strong>${escapeHtml(item.category)}</strong>
            <div class="weak-meta">${item.total} 题 · 答对 ${item.correct} 题</div>
          </div>
          <div class="weak-meta">
            <span class="rate">${formatPercent(item.rate)}</span>
            <button class="btn btn-secondary btn-sm" type="button" data-category="${escapeHtml(item.category)}">练这个分类</button>
          </div>
        </div>
      `,
    )
    .join('');

  element.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => {
      location.href = `/practice.html?mode=category&category=${encodeURIComponent(button.dataset.category)}&count=10`;
    });
  });
}

function renderLearningDetails(data) {
  document.getElementById('stats-wrong').innerHTML = data.wrongQuestions.length
    ? data.wrongQuestions.slice(0, 8).map((item) => `<tr><td class="stem-cell">${escapeHtml(item.stem)}<div class="tiny">${escapeHtml(item.category)}</div></td><td>${item.wrongCount}</td><td>${item.mastered ? '已掌握' : '未掌握'}</td></tr>`).join('')
    : '<tr><td colspan="3"><div class="empty">暂无错题记录</div></td></tr>';
  document.getElementById('stats-sessions').innerHTML = data.sessions.length
    ? data.sessions.slice(0, 8).map((item) => `<tr><td>${formatDate(item.submittedAt)}</td><td>${escapeHtml(formatMode(item.mode))}${item.category ? ` · ${escapeHtml(item.category)}` : ''}</td><td><a href="/result.html?session=${item.id}">${item.correctCount} / ${item.total}</a></td></tr>`).join('')
    : '<tr><td colspan="3"><div class="empty">还没有已提交的练习</div></td></tr>';
}

async function loadDetail() {
  const days = Number(document.getElementById('stats-days').value);
  try {
    const data = await api(`/api/stats/detail?days=${days}`);
    document.getElementById('day-chart-title').textContent = `近 ${days} 天节奏`;
    renderOverview(data);
    renderCategories(data);
    renderDays(data, days);
    renderWeak(data);
    renderLearningDetails(data);
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function init() {
  try {
    await requireLogin({ student: true });
  } catch {
    return;
  }
  renderNav('stats');
  renderFooter();
  document.getElementById('stats-days').addEventListener('change', loadDetail);
  await loadDetail();
}

init();
