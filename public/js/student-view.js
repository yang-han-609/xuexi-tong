import { api, getUser } from './api.js';
import {
  escapeHtml,
  formatDate,
  formatMode,
  formatPercent,
  formatType,
  toast,
} from './common.js';

const params = new URLSearchParams(location.search);
const studentId = Number(params.get('id'));
const presetName = params.get('name') || '';
const currentUser = getUser();

if (!currentUser) {
  location.replace(`/login.html?next=${encodeURIComponent(location.pathname + location.search)}`);
} else if (currentUser.role !== 'admin') {
  location.replace('/index.html');
} else if (!studentId) {
  location.replace('/admin.html');
}

let days = 30;
let student = null;

function el(id) {
  return document.getElementById(id);
}

function formatAnswer(value) {
  if (Array.isArray(value)) return value.filter((item) => item !== '').join('、') || '未作答';
  if (value === null || value === undefined || value === '') return '未作答';
  return String(value);
}

function dayList(count) {
  const list = [];
  const today = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    list.push(date.toISOString().slice(0, 10));
  }
  return list;
}

function renderStats(totals) {
  const items = [
    [totals.total, '累计答题'],
    [totals.total ? formatPercent(totals.rate) : '—', '总正确率'],
    [totals.unmastered, '未掌握错题'],
    [totals.sessionCount, '已完成练习'],
    [totals.pendingReview, '待自评简答'],
  ];
  el('sv-stats').innerHTML = items
    .map(([value, label]) => `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`)
    .join('');
}

function renderTrend(trend) {
  const map = new Map(trend.map((row) => [row.day, row]));
  const list = dayList(days).map((day) => map.get(day) || { day, total: 0, correct: 0, rate: 0 });
  const max = Math.max(1, ...list.map((row) => row.total));
  el('sv-trend').innerHTML = `<div class="insight-trend">${list
    .map(
      (row) => `
      <div class="insight-day" title="${row.day}：${row.total} 题，正确率 ${formatPercent(row.rate)}">
        <span>${row.total || ''}</span>
        <i style="--h:${Math.max(2, Math.round((row.total / max) * 100))}%"></i>
        <small>${days === 7 ? row.day.slice(5) : row.day.slice(8)}</small>
      </div>`,
    )
    .join('')}</div>`;
}

function renderCategories(items) {
  if (!items.length) {
    el('sv-categories').innerHTML = '<div class="sv-empty">该周期内还没有作答记录</div>';
    return;
  }
  el('sv-categories').innerHTML = items
    .map(
      (item) => `
      <div class="insight-rate-row">
        <span>${escapeHtml(item.category || '未分类')}</span>
        <div class="insight-rate-track"><i style="--w:${Math.round((item.rate || 0) * 100)}%"></i></div>
        <strong>${formatPercent(item.rate)}</strong>
        <small>${item.total} 题</small>
      </div>`,
    )
    .join('');
}

function renderWrong(items) {
  if (!items.length) {
    el('sv-wrong').innerHTML = '<div class="sv-empty">错题本是空的</div>';
    return;
  }
  el('sv-wrong').innerHTML = items
    .map(
      (item) => `
      <div class="sv-wrong-item">
        <p class="sv-wrong-stem">${escapeHtml(item.stem)}</p>
        <p class="tiny">${escapeHtml(item.category || '未分类')} · 错 ${item.wrongCount} 次 · ${item.mastered ? '已掌握' : '未掌握'}</p>
      </div>`,
    )
    .join('');
}

function renderSessions(items) {
  if (!items.length) {
    el('sv-sessions').innerHTML = '<tr><td colspan="7"><div class="sv-empty">还没有已提交的练习</div></td></tr>';
    return;
  }
  el('sv-sessions').innerHTML = items
    .map(
      (item) => `
      <tr>
        <td>${formatDate(item.submittedAt || item.startedAt)}</td>
        <td>${formatMode(item.mode)}</td>
        <td>${escapeHtml(item.category || '—')}</td>
        <td>${item.total}</td>
        <td>${formatPercent(item.correctRate)}</td>
        <td>${Math.max(1, Math.round((item.durationSec || 0) / 60))} 分钟</td>
        <td><button class="btn btn-ghost btn-sm" type="button" data-session="${item.id}">逐题查看</button></td>
      </tr>`,
    )
    .join('');
}

async function openSession(sessionId, button) {
  const panel = el('sv-session-detail');
  button.disabled = true;
  button.textContent = '加载中…';
  try {
    const data = await api(`/api/admin/students/${studentId}/sessions/${sessionId}`);
    if (!data) throw new Error('练习记录不存在');
    panel.innerHTML = `
      <div class="sv-session-detail">
        <div class="sv-session-head">
          <h3>练习 #${data.session.id} 作答明细</h3>
          <p class="tiny">${formatDate(data.session.submittedAt || data.session.startedAt)} · ${data.questions.length} 题 · 正确率 ${formatPercent(data.session.correctRate)}</p>
        </div>
        ${data.questions
          .map((question, index) => {
            const resultLabel = question.needsReview ? '待自评' : question.isCorrect ? '正确' : '错误';
            const resultClass = question.isCorrect ? 'is-ok' : question.needsReview ? '' : 'is-bad';
            return `
            <div class="sv-question">
              <div class="sv-question-head">
                <span class="tiny">第 ${index + 1} 题 · ${formatType(question.type)}${question.category ? ` · ${escapeHtml(question.category)}` : ''}</span>
                <span class="sv-result ${resultClass}">${resultLabel}</span>
              </div>
              <p class="sv-question-stem">${escapeHtml(question.stem)}</p>
              <p class="sv-answer-line">学生答案：${escapeHtml(formatAnswer(question.userAnswer))}</p>
              <p class="sv-answer-line">正确答案：${escapeHtml(formatAnswer(question.answer))}</p>
            </div>`;
          })
          .join('')}
      </div>`;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
    button.textContent = '逐题查看';
  }
}

async function loadStudentInfo() {
  try {
    const data = await api('/api/admin/students');
    student = (data.items || []).find((item) => Number(item.id) === studentId) || null;
  } catch {
    student = null;
  }
  const name = student?.username || presetName || `学生 #${studentId}`;
  el('sv-name').textContent = name;
  const meta = [];
  if (student?.status) meta.push(student.status === 'active' ? '账号正常' : '账号已禁用');
  if (student?.createdAt) meta.push(`注册于 ${formatDate(student.createdAt)}`);
  el('sv-meta').textContent = meta.join(' · ') || '学生个人学习档案';
  document.title = `${name} · 学生视角 · 学习TONG`;
}

async function load() {
  el('sv-period-note').textContent = `近 ${days} 天作答量`;
  try {
    const data = await api(`/api/admin/students/${studentId}/detail?days=${days}`);
    renderStats(data.totals);
    renderTrend(data.trend);
    renderCategories(data.byCategory);
    renderWrong(data.wrongQuestions);
    renderSessions(data.sessions);
    el('sv-session-detail').innerHTML = '';
  } catch (error) {
    toast(error.message, 'error');
  }
}

document.querySelectorAll('[data-days]').forEach((button) => {
  button.addEventListener('click', () => {
    days = Number(button.dataset.days);
    document.querySelectorAll('[data-days]').forEach((item) => {
      item.classList.toggle('is-active', item === button);
    });
    load();
  });
});

el('sv-sessions').addEventListener('click', (event) => {
  const button = event.target.closest('[data-session]');
  if (!button) return;
  openSession(Number(button.dataset.session), button);
});

loadStudentInfo();
load();
