import { api } from './api.js';
import { escapeHtml, formatDate, formatPercent, formatType, openModal, toast } from './common.js';

const PURPOSES = { parse: '文档解析', extract: 'AI 文档解析', enrich: '答案补全', complete: '草稿补全', generate: 'AI 出题', grade: '简答评分', explain: 'AI 讲解', chat: 'AI 追问', test: '连接测试' };
let qualityItems = [];

function emptyRow(columns, text = '暂无数据') {
  return `<tr><td colspan="${columns}"><div class="admin-empty">${escapeHtml(text)}</div></td></tr>`;
}

function renderTrend(element, items, days, key) {
  const map = new Map(items.map((item) => [item.day, item]));
  const values = [];
  for (let index = days - 1; index >= 0; index -= 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - index);
    const day = date.toISOString().slice(0, 10);
    values.push({ day, ...(map.get(day) || {}) });
  }
  const max = Math.max(1, ...values.map((item) => item[key] || 0));
  element.innerHTML = `<div class="insight-trend">${values.map((item) => `
    <div class="insight-day" title="${item.day}：${item[key] || 0}${item.failures ? `，失败 ${item.failures}` : ''}">
      <span>${item[key] || 0}</span><i style="--h:${Math.max(2, Math.round(((item[key] || 0) / max) * 100))}%"></i>
      <small>${days === 7 ? item.day.slice(5) : item.day.slice(8)}</small>
    </div>`).join('')}</div>`;
}

function renderRateBars(element, items, labelKey = 'category') {
  if (!items.length) {
    element.innerHTML = '<div class="admin-empty">当前范围还没有数据</div>';
    return;
  }
  element.innerHTML = items.slice(0, 10).map((item) => `
    <div class="insight-rate-row">
      <span>${escapeHtml(PURPOSES[item[labelKey]] || item[labelKey])}</span>
      <div class="insight-rate-track"><i style="--w:${Math.round((item.rate || 0) * 100)}%"></i></div>
      <strong>${item.rate === undefined ? item.calls : formatPercent(item.rate)}</strong>
      <small>${item.total ? `${item.total} 次` : `${item.avgLatencyMs} ms`}</small>
    </div>`).join('');
}

async function loadOverview() {
  const days = Number(document.getElementById('overview-days').value);
  try {
    const data = await api(`/api/admin/insights/overview?days=${days}`);
    const totals = data.totals;
    document.getElementById('learning-stats').innerHTML = `
      <div class="stat"><strong>${totals.activeStudents} / ${totals.students}</strong><span>活跃 / 学生</span></div>
      <div class="stat"><strong>${totals.answers}</strong><span>答题数</span></div>
      <div class="stat"><strong>${formatPercent(totals.rate)}</strong><span>正确率</span></div>
      <div class="stat"><strong>${totals.unmastered}</strong><span>未掌握错题</span></div>
      <div class="stat"><strong>${totals.pendingReview}</strong><span>待自评</span></div>`;
    renderTrend(document.getElementById('learning-trend'), data.trend, days, 'total');
    renderRateBars(document.getElementById('learning-categories'), data.byCategory);
    document.getElementById('learning-wrong').innerHTML = data.topWrongQuestions.length
      ? data.topWrongQuestions.map((item) => `<tr><td>#${item.id}</td><td class="stem-cell">${escapeHtml(item.stem)}</td><td>${escapeHtml(item.category)}</td><td>${item.total}</td><td>${formatPercent(item.rate)}</td></tr>`).join('')
      : emptyRow(5, '样本不足，暂无需要关注的题目');
  } catch (error) {
    toast(error.message, 'error');
  }
}

function reviewCell(item) {
  const detail = `<button class="btn btn-ghost btn-sm" type="button" data-detail="${item.id}">详情</button>`;
  if (item.qualityStatus === 'pending') {
    return `<div class="admin-actions">
      ${detail}
      <button class="btn btn-secondary btn-sm" type="button" data-review="approved" data-id="${item.id}">通过</button>
      <button class="btn btn-ghost btn-sm admin-danger" type="button" data-review="rejected" data-id="${item.id}">驳回</button>
    </div>`;
  }
  const stateLabel = item.aiGenerated
    ? `<span class="tiny">${item.qualityStatus === 'approved' ? '已通过' : '已驳回'}</span>`
    : '';
  return `<div class="admin-actions">${detail}${stateLabel}</div>`;
}

async function loadQuality() {
  const filter = document.getElementById('quality-filter').value;
  try {
    const data = await api(`/api/admin/insights/quality?filter=${filter}`);
    qualityItems = data.items;
    const cards = [
      ['high-error', '高错误率'], ['unanswered', '无人作答'], ['no-analysis', '缺少解析'],
      ['ai-pending', 'AI 待复核'], ['disabled', '已禁用'], ['all', '公共题总数'],
    ];
    document.getElementById('quality-stats').innerHTML = cards.map(([key, label]) => `<div class="stat"><strong>${data.counts[key] || 0}</strong><span>${label}</span></div>`).join('');
    document.getElementById('quality-body').innerHTML = data.items.length
      ? data.items.map((item) => `<tr>
          <td>#${item.id}</td><td class="stem-cell">${escapeHtml(item.stem)}<div class="tiny">${formatType(item.type)}${item.analysisMissing ? ' · 缺解析' : ''}${item.aiGenerated && item.qualityStatus === 'pending' ? ' · AI 待复核' : ''}</div></td>
          <td>${escapeHtml(item.category)}</td><td>${item.attempts}</td><td>${item.attempts ? formatPercent(item.rate) : '—'}</td><td>${escapeHtml(item.status)}</td>
          <td>${reviewCell(item)}</td>
        </tr>`).join('')
      : emptyRow(7, '当前筛选下没有题目');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function loadUsage() {
  const params = new URLSearchParams({ days: document.getElementById('usage-days').value });
  for (const [id, key] of [['usage-purpose', 'purpose'], ['usage-user', 'userId'], ['usage-model', 'modelId']]) {
    const value = document.getElementById(id).value;
    if (value) params.set(key, value);
  }
  try {
    const data = await api(`/api/admin/insights/ai-usage?${params}`);
    const totals = data.totals;
    document.getElementById('usage-stats').innerHTML = `
      <div class="stat"><strong>${totals.todayCalls}</strong><span>今日调用</span></div>
      <div class="stat"><strong>${totals.calls}</strong><span>累计调用</span></div>
      <div class="stat"><strong>${formatPercent(totals.successRate)}</strong><span>成功率</span></div>
      <div class="stat"><strong>${totals.avgLatencyMs} ms</strong><span>平均耗时</span></div>
      <div class="stat"><strong>${totals.activeUsers}</strong><span>使用人数</span></div>`;
    renderTrend(document.getElementById('usage-trend'), data.trend, Number(params.get('days')), 'calls');
    renderRateBars(document.getElementById('usage-purposes'), data.byPurpose, 'purpose');
    document.getElementById('usage-body').innerHTML = data.items.length
      ? data.items.map((item) => `<tr>
          <td>${formatDate(item.createdAt)}</td><td>${escapeHtml(item.username || '系统')}</td><td>${escapeHtml(PURPOSES[item.purpose] || item.purpose)}</td>
          <td>${escapeHtml(item.modelName || '已删除模型')}</td><td>${item.latencyMs} ms</td>
          <td>${item.ok ? '<span class="tag tag--ink">成功</span>' : `<span class="tag tag--brick">失败</span><div class="tiny">${escapeHtml(item.error || '')}</div>`}</td>
        </tr>`).join('')
      : emptyRow(6, '当前筛选下没有调用记录');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function prepareUsageFilters() {
  document.getElementById('usage-purpose').innerHTML = `<option value="">全部功能</option>${Object.entries(PURPOSES).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}`;
  try {
    const [students, models] = await Promise.all([api('/api/admin/students'), api('/api/admin/ai/models')]);
    document.getElementById('usage-user').innerHTML = `<option value="">全部学生</option>${students.items.map((item) => `<option value="${item.id}">${escapeHtml(item.username)}</option>`).join('')}`;
    document.getElementById('usage-model').innerHTML = `<option value="">全部模型</option>${models.items.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join('')}`;
  } catch {
    // 筛选项读取失败不影响基础看板
  }
}

async function reviewQuestion(id, qualityStatus) {
  await api(`/api/admin/questions/${id}/review`, { method: 'PATCH', body: { qualityStatus } });
  toast(qualityStatus === 'approved' ? '已通过复核' : '已驳回');
  await loadQuality();
}

function openReviewDetail(item) {
  const options = (item.options || [])
    .map((option) => `<div class="wrong-option ${(item.answer || []).includes(option.key) ? 'is-correct' : ''}"><span class="key">${option.key}</span><span>${escapeHtml(option.text)}</span></div>`)
    .join('');
  const pending = item.qualityStatus === 'pending';
  const modal = openModal({
    title: `题目详情 #${item.id}`,
    wide: true,
    body: `
      <div class="question-type-line">
        <span class="tag tag--brick">${formatType(item.type)}</span>
        <span>${escapeHtml(item.category || '未分类')}</span>
        <span>${escapeHtml(item.status)}</span>
        ${item.aiGenerated ? '<span class="tag tag--brick">AI 生成</span>' : ''}
      </div>
      <h3 class="review-stem">${escapeHtml(item.stem)}</h3>
      ${options}
      <div class="wrong-answer mt-16"><span>${item.type === 'short' ? '参考答案' : '正确答案'}：<strong>${escapeHtml((item.answer || []).join(item.type === 'short' ? '\n' : '、'))}</strong></span></div>
      <div class="review-analysis"><strong>解析</strong><br>${escapeHtml(item.analysis || '暂无解析')}</div>
    `,
    footer: pending
      ? `<button class="btn btn-ghost btn-sm admin-danger" type="button" data-review="rejected">驳回</button>
         <button class="btn btn-primary btn-sm" type="button" data-review="approved">通过复核</button>`
      : '<button class="btn btn-secondary btn-sm" type="button" data-close>关闭</button>',
  });

  modal.element.querySelectorAll('[data-review]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await reviewQuestion(item.id, button.dataset.review);
        modal.close();
      } catch (error) {
        button.disabled = false;
        toast(error.message, 'error');
      }
    });
  });
}

export async function initAdminInsights() {
  document.getElementById('overview-days').addEventListener('change', loadOverview);
  document.getElementById('quality-filter').addEventListener('change', loadQuality);
  document.getElementById('quality-body').addEventListener('click', async (event) => {
    const detailButton = event.target.closest('[data-detail]');
    if (detailButton) {
      const item = qualityItems.find((row) => String(row.id) === detailButton.dataset.detail);
      if (item) openReviewDetail(item);
      return;
    }

    const button = event.target.closest('[data-review]');
    if (!button) return;
    button.disabled = true;
    try {
      await reviewQuestion(Number(button.dataset.id), button.dataset.review);
    } catch (error) {
      button.disabled = false;
      toast(error.message, 'error');
    }
  });
  for (const id of ['usage-days', 'usage-purpose', 'usage-user', 'usage-model']) {
    document.getElementById(id).addEventListener('change', loadUsage);
  }
  document.getElementById('admin-tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-tab]')?.dataset.tab;
    if (tab === 'overview') loadOverview();
    if (tab === 'quality') loadQuality();
    if (tab === 'usage') loadUsage();
  });
  await Promise.all([loadOverview(), prepareUsageFilters()]);
}
