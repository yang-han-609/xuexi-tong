import { api, requireLogin, uploadWithProgress } from './api.js';
import {
  attachAutocomplete,
  bindFileDrop,
  confirmAction,
  enhanceFloatingLabels,
  escapeHtml,
  formatDate,
  formatMode,
  formatPercent,
  formatType,
  openModal,
  renderFooter,
  renderNav,
  toast,
} from './common.js';
import { openQuestionForm } from './question-form.js';
import { initAdminInsights } from './admin-insights.js';

const STATUS_LABELS = { draft: '草稿', published: '已上架', hidden: '已下架', disabled: '已禁用' };
const PURPOSE_LABELS = { explain: '讲解', chat: '答疑', generate: '出题', grade: '评分' };

const PRESETS = [
  {
    label: 'DeepSeek',
    name: 'DeepSeek Chat',
    provider: 'openai',
    baseUrl: 'https://api.deepseek.com',
    modelId: 'deepseek-chat',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: true,
  },
  {
    label: '通义千问',
    name: '通义千问 Plus',
    provider: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    modelId: 'qwen-plus',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: true,
  },
  {
    label: '智谱 GLM',
    name: '智谱 GLM-4-Flash',
    provider: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    modelId: 'glm-4-flash',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: true,
  },
  {
    label: 'Moonshot',
    name: 'Moonshot 8K',
    provider: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1',
    modelId: 'moonshot-v1-8k',
    purposes: ['explain', 'chat'],
    supportsJson: false,
  },
  {
    label: '硅基流动',
    name: '硅基流动 DeepSeek',
    provider: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    modelId: 'deepseek-ai/DeepSeek-V3',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: true,
  },
  {
    label: 'OpenAI',
    name: 'OpenAI GPT-4o mini',
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    modelId: 'gpt-4o-mini',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: true,
  },
  {
    label: 'Ollama 本地',
    name: 'Ollama 本地模型',
    provider: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    modelId: 'qwen2.5:7b',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: false,
  },
  {
    label: 'Anthropic',
    name: 'Claude 3.5 Sonnet',
    provider: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    modelId: 'claude-3-5-sonnet-latest',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: false,
  },
  {
    label: 'Gemini',
    name: 'Gemini 2.0 Flash',
    provider: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    modelId: 'gemini-2.0-flash',
    purposes: ['explain', 'chat', 'generate'],
    supportsJson: false,
  },
];

const state = {
  students: [],
  questions: [],
  selectedQuestions: new Set(),
  categories: [],
  models: [],
  aiStatus: null,
  import: {
    file: null,
    jobId: null,
    drafts: [],
    failed: [],
    warnings: [],
    selected: new Set(),
  },
};

function switchTab(tab) {
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });
  for (const name of ['overview', 'students', 'quality', 'questions', 'categories', 'import', 'usage', 'ai']) {
    document.getElementById(`tab-${name}`).hidden = name !== tab;
  }
}

function renderOverview(stats) {
  document.getElementById('admin-overview').innerHTML = `
    <div class="stat"><strong>${stats.users}</strong><span>学生账号</span></div>
    <div class="stat"><strong>${stats.publicQuestions}</strong><span>公共题</span></div>
    <div class="stat"><strong>${stats.privateQuestions}</strong><span>学生私有题</span></div>
    <div class="stat"><strong>${stats.aiCalls}</strong><span>AI 调用</span></div>
  `;
}

async function loadStats() {
  try {
    renderOverview(await api('/api/stats/admin'));
  } catch (error) {
    toast(error.message, 'error');
  }
}

function renderStudents() {
  const body = document.getElementById('student-body');
  if (!state.students.length) {
    body.innerHTML = '<tr><td colspan="8"><div class="admin-empty">还没有学生账号。点击“新增学生”创建。</div></td></tr>';
    return;
  }

  body.innerHTML = state.students
    .map(
      (student) => `
        <tr>
          <td class="muted">#${student.id}</td>
          <td><a class="student-link" href="/student-view.html?id=${student.id}&name=${encodeURIComponent(student.username)}" target="_blank" rel="noopener" title="在新页面打开该学生的学生端视图">${escapeHtml(student.username)}</a></td>
          <td><span class="tag ${student.status === 'active' ? 'tag--ink' : ''}">${student.status === 'active' ? '正常' : '已禁用'}</span></td>
          <td>${student.answered}</td>
          <td>${student.answered ? formatPercent(student.rate) : '—'}</td>
          <td>${student.wrongCount}${student.masteredCount ? `<span class="muted">（已掌握 ${student.masteredCount}）</span>` : ''}</td>
          <td>${student.lastActiveAt ? formatDate(student.lastActiveAt) : '—'}</td>
          <td class="actions">
            <div class="admin-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-action="detail" data-id="${student.id}">学习情况</button>
              <button class="btn btn-ghost btn-sm" type="button" data-action="password" data-id="${student.id}">重置密码</button>
              <button class="btn btn-ghost btn-sm" type="button" data-action="toggle" data-id="${student.id}">${student.status === 'active' ? '禁用' : '启用'}</button>
              <button class="btn btn-ghost btn-sm admin-danger" type="button" data-action="delete" data-id="${student.id}">删除</button>
            </div>
          </td>
        </tr>
      `,
    )
    .join('');
}

async function loadStudents() {
  const params = new URLSearchParams();
  const search = document.getElementById('student-search').value.trim();
  const status = document.getElementById('student-status-filter').value;
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  try {
    const data = await api(`/api/admin/students?${params.toString()}`);
    state.students = data.items;
    renderStudents();
  } catch (error) {
    document.getElementById('student-body').innerHTML = `<tr><td colspan="8"><div class="admin-empty">${escapeHtml(error.message)}</div></td></tr>`;
  }
}

function openStudentCreate() {
  const modal = openModal({
    title: '新增学生',
    body: `
      <div class="field">
        <label for="sf-username">用户名</label>
        <input class="input" id="sf-username" maxlength="20" placeholder="3-20 位字母、数字、下划线或中文">
      </div>
      <div class="field">
        <label for="sf-password">初始密码</label>
        <input class="input" id="sf-password" type="password" autocomplete="new-password" placeholder="至少 6 位">
      </div>
      <p class="error-text" id="sf-error" role="alert"></p>
    `,
    footer: `
      <button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>创建</button>
    `,
  });

  const root = modal.element;
  const error = root.querySelector('#sf-error');
  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);
  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    error.textContent = '';
    const username = root.querySelector('#sf-username').value.trim();
    const password = root.querySelector('#sf-password').value;
    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '创建中…';
    try {
      await api('/api/admin/students', { method: 'POST', body: { username, password } });
      toast('学生账号已创建');
      modal.close();
      await loadStudents();
      await loadStats();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = '创建';
    }
  });
}

function resetPassword(student) {
  const modal = openModal({
    title: `重置密码 · ${student.username}`,
    body: `
      <div class="field">
        <label for="pf-password">新密码</label>
        <input class="input" id="pf-password" type="password" autocomplete="new-password" placeholder="至少 6 位">
      </div>
      <p class="hint">重置后该学生的登录状态会立即失效，需要用新密码重新登录。</p>
      <p class="error-text" id="pf-error" role="alert"></p>
    `,
    footer: `
      <button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>重置</button>
    `,
  });

  const root = modal.element;
  const error = root.querySelector('#pf-error');
  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);
  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    error.textContent = '';
    const password = root.querySelector('#pf-password').value;
    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '重置中…';
    try {
      await api(`/api/admin/students/${student.id}/password`, { method: 'PATCH', body: { password } });
      toast('密码已重置');
      modal.close();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = '重置';
    }
  });
}

async function toggleStudentStatus(student) {
  const nextStatus = student.status === 'active' ? 'disabled' : 'active';
  if (nextStatus === 'disabled') {
    const ok = await confirmAction(`禁用后 ${student.username} 将无法登录，历史学习数据保留。继续吗？`, { confirmText: '禁用' });
    if (!ok) return;
  }
  try {
    await api(`/api/admin/students/${student.id}/status`, { method: 'PATCH', body: { status: nextStatus } });
    toast(nextStatus === 'disabled' ? '账号已禁用' : '账号已启用');
    await loadStudents();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function deleteStudent(student) {
  const ok = await confirmAction(
    `确定彻底删除学生「${student.username}」？其私有题目、练习与作答记录、错题本、导入记录会一并删除，且无法恢复。`,
    { confirmText: '删除学生' },
  );
  if (!ok) return;
  try {
    const result = await api(`/api/admin/students/${student.id}`, { method: 'DELETE' });
    const removed = result.removed || {};
    toast(
      `已删除学生，清理 ${removed.answers || 0} 条作答、${removed.wrongs || 0} 条错题、${removed.questions || 0} 道私有题`,
    );
    state.selectedQuestions.clear();
    await loadStudents();
    await loadQuestions();
    await loadStats();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function openRecommendation(student = null) {
  const categories = [...new Set(state.questions
    .filter((question) => question.visibility === 'public' && question.status === 'published')
    .map((question) => question.category)
    .filter(Boolean))];
  if (!categories.length) {
    toast('公共题库还没有可推荐的分类', 'error');
    return;
  }
  const modal = openModal({
    title: student ? `推荐练习 · ${student.username}` : '向全体学生推荐练习',
    body: `
      <div class="field"><label for="rec-category">公共题分类</label><select class="select" id="rec-category">${categories.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join('')}</select></div>
      <div class="field"><label for="rec-count">题量</label><input class="input" id="rec-count" type="number" min="1" max="50" value="10"></div>
      <div class="field"><label for="rec-note">推荐说明（可选）</label><textarea class="textarea" id="rec-note" maxlength="200" placeholder="例如：本周重点复习"></textarea></div>
      <p class="error-text" id="rec-error"></p>
    `,
    footer: '<button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button><button class="btn btn-primary btn-sm" type="button" data-save>发送推荐</button>',
  });
  const root = modal.element;
  root.querySelector('[data-cancel]').addEventListener('click', modal.close);
  root.querySelector('[data-save]').addEventListener('click', async () => {
    const button = root.querySelector('[data-save]');
    button.disabled = true;
    try {
      await api('/api/admin/recommendations', {
        method: 'POST',
        body: {
          userId: student?.id || null,
          category: root.querySelector('#rec-category').value,
          count: Number(root.querySelector('#rec-count').value),
          note: root.querySelector('#rec-note').value,
        },
      });
      toast(student ? '已向该学生发送推荐' : '已向全体学生发送推荐');
      modal.close();
    } catch (error) {
      root.querySelector('#rec-error').textContent = error.message;
      button.disabled = false;
    }
  });
}

async function openSessionDetail(student, sessionId) {
  try {
    const data = await api(`/api/admin/students/${student.id}/sessions/${sessionId}`);
    openModal({
      title: `练习详情 · ${student.username} · ${data.session.correctCount}/${data.session.total}`,
      wide: true,
      body: data.questions.map((question, index) => `
        <div class="session-question">
          <strong>${index + 1}. ${escapeHtml(question.stem)}</strong>
          <p>学生答案：${escapeHtml(question.userAnswer.join('、') || '未作答')}</p>
          <p>参考答案：${escapeHtml(question.answer.join('、'))}</p>
          <span class="tag ${question.isCorrect ? 'tag--ink' : question.needsReview ? '' : 'tag--brick'}">${question.needsReview ? '待自评' : question.isCorrect ? '答对' : '答错'}</span>
        </div>`).join(''),
      footer: '<button class="btn btn-secondary btn-sm" type="button" data-close>关闭</button>',
    });
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function openStudentDetail(student) {
  let data;
  try {
    data = await api(`/api/admin/students/${student.id}/detail?days=30`);
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  const totals = data.totals;
  const maxDay = Math.max(1, ...data.trend.map((item) => item.total));
  const trendRows = data.trend.length
    ? data.trend.slice(-10).map((item) => `<div class="insight-rate-row"><span>${item.day.slice(5)}</span><div class="insight-rate-track"><i style="--w:${Math.round((item.total / maxDay) * 100)}%"></i></div><strong>${item.total} 题</strong><small>${formatPercent(item.rate)}</small></div>`).join('')
    : '<div class="admin-empty">近 30 天还没有作答</div>';
  const categoryRows = data.byCategory.length
    ? data.byCategory.map((item) => `<tr><td>${escapeHtml(item.category)}</td><td>${item.total}</td><td>${item.correct}</td><td>${formatPercent(item.rate)}</td></tr>`).join('')
    : '<tr><td colspan="4"><div class="admin-empty">近 30 天还没有作答记录</div></td></tr>';
  const wrongRows = data.wrongQuestions.length
    ? data.wrongQuestions.map((item) => `<tr><td class="stem-cell">${escapeHtml(item.stem)}</td><td>${escapeHtml(item.category)}</td><td>${item.wrongCount}</td><td>${item.mastered ? '已掌握' : '未掌握'}</td></tr>`).join('')
    : '<tr><td colspan="4"><div class="admin-empty">暂无错题记录</div></td></tr>';
  const sessionRows = data.sessions.length
    ? data.sessions.map((item) => `<tr><td>${formatDate(item.submittedAt)}</td><td>${escapeHtml(formatMode(item.mode))}${item.category ? ` · ${escapeHtml(item.category)}` : ''}</td><td>${item.correctCount} / ${item.total}</td><td>${formatPercent(item.correctRate)}</td><td><button class="btn btn-ghost btn-sm" type="button" data-session="${item.id}">逐题查看</button></td></tr>`).join('')
    : '<tr><td colspan="5"><div class="admin-empty">还没有已提交的练习</div></td></tr>';

  const modal = openModal({
    title: `学习情况 · ${student.username}`,
    wide: true,
    body: `
      <div class="stat-strip">
        <div class="stat"><strong>${totals.total}</strong><span>累计答题</span></div>
        <div class="stat"><strong>${formatPercent(totals.rate)}</strong><span>总正确率</span></div>
        <div class="stat"><strong>${totals.unmastered}</strong><span>未掌握错题</span></div>
        <div class="stat"><strong>${totals.pendingReview}</strong><span>待自评</span></div>
      </div>
      <p class="hint">近 30 天：${data.period.total} 题，正确率 ${formatPercent(data.period.rate)}；已完成练习 ${totals.sessionCount} 次。</p>
      <h4 class="mt-16">学习趋势</h4>${trendRows}
      <h4 class="mt-16">分类掌握</h4><div class="table-wrap"><table class="ledger"><thead><tr><th>分类</th><th>题量</th><th>答对</th><th>正确率</th></tr></thead><tbody>${categoryRows}</tbody></table></div>
      <h4 class="mt-16">重点错题</h4><div class="table-wrap"><table class="ledger"><thead><tr><th>题目</th><th>分类</th><th>错误次数</th><th>状态</th></tr></thead><tbody>${wrongRows}</tbody></table></div>
      <h4 class="mt-16">最近练习</h4><div class="table-wrap"><table class="ledger"><thead><tr><th>提交时间</th><th>模式</th><th>得分</th><th>正确率</th><th>详情</th></tr></thead><tbody>${sessionRows}</tbody></table></div>
    `,
    footer: '<button class="btn btn-primary btn-sm" type="button" data-recommend>推荐练习</button><button class="btn btn-secondary btn-sm" type="button" data-close>关闭</button>',
  });
  modal.element.querySelector('[data-recommend]').addEventListener('click', () => openRecommendation(student));
  modal.element.querySelectorAll('[data-session]').forEach((button) => {
    button.addEventListener('click', () => openSessionDetail(student, Number(button.dataset.session)));
  });
}

function bindStudents() {
  document.getElementById('add-student-btn')?.addEventListener('click', openStudentCreate);
  document.getElementById('recommend-all-btn')?.addEventListener('click', () => openRecommendation());
  document.getElementById('student-status-filter')?.addEventListener('change', loadStudents);

  let searchTimer = null;
  document.getElementById('student-search')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadStudents, 200);
  });

  document.getElementById('student-body')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const student = state.students.find((item) => String(item.id) === String(button.dataset.id));
    if (!student) return;
    if (button.dataset.action === 'detail') openStudentDetail(student);
    else if (button.dataset.action === 'password') resetPassword(student);
    else if (button.dataset.action === 'toggle') toggleStudentStatus(student);
    else if (button.dataset.action === 'delete') deleteStudent(student);
  });
}

function questionCategories() {
  const managed = state.categories.map((category) => category.name);
  const fromQuestions = state.questions.map((question) => question.category).filter(Boolean);
  return [...new Set([...managed, ...fromQuestions])];
}

function refreshCategoryOptions() {
  const managed = state.categories.map((category) => category.name);
  const fromQuestions = state.questions.map((question) => question.category).filter(Boolean);
  const names = [...new Set([...managed, ...fromQuestions])];

  const filter = document.getElementById('admin-category');
  if (filter) {
    const current = filter.value;
    filter.innerHTML = '<option value="">全部分类</option>' + names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    filter.value = current;
  }
  const batch = document.getElementById('admin-batch-category');
  if (batch) {
    const current = batch.value;
    batch.innerHTML =
      '<option value="">统一分类</option>' + names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    batch.value = current;
  }
}

function renderQuestions() {
  const body = document.getElementById('admin-question-body');
  if (!state.questions.length) {
    body.innerHTML = '<tr><td colspan="7"><div class="admin-empty">没有符合条件的题目</div></td></tr>';
    syncBatchBar();
    return;
  }

  body.innerHTML = state.questions
    .map((question) => {
      const isPublic = question.visibility === 'public';
      const actions = isPublic
        ? `
          <button class="btn btn-ghost btn-sm" type="button" data-action="edit" data-id="${question.id}">编辑</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="toggle" data-id="${question.id}">${question.status === 'published' ? '下架' : '上架'}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="disable" data-id="${question.id}">禁用</button>
          <button class="btn btn-ghost btn-sm admin-danger" type="button" data-action="delete" data-id="${question.id}">删除</button>
        `
        : `
          <button class="btn btn-ghost btn-sm" type="button" data-action="view" data-id="${question.id}">查看</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="disable" data-id="${question.id}">禁用</button>
          <button class="btn btn-ghost btn-sm" type="button" data-action="promote" data-id="${question.id}">收录</button>
          <button class="btn btn-ghost btn-sm admin-danger" type="button" data-action="delete" data-id="${question.id}">删除</button>
        `;
      const checked = state.selectedQuestions.has(question.id);

      return `
        <tr class="${checked ? 'is-selected' : ''}">
          <td class="bank-select"><input type="checkbox" data-select="${question.id}" aria-label="选择题 ${question.id}" ${checked ? 'checked' : ''}></td>
          <td class="muted">#${question.id}</td>
          <td class="stem-cell" style="max-width:480px;">${escapeHtml(question.stem)}</td>
          <td>${isPublic ? '公共' : `学生 ${escapeHtml(question.ownerName || '')}`}</td>
          <td>${escapeHtml(question.category)}</td>
          <td><span class="tag ${question.status === 'published' ? 'tag--ink' : ''}">${STATUS_LABELS[question.status] || question.status}</span></td>
          <td class="actions"><div class="admin-actions">${actions}</div></td>
        </tr>
      `;
    })
    .join('');

  syncBatchBar();
}

function syncBatchBar() {
  const bar = document.getElementById('admin-batch');
  if (!bar) return;
  const count = state.selectedQuestions.size;
  bar.hidden = count === 0;
  const counter = document.getElementById('admin-batch-count');
  if (counter) counter.textContent = String(count);
  const all = document.getElementById('admin-q-select-all');
  if (all) {
    const total = state.questions.length;
    all.checked = total > 0 && state.questions.every((question) => state.selectedQuestions.has(question.id));
    all.indeterminate = count > 0 && !all.checked;
  }
}

async function runBatchQuestionAction(action) {
  const ids = [...state.selectedQuestions];
  if (!ids.length) return;

  const body = { ids, action };
  if (action === 'category') {
    body.category = document.getElementById('admin-batch-category')?.value || '';
    if (!body.category) {
      toast('请先选择统一分类', 'error');
      return;
    }
  }
  if (action === 'disable') {
    const ok = await confirmAction(`确定禁用选中的 ${ids.length} 道题？学生将不再抽到，历史记录保留。`, {
      confirmText: '批量禁用',
    });
    if (!ok) return;
  }
  if (action === 'delete') {
    const ok = await confirmAction(
      `确定彻底删除选中的 ${ids.length} 道题？相关作答记录、错题本条目和 AI 讲解会一并删除，学情数据立即更新，且无法恢复。`,
      { confirmText: '彻底删除' },
    );
    if (!ok) return;
  }

  const buttons = document.querySelectorAll('#admin-batch [data-batch]');
  buttons.forEach((button) => {
    button.disabled = true;
  });
  try {
    const result = await api('/api/admin/questions/batch', { method: 'POST', body });
    if (action === 'category') toast(`已将 ${result.updated} 道题归入「${body.category}」`);
    else if (action === 'delete') {
      toast(
        `已删除 ${result.deleted} 道题${result.removedAnswers ? `，清理 ${result.removedAnswers} 条作答记录` : ''}${result.removedWrongs ? `、${result.removedWrongs} 条错题记录` : ''}`,
      );
    } else {
      const label = action === 'publish' ? '上架' : action === 'unpublish' ? '下架' : '禁用';
      toast(`已${label} ${result.updated} 道题${result.skipped ? `，跳过 ${result.skipped} 道学生私有题` : ''}`);
    }
    state.selectedQuestions.clear();
    await loadQuestions();
    await loadStats();
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    buttons.forEach((button) => {
      button.disabled = false;
    });
  }
}

async function loadQuestions() {
  const params = new URLSearchParams();
  const scope = document.getElementById('admin-scope').value;
  const status = document.getElementById('admin-status').value;
  const category = document.getElementById('admin-category')?.value || '';
  const search = document.getElementById('admin-search').value.trim();
  if (scope) params.set('scope', scope);
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (search) params.set('search', search);
  try {
    const data = await api(`/api/admin/questions?${params.toString()}`);
    state.selectedQuestions.clear();
    state.questions = data.items;
    renderQuestions();
    refreshCategoryOptions();
  } catch (error) {
    document.getElementById('admin-question-body').innerHTML = `<tr><td colspan="7"><div class="admin-empty">${escapeHtml(error.message)}</div></td></tr>`;
  }
}

function findQuestion(id) {
  return state.questions.find((question) => String(question.id) === String(id));
}

function openAdminCreate() {
  openQuestionForm({
    title: '新增公共题',
    categories: questionCategories(),
    onSubmit: async (payload) => {
      await api('/api/admin/questions', { method: 'POST', body: { ...payload, status: 'hidden' } });
      toast('已保存到公共题库，默认下架');
      await loadQuestions();
      await loadStats();
    },
  });
}

function openAdminEdit(question) {
  openQuestionForm({
    title: '编辑公共题',
    initial: question,
    categories: questionCategories(),
    onSubmit: async (payload) => {
      await api(`/api/admin/questions/${question.id}`, { method: 'PUT', body: payload });
      toast('已保存');
      await loadQuestions();
    },
  });
}

function viewPrivate(question) {
  const options = question.options
    .map((option) => `<div class="wrong-option ${question.answer.includes(option.key) ? 'is-correct' : ''}"><span class="key">${option.key}</span><span>${escapeHtml(option.text)}</span></div>`)
    .join('');
  openModal({
    title: '学生私有题（只读）',
    body: `
      <div class="question-type-line"><span class="tag tag--brick">${formatType(question.type)}</span><span>${escapeHtml(question.category)}</span></div>
      <h3 class="review-stem">${escapeHtml(question.stem)}</h3>
      ${options}
      <div class="wrong-answer mt-16"><span>正确答案：<strong>${escapeHtml(question.answer.join('、'))}</strong></span></div>
      <div class="review-analysis"><strong>解析</strong><br>${escapeHtml(question.analysis || '暂无解析')}</div>
    `,
    footer: '<button class="btn btn-secondary btn-sm" type="button" data-close>关闭</button>',
  });
}

async function deleteQuestion(question) {
  const ok = await confirmAction(
    '确定彻底删除这道题？相关的作答记录、错题本条目和 AI 讲解会一并删除，学情数据会立即更新，且无法恢复。',
    { confirmText: '彻底删除' },
  );
  if (!ok) return;
  try {
    const result = await api(`/api/admin/questions/${question.id}`, { method: 'DELETE' });
    const removed = result.removed || {};
    toast(
      `已删除题目${removed.answers ? `，清理 ${removed.answers} 条作答记录` : ''}${removed.wrongs ? `、${removed.wrongs} 条错题记录` : ''}`,
    );
    state.selectedQuestions.delete(question.id);
    await loadQuestions();
    await loadStats();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function setStatus(question, status) {
  try {
    await api(`/api/admin/questions/${question.id}/status`, { method: 'PATCH', body: { status } });
    toast(status === 'published' ? '已上架' : status === 'hidden' ? '已下架' : '已禁用');
    await loadQuestions();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function promote(question) {
  const ok = await confirmAction('收录后会复制一份公共题，默认下架，原私有题保留。继续吗？', { confirmText: '收录' });
  if (!ok) return;
  try {
    await api(`/api/admin/questions/${question.id}/promote`, { method: 'POST' });
    toast('已收录为公共题，默认下架');
    await loadQuestions();
    await loadStats();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function bindQuestions() {
  document.getElementById('admin-add-btn')?.addEventListener('click', openAdminCreate);
  document.getElementById('admin-import-shortcut')?.addEventListener('click', () => switchTab('import'));

  for (const id of ['admin-scope', 'admin-status', 'admin-category']) {
    document.getElementById(id)?.addEventListener('change', loadQuestions);
  }
  let searchTimer = null;
  document.getElementById('admin-search')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadQuestions, 200);
  });

  document.getElementById('admin-question-body')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const question = findQuestion(button.dataset.id);
    if (!question) return;
    if (button.dataset.action === 'edit') openAdminEdit(question);
    else if (button.dataset.action === 'view') viewPrivate(question);
    else if (button.dataset.action === 'toggle') setStatus(question, question.status === 'published' ? 'hidden' : 'published');
    else if (button.dataset.action === 'disable') {
      const ok = await confirmAction('禁用后学生将不再抽到这道题，历史记录保留。继续吗？', { confirmText: '禁用' });
      if (ok) setStatus(question, 'disabled');
    } else if (button.dataset.action === 'promote') promote(question);
    else if (button.dataset.action === 'delete') deleteQuestion(question);
  });

  document.getElementById('admin-question-body')?.addEventListener('change', (event) => {
    const input = event.target.closest('[data-select]');
    if (!input) return;
    const id = Number(input.dataset.select);
    if (input.checked) state.selectedQuestions.add(id);
    else state.selectedQuestions.delete(id);
    input.closest('tr')?.classList.toggle('is-selected', input.checked);
    syncBatchBar();
  });

  document.getElementById('admin-q-select-all')?.addEventListener('change', (event) => {
    const checked = event.target.checked;
    for (const question of state.questions) {
      if (checked) state.selectedQuestions.add(question.id);
      else state.selectedQuestions.delete(question.id);
    }
    renderQuestions();
  });

  document.getElementById('admin-batch-clear')?.addEventListener('click', () => {
    state.selectedQuestions.clear();
    renderQuestions();
  });

  document.getElementById('admin-batch')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-batch]');
    if (button) runBatchQuestionAction(button.dataset.batch);
  });
}

function renderCategories() {
  const body = document.getElementById('category-body');
  if (!body) return;
  if (!state.categories.length) {
    body.innerHTML = '<tr><td colspan="6"><div class="admin-empty">还没有分类，点击“新增分类”创建。</div></td></tr>';
    return;
  }
  body.innerHTML = state.categories
    .map(
      (category) => `
        <tr>
          <td><strong>${escapeHtml(category.name)}</strong></td>
          <td class="muted">${escapeHtml(category.note || '—')}</td>
          <td>${category.total}</td>
          <td>${category.publicCount}</td>
          <td>${category.publishedCount}</td>
          <td class="actions"><div class="admin-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-cat-action="rename" data-id="${category.id}">重命名</button>
            <button class="btn btn-ghost btn-sm" type="button" data-cat-action="merge" data-id="${category.id}">合并</button>
            <button class="btn btn-ghost btn-sm" type="button" data-cat-action="delete" data-id="${category.id}">删除</button>
          </div></td>
        </tr>
      `,
    )
    .join('');
}

async function loadCategories() {
  try {
    const data = await api('/api/admin/categories');
    state.categories = data.items || [];
    renderCategories();
    refreshCategoryOptions();
  } catch (error) {
    const body = document.getElementById('category-body');
    if (body) body.innerHTML = `<tr><td colspan="6"><div class="admin-empty">${escapeHtml(error.message)}</div></td></tr>`;
  }
}

function openCategoryForm(category = null) {
  const modal = openModal({
    title: category ? `重命名分类 · ${category.name}` : '新增分类',
    body: `
      <div class="field">
        <label for="cf-name">分类名称</label>
        <input class="input" id="cf-name" maxlength="40" value="${escapeHtml(category?.name || '')}" placeholder="例如：操作系统">
      </div>
      <div class="field">
        <label for="cf-note">备注（可选）</label>
        <input class="input" id="cf-note" maxlength="200" value="${escapeHtml(category?.note || '')}">
      </div>
      <p class="hint">${category ? '重命名会同步更新所有题目、练习记录和推荐任务中的分类名称。' : '新建分类后，可在导入或编辑题目时选用。'}</p>
      <p class="error-text" id="cf-error" role="alert"></p>
    `,
    footer: '<button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button><button class="btn btn-primary btn-sm" type="button" data-save>保存</button>',
  });
  const root = modal.element;
  const error = root.querySelector('#cf-error');
  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);
  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    error.textContent = '';
    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '保存中…';
    try {
      const payload = { name: root.querySelector('#cf-name').value, note: root.querySelector('#cf-note').value };
      if (category) await api(`/api/admin/categories/${category.id}`, { method: 'PATCH', body: payload });
      else await api('/api/admin/categories', { method: 'POST', body: payload });
      toast(category ? '分类已更新' : '分类已创建');
      modal.close();
      await loadCategories();
      await loadQuestions();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = '保存';
    }
  });
}

function openMergeModal(source) {
  const targets = state.categories.filter((category) => category.id !== source.id);
  if (!targets.length) {
    toast('没有可合并的目标分类', 'error');
    return;
  }
  const modal = openModal({
    title: `合并分类 · ${source.name}`,
    body: `
      <p class="hint">将分类「${escapeHtml(source.name)}」下的题目、练习记录和推荐任务合并到目标分类，然后删除原分类。</p>
      <div class="field">
        <label for="mg-target">目标分类</label>
        <select class="select" id="mg-target">${targets
          .map((category) => `<option value="${category.id}">${escapeHtml(category.name)}（${category.total} 题）</option>`)
          .join('')}</select>
      </div>
      <p class="error-text" id="mg-error" role="alert"></p>
    `,
    footer: '<button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button><button class="btn btn-primary btn-sm" type="button" data-save>合并</button>',
  });
  const root = modal.element;
  const error = root.querySelector('#mg-error');
  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);
  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    error.textContent = '';
    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '合并中…';
    try {
      await api('/api/admin/categories/merge', {
        method: 'POST',
        body: { sourceId: source.id, targetId: Number(root.querySelector('#mg-target').value) },
      });
      toast('分类已合并');
      modal.close();
      await loadCategories();
      await loadQuestions();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = '合并';
    }
  });
}

function bindCategories() {
  document.getElementById('category-add-btn')?.addEventListener('click', () => openCategoryForm());
  document.getElementById('category-body')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-cat-action]');
    if (!button) return;
    const category = state.categories.find((item) => String(item.id) === String(button.dataset.id));
    if (!category) return;
    if (button.dataset.catAction === 'rename') {
      openCategoryForm(category);
    } else if (button.dataset.catAction === 'merge') {
      openMergeModal(category);
    } else if (button.dataset.catAction === 'delete') {
      const ok = await confirmAction(`删除分类「${category.name}」后，其下题目会归入「未分类」。继续吗？`, { confirmText: '删除' });
      if (!ok) return;
      try {
        await api(`/api/admin/categories/${category.id}`, { method: 'DELETE' });
        toast('分类已删除');
        await loadCategories();
        await loadQuestions();
      } catch (error) {
        toast(error.message, 'error');
      }
    }
  });
}

function renderImportPreview() {
  const preview = document.getElementById('admin-import-preview');
  const count = document.getElementById('admin-import-count');
  const confirm = document.getElementById('admin-import-confirm');
  const { drafts, failed, warnings, selected } = state.import;
  const unified = document.getElementById('admin-import-category')?.value.trim() || '';

  if (!drafts.length && !failed.length) {
    preview.innerHTML = '';
    count.textContent = '解析后在这里预览';
    confirm.disabled = true;
    return;
  }

  preview.innerHTML = `
    ${warnings.length ? `<div class="import-warning">${warnings.map(escapeHtml).join('<br>')}</div>` : ''}
    ${failed.length ? `<div class="import-warning">有 ${failed.length} 条未通过，需修改或重新导入。</div>` : ''}
    <div class="import-preview">
      <div class="import-preview-head">
        <label class="answer-check"><input type="checkbox" id="admin-imp-all" ${selected.size === drafts.length && drafts.length ? 'checked' : ''}>全选通过项</label>
        <span>通过 ${drafts.length} 条 · 失败 ${failed.length} 条</span>
      </div>
      ${drafts
        .map(
          (draft, index) => `
            <div class="import-row">
              <input type="checkbox" data-import-select="${index}" ${selected.has(index) ? 'checked' : ''}>
              <div>
                <div class="stem">${escapeHtml(draft.stem)}</div>
                <div>${formatType(draft.type)} · ${escapeHtml(unified || draft.category || '未分类')}${unified ? '<span class="muted">（统一）</span>' : ''}</div>
              </div>
              <span class="category">${escapeHtml(unified || draft.category || '')}</span>
              <span>${draft.source === 'ai' ? 'AI' : '规则'}</span>
              <button type="button" class="row-action" data-import-edit="${index}">编辑</button>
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

  preview.querySelector('#admin-imp-all')?.addEventListener('change', (event) => {
    state.import.selected = event.target.checked ? new Set(drafts.map((_, index) => index)) : new Set();
    renderImportPreview();
  });

  preview.querySelectorAll('[data-import-select]').forEach((input) => {
    input.addEventListener('change', () => {
      const index = Number(input.dataset.importSelect);
      if (input.checked) state.import.selected.add(index);
      else state.import.selected.delete(index);
      renderImportPreview();
    });
  });

  preview.querySelectorAll('[data-import-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.importEdit);
      openQuestionForm({
        title: '编辑导入草稿',
        initial: drafts[index],
        categories: drafts.map((draft) => draft.category).filter(Boolean),
        onSubmit: async (payload) => {
          drafts[index] = { ...drafts[index], ...payload };
          renderImportPreview();
        },
      });
    });
  });

  count.textContent = `已选 ${selected.size} / ${drafts.length} 条`;
  confirm.disabled = selected.size === 0;
}

function bindImport() {
  const fileInput = document.getElementById('admin-import-file');
  const dropZone = document.getElementById('admin-import-drop');
  const fileCard = document.getElementById('admin-import-file-card');
  const fileName = document.getElementById('admin-import-file-name');
  const fileMeta = document.getElementById('admin-import-file-meta');
  const fileRemove = document.getElementById('admin-import-file-remove');
  const fileProgress = document.getElementById('admin-import-file-progress');
  const start = document.getElementById('admin-import-start');
  const progress = document.getElementById('admin-import-progress');
  const progressText = document.getElementById('admin-import-progress-text');
  const confirm = document.getElementById('admin-import-confirm');
  const categoryInput = document.getElementById('admin-import-category');

  enhanceFloatingLabels(document.getElementById('tab-import'));
  attachAutocomplete(categoryInput, () => state.categories.map((category) => category.name));

  const setFile = (nextFile) => {
    state.import.file = nextFile;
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

  fileRemove?.addEventListener('click', (event) => {
    event.stopPropagation();
    setFile(null);
    document.getElementById('admin-import-preview').innerHTML = '';
    document.getElementById('admin-import-count').textContent = '解析后在这里预览';
    confirm.disabled = true;
    start.textContent = '开始解析';
  });

  categoryInput?.addEventListener('input', () => {
    if (state.import.drafts.length) renderImportPreview();
  });

  start?.addEventListener('click', async () => {
    if (!state.import.file) return;
    const mode = document.querySelector('input[name="admin-imp-mode"]:checked')?.value || 'rule';
    const formData = new FormData();
    formData.append('file', state.import.file);
    formData.append('parseMode', mode);

    start.disabled = true;
    start.textContent = '解析中…';
    progress.classList.remove('hidden');
    progressText.textContent =
      mode === 'ai' ? '正在提取文本并请求 AI 解析…' : '正在提取文本并规则解析…';
    document.getElementById('admin-import-preview').innerHTML = '';
    fileProgress.hidden = false;
    fileProgress.firstElementChild.style.setProperty('--w', '0%');

    try {
      const data = await uploadWithProgress('/api/admin/import', formData, (ratio) => {
        fileProgress.firstElementChild.style.setProperty(
          '--w',
          `${Math.round(Math.min(ratio, 1) * 100)}%`,
        );
      });
      fileProgress.firstElementChild.style.setProperty('--w', '100%');
      state.import.jobId = data.job.id;
      state.import.drafts = data.drafts || [];
      state.import.failed = data.failed || [];
      state.import.warnings = data.warnings || [];
      state.import.selected = new Set(state.import.drafts.map((_, index) => index));
      progress.classList.add('hidden');
      start.textContent = '重新解析';
      renderImportPreview();
    } catch (error) {
      progress.classList.add('hidden');
      fileProgress.hidden = true;
      start.disabled = false;
      start.textContent = '开始解析';
      document.getElementById('admin-import-preview').innerHTML = `<div class="import-warning">${escapeHtml(error.message)}</div>`;
    }
  });

  confirm?.addEventListener('click', async () => {
    if (!state.import.jobId || !state.import.selected.size) return;
    confirm.disabled = true;
    confirm.textContent = '导入中…';
    try {
      const category = document.getElementById('admin-import-category')?.value.trim() || '';
      const result = await api(`/api/admin/import/${state.import.jobId}/confirm`, {
        method: 'POST',
        body: { indexes: [...state.import.selected], questions: state.import.drafts, category },
      });
      toast(`已导入 ${result.imported} 道题${result.skipped.length ? `，跳过 ${result.skipped.length} 道` : ''}`);
      state.import = { file: null, jobId: null, drafts: [], failed: [], warnings: [], selected: new Set() };
      setFile(null);
      categoryInput.value = '';
      start.textContent = '开始解析';
      start.disabled = true;
      progress.classList.add('hidden');
      document.getElementById('admin-import-preview').innerHTML = '';
      document.getElementById('admin-import-count').textContent = '解析后在这里预览';
      confirm.textContent = '确认导入';
      confirm.disabled = true;
      await loadCategories();
      await loadQuestions();
      await loadStats();
    } catch (error) {
      toast(error.message, 'error');
      confirm.disabled = false;
      confirm.textContent = '确认导入';
    }
  });
}

function renderAiStatus() {
  const element = document.getElementById('ai-status');
  const status = state.aiStatus;
  if (!status) {
    element.textContent = '正在读取 AI 配置';
    return;
  }
  if (!status.secretReady) {
    element.className = 'ai-status is-warning';
    element.innerHTML = 'AI_SECRET 未配置。可以保存本地 Ollama 等无 Key 模型，但保存 API Key 会失败。请在项目根目录 <code>.env</code> 中添加 <code>AI_SECRET=至少16位的随机字符串</code> 后重启服务。';
    return;
  }
  element.className = 'ai-status';
  element.textContent = status.configured
    ? `已配置 ${status.modelCount} 个模型，默认模型：${status.defaultModel?.name || '未设置'}。`
    : 'AI_SECRET 已就绪，但还没有登记模型。添加一个模型后，讲解、答疑和出题才可用。';
}

function renderModels() {
  const body = document.getElementById('model-body');
  if (!state.models.length) {
    body.innerHTML = '<tr><td colspan="6"><div class="admin-empty">还没有模型。点击“添加模型”，可以手动填写任意兼容接口。</div></td></tr>';
    return;
  }
  body.innerHTML = state.models
    .map(
      (model) => `
        <tr>
          <td><strong>${escapeHtml(model.name)}</strong></td>
          <td>
            <div class="model-provider">${escapeHtml(model.provider)}</div>
            <div>${escapeHtml(model.modelId)}</div>
          </td>
          <td><span class="model-key">${escapeHtml(model.apiKeyMasked || '未设置')}</span></td>
          <td>${(model.purposes || []).map((purpose) => PURPOSE_LABELS[purpose] || purpose).join(' / ')}</td>
          <td>
            ${model.isDefault ? '<span class="tag tag--brick">默认</span>' : ''}
            <span class="tag">${model.enabled ? '启用' : '停用'}</span>
          </td>
          <td class="actions">
            <div class="admin-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-model-test="${model.id}">测试连接</button>
              <button class="btn btn-ghost btn-sm" type="button" data-model-default="${model.id}">设为默认</button>
              <button class="btn btn-ghost btn-sm" type="button" data-model-edit="${model.id}">编辑</button>
              <button class="btn btn-ghost btn-sm" type="button" data-model-delete="${model.id}">删除</button>
            </div>
          </td>
        </tr>
      `,
    )
    .join('');
}

async function loadModels() {
  try {
    const data = await api('/api/admin/ai/models');
    state.models = data.items;
    state.aiStatus = data.status;
    renderAiStatus();
    renderModels();
  } catch (error) {
    document.getElementById('model-body').innerHTML = `<tr><td colspan="6"><div class="admin-empty">${escapeHtml(error.message)}</div></td></tr>`;
  }
}

function openModelForm(model = null) {
  const isEdit = Boolean(model);
  const purposes = new Set(model?.purposes || ['explain', 'chat']);
  const body = `
    <div class="preset-row" id="model-presets">
      ${PRESETS.map((preset, index) => `<button class="chip" type="button" data-preset="${index}">${preset.label}</button>`).join('')}
    </div>
    <div class="form-row">
      <div class="field">
        <label for="mf-name">显示名称</label>
        <input class="input" id="mf-name" maxlength="60" value="${escapeHtml(model?.name || '')}" placeholder="例如：DeepSeek Chat">
      </div>
      <div class="field">
        <label for="mf-provider">协议</label>
        <select class="select" id="mf-provider">
          <option value="openai" ${model?.provider === 'openai' ? 'selected' : ''}>OpenAI 兼容</option>
          <option value="anthropic" ${model?.provider === 'anthropic' ? 'selected' : ''}>Anthropic</option>
          <option value="gemini" ${model?.provider === 'gemini' ? 'selected' : ''}>Gemini</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="field">
        <label for="mf-base">Base URL</label>
        <input class="input" id="mf-base" value="${escapeHtml(model?.baseUrl || '')}" placeholder="https://api.deepseek.com">
      </div>
      <div class="field">
        <label for="mf-model">模型 ID</label>
        <input class="input" id="mf-model" value="${escapeHtml(model?.modelId || '')}" placeholder="deepseek-chat">
      </div>
    </div>
    <div class="field">
      <label for="mf-key">API Key</label>
      <input class="input" id="mf-key" type="password" autocomplete="new-password" placeholder="${isEdit ? '留空则不修改' : '本地 Ollama 可以留空'}">
      <p class="hint">${isEdit ? `当前 Key：${escapeHtml(model.apiKeyMasked || '未设置')}；留空则保留原 Key。` : 'Key 只保存在服务端，列表只显示脱敏结果。'}</p>
    </div>
    <div class="form-row">
      <div class="field">
        <label for="mf-temp">温度</label>
        <input class="input" id="mf-temp" type="number" min="0" max="2" step="0.1" value="${model?.temperature ?? 0.7}">
      </div>
      <div class="field">
        <label for="mf-tokens">最大 Tokens</label>
        <input class="input" id="mf-tokens" type="number" min="64" max="8000" value="${model?.maxTokens ?? 1200}">
      </div>
    </div>
    <div class="form-row">
      <div class="field">
        <label for="mf-timeout">超时（毫秒）</label>
        <input class="input" id="mf-timeout" type="number" min="5000" max="180000" value="${model?.timeoutMs ?? 60000}">
      </div>
      <div class="field">
        <label>用途</label>
        <div class="row">
          ${['explain', 'chat', 'generate']
            .map(
              (purpose) => `
                <label class="answer-check"><input type="checkbox" name="mf-purpose" value="${purpose}" ${purposes.has(purpose) ? 'checked' : ''}>${PURPOSE_LABELS[purpose]}</label>
              `,
            )
            .join('')}
        </div>
      </div>
    </div>
    <div class="row">
      <label class="answer-check"><input type="checkbox" id="mf-json" ${model?.supportsJson ? 'checked' : ''}>支持 JSON 模式</label>
      <label class="answer-check"><input type="checkbox" id="mf-enabled" ${model?.enabled !== false ? 'checked' : ''}>启用</label>
      <label class="answer-check"><input type="checkbox" id="mf-default" ${model?.isDefault ? 'checked' : ''}>设为默认</label>
    </div>
    <p class="error-text" id="mf-error" role="alert"></p>
  `;

  const modal = openModal({
    title: isEdit ? '编辑模型' : '添加模型',
    body,
    wide: true,
    footer: `
      <button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>${isEdit ? '保存' : '添加'}</button>
    `,
  });

  const root = modal.element;
  const error = root.querySelector('#mf-error');

  root.querySelector('#model-presets')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-preset]');
    if (!button) return;
    const preset = PRESETS[Number(button.dataset.preset)];
    root.querySelector('#mf-name').value = preset.name;
    root.querySelector('#mf-provider').value = preset.provider;
    root.querySelector('#mf-base').value = preset.baseUrl;
    root.querySelector('#mf-model').value = preset.modelId;
    root.querySelector('#mf-json').checked = Boolean(preset.supportsJson);
    root.querySelectorAll('[name="mf-purpose"]').forEach((input) => {
      input.checked = preset.purposes.includes(input.value);
    });
  });

  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);

  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    error.textContent = '';
    const payload = {
      name: root.querySelector('#mf-name').value.trim(),
      provider: root.querySelector('#mf-provider').value,
      baseUrl: root.querySelector('#mf-base').value.trim(),
      modelId: root.querySelector('#mf-model').value.trim(),
      apiKey: root.querySelector('#mf-key').value.trim(),
      temperature: Number(root.querySelector('#mf-temp').value),
      maxTokens: Number(root.querySelector('#mf-tokens').value),
      timeoutMs: Number(root.querySelector('#mf-timeout').value),
      purposes: [...root.querySelectorAll('[name="mf-purpose"]:checked')].map((input) => input.value),
      supportsJson: root.querySelector('#mf-json').checked,
      enabled: root.querySelector('#mf-enabled').checked,
      isDefault: root.querySelector('#mf-default').checked,
    };
    if (!payload.name || !payload.baseUrl || !payload.modelId) {
      error.textContent = '名称、Base URL 和模型 ID 必填';
      return;
    }
    if (!payload.purposes.length) {
      error.textContent = '至少选择一个用途';
      return;
    }

    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '保存中…';
    try {
      if (isEdit) await api(`/api/admin/ai/models/${model.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/ai/models', { method: 'POST', body: payload });
      toast(isEdit ? '模型已保存' : '模型已添加');
      modal.close();
      await loadModels();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = isEdit ? '保存' : '添加';
    }
  });
}

function bindAi() {
  document.getElementById('add-model-btn')?.addEventListener('click', () => openModelForm());

  document.getElementById('model-body')?.addEventListener('click', async (event) => {
    const test = event.target.closest('[data-model-test]');
    if (test) {
      test.disabled = true;
      test.textContent = '测试中…';
      try {
        const result = await api(`/api/admin/ai/models/${test.dataset.modelTest}/test`, { method: 'POST' });
        if (result.ok) toast(`连接成功，延迟 ${result.latencyMs}ms：${result.reply}`);
        else toast(result.error || '连接失败', 'error');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        test.disabled = false;
        test.textContent = '测试连接';
      }
      return;
    }

    const defaultButton = event.target.closest('[data-model-default]');
    if (defaultButton) {
      try {
        await api(`/api/admin/ai/models/${defaultButton.dataset.modelDefault}/default`, { method: 'PATCH' });
        toast('已设为默认模型');
        await loadModels();
      } catch (error) {
        toast(error.message, 'error');
      }
      return;
    }

    const edit = event.target.closest('[data-model-edit]');
    if (edit) {
      const model = state.models.find((item) => String(item.id) === String(edit.dataset.modelEdit));
      if (model) openModelForm(model);
      return;
    }

    const remove = event.target.closest('[data-model-delete]');
    if (remove) {
      const ok = await confirmAction('删除这个模型？已缓存的 AI 讲解会一并删除。', { confirmText: '删除' });
      if (!ok) return;
      try {
        await api(`/api/admin/ai/models/${remove.dataset.modelDelete}`, { method: 'DELETE' });
        toast('模型已删除');
        await loadModels();
      } catch (error) {
        toast(error.message, 'error');
      }
    }
  });

  document.getElementById('ai-gen-btn')?.addEventListener('click', async () => {
    const text = document.getElementById('ai-gen-text').value.trim();
    if (text.length < 20) {
      toast('请粘贴至少 20 字的资料');
      return;
    }
    const button = document.getElementById('ai-gen-btn');
    button.disabled = true;
    button.textContent = '生成中…';
    try {
      const data = await api('/api/admin/ai/generate', {
        method: 'POST',
        body: { text, count: Number(document.getElementById('ai-gen-count').value) || 5 },
      });
      renderGenPreview(data.drafts, data.failed);
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      button.disabled = false;
      button.textContent = '生成草稿';
    }
  });
}

function renderGenPreview(drafts, failed) {
  const preview = document.getElementById('ai-gen-preview');
  if (!drafts.length && !failed.length) {
    preview.innerHTML = '<div class="admin-empty">没有生成可用的题目</div>';
    return;
  }
  const selected = new Set(drafts.map((_, index) => index));
  preview.innerHTML = `
    ${failed.length ? `<div class="import-warning">${failed.length} 条未通过校验，已忽略。</div>` : ''}
    ${drafts
      .map(
        (draft, index) => `
          <div class="gen-row">
            <input type="checkbox" data-gen-select="${index}" checked>
            <div>
              <div class="stem">${escapeHtml(draft.stem)}</div>
              <div>${escapeHtml((draft.answer || []).join('、'))}</div>
            </div>
            <span class="gen-type">${formatType(draft.type)}</span>
            <span>${escapeHtml(draft.category || '')}</span>
          </div>
        `,
      )
      .join('')}
    <div class="import-actions">
      <span class="tiny">导入后为下架公共题</span>
      <button class="btn btn-primary btn-sm" type="button" id="gen-import">导入选中题</button>
    </div>
  `;

  preview.querySelectorAll('[data-gen-select]').forEach((input) => {
    input.addEventListener('change', () => {
      const index = Number(input.dataset.genSelect);
      if (input.checked) selected.add(index);
      else selected.delete(index);
    });
  });

  preview.querySelector('#gen-import')?.addEventListener('click', async () => {
    const button = preview.querySelector('#gen-import');
    button.disabled = true;
    button.textContent = '导入中…';
    let imported = 0;
    let failedCount = 0;
    for (const index of selected) {
      try {
        await api('/api/admin/questions', {
          method: 'POST',
          body: { ...drafts[index], status: 'hidden' },
        });
        imported += 1;
      } catch {
        failedCount += 1;
      }
    }
    toast(`已导入 ${imported} 道题${failedCount ? `，${failedCount} 道失败` : ''}`);
    preview.innerHTML = '';
    await loadQuestions();
    await loadStats();
  });
}

function bindTabs() {
  document.getElementById('admin-tabs')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (button) switchTab(button.dataset.tab);
  });
}

async function init() {
  try {
    await requireLogin({ admin: true });
  } catch {
    return;
  }
  renderNav('admin');
  renderFooter();
  bindTabs();
  await initAdminInsights();
  bindStudents();
  bindQuestions();
  bindCategories();
  bindImport();
  bindAi();

  await loadStats();
  await loadStudents();
  await loadCategories();
  await loadQuestions();
  await loadModels();
}

init();
