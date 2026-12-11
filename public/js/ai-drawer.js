import { getToken } from './api.js';
import { renderMarkdown, toast } from './common.js';

let drawer = null;
let backdrop = null;
let messagesEl = null;
let formEl = null;
let inputEl = null;
let sendButton = null;
let titleEl = null;
let currentQuestionId = null;
let history = [];
let controller = null;

function build() {
  if (drawer) return;
  const root = document.getElementById('ai-drawer-root') || document.body;
  backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  backdrop.id = 'ai-drawer-backdrop';

  drawer = document.createElement('aside');
  drawer.className = 'drawer';
  drawer.id = 'ai-drawer';
  drawer.setAttribute('aria-label', 'AI 答疑');
  drawer.innerHTML = `
    <div class="drawer-head">
      <div>
        <div class="issue">AI 答疑</div>
        <h3 id="ai-drawer-title">围绕这道题</h3>
      </div>
      <button class="icon-btn" type="button" data-ai-close>关闭</button>
    </div>
    <div class="drawer-body ai-messages" id="ai-messages"></div>
    <div class="drawer-foot">
      <form class="ai-form" id="ai-form">
        <textarea class="textarea" id="ai-input" rows="3" maxlength="2000" placeholder="说说你卡在哪一步，例如：为什么 B 不对？"></textarea>
        <button class="btn btn-primary" id="ai-send" type="submit">发送</button>
      </form>
      <p class="tiny mt-8">AI 可能会出错，请结合教材和解析判断。</p>
    </div>
  `;
  root.appendChild(backdrop);
  root.appendChild(drawer);

  messagesEl = drawer.querySelector('#ai-messages');
  formEl = drawer.querySelector('#ai-form');
  inputEl = drawer.querySelector('#ai-input');
  sendButton = drawer.querySelector('#ai-send');
  titleEl = drawer.querySelector('#ai-drawer-title');

  backdrop.addEventListener('click', close);
  drawer.querySelector('[data-ai-close]')?.addEventListener('click', close);
  formEl.addEventListener('submit', send);
  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      formEl.requestSubmit();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
}

function addMessage(role, text = '') {
  const element = document.createElement('div');
  element.className = `ai-message ${role}`;
  element.textContent = text;
  messagesEl.appendChild(element);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return element;
}

function open() {
  backdrop.classList.add('open');
  drawer.classList.add('open');
  setTimeout(() => inputEl?.focus(), 80);
}

export function close() {
  if (!drawer) return;
  controller?.abort();
  controller = null;
  backdrop.classList.remove('open');
  drawer.classList.remove('open');
}

export function openAiDrawer({ questionId, title = '围绕这道题' } = {}) {
  build();
  currentQuestionId = questionId;
  history = [];
  titleEl.textContent = title;
  messagesEl.innerHTML = '';
  addMessage('assistant', '我只围绕这道题回答。可以先说说你卡在哪一步，或者问“为什么另一个选项不对”。');
  sendButton.disabled = false;
  inputEl.value = '';
  open();
}

async function readSse(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      let event = 'message';
      let data = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data) continue;
      try {
        onEvent(event, JSON.parse(data));
      } catch (error) {
        if (event === 'error') throw error;
        // ignore malformed event
      }
    }
  }
}

async function send(event) {
  event.preventDefault();
  const text = inputEl.value.trim();
  if (!text || !currentQuestionId || sendButton.disabled) return;

  inputEl.value = '';
  addMessage('user', text);
  history.push({ role: 'user', content: text });
  const assistant = addMessage('assistant', '');
  sendButton.disabled = true;
  sendButton.textContent = '回答中';

  controller = new AbortController();
  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({ questionId: currentQuestionId, messages: history }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'AI 答疑失败');
    }

    let full = '';
    await readSse(response, (event, data) => {
      if (event === 'delta' && data.text) {
        full += data.text;
        assistant.innerHTML = renderMarkdown(full);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      } else if (event === 'error') {
        throw new Error(data.message || 'AI 答疑失败');
      } else if (event === 'done' && data.text && !full) {
        full = data.text;
        assistant.innerHTML = renderMarkdown(full);
      }
    });
    if (full) history.push({ role: 'assistant', content: full });
    else assistant.textContent = '这次没有收到内容，换一种问法试试。';
  } catch (error) {
    if (error.name !== 'AbortError') {
      assistant.classList.add('error');
      assistant.textContent = error.message;
      toast(error.message, 'error');
    }
  } finally {
    controller = null;
    sendButton.disabled = false;
    sendButton.textContent = '发送';
  }
}
