import { api, getToken, getUser, setSession } from './api.js';
import { attachPasswordToggle, enhanceFloatingLabels, setFieldError } from './common.js';

if (getToken()) location.replace(getUser()?.role === 'admin' ? '/admin.html' : '/index.html');

const form = document.getElementById('login-form');
const error = document.getElementById('form-error');
const button = document.getElementById('submit-btn');
const usernameInput = form?.querySelector('#username');
const passwordInput = form?.querySelector('#password');

enhanceFloatingLabels();
attachPasswordToggle(passwordInput);

const validators = {
  username: () => (usernameInput.value.trim() ? '' : '请输入用户名'),
  password: () => (passwordInput.value ? '' : '请输入密码'),
};

Object.entries(validators).forEach(([name, validate]) => {
  const input = form.querySelector(`#${name}`);
  input.addEventListener('blur', () => setFieldError(input, validate()));
  input.addEventListener('input', () => {
    if (input.classList.contains('is-invalid')) setFieldError(input, '');
  });
});

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  const invalid = Object.entries(validators)
    .map(([name, validate]) => [form.querySelector(`#${name}`), validate()])
    .find(([, message]) => message);
  if (invalid) {
    setFieldError(invalid[0], invalid[1]);
    invalid[0].focus();
    return;
  }

  button.disabled = true;
  button.textContent = '登录中…';
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: {
        username: form.username.value.trim(),
        password: form.password.value,
      },
    });
    setSession(data.token, data.user);
    const next = new URLSearchParams(location.search).get('next');
    const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
    let target;
    if (data.user.role === 'admin') {
      target = safeNext && safeNext.startsWith('/admin') ? safeNext : '/admin.html';
    } else {
      target = safeNext && !safeNext.startsWith('/admin') ? safeNext : '/index.html';
    }
    location.replace(target);
  } catch (err) {
    error.textContent = err.message;
    button.disabled = false;
    button.textContent = '进入练习';
  }
});

const lanBox = document.getElementById('auth-lan');
const lanUrl = document.getElementById('auth-lan-url');
const lanCopy = document.getElementById('auth-lan-copy');

async function showLanAddress() {
  if (!lanBox || !lanUrl) return;
  try {
    const data = await api('/api/network');
    const url = Array.isArray(data?.lan) && data.lan.length ? data.lan[0] : '';
    if (!url) return;
    lanUrl.textContent = url;
    lanBox.hidden = false;
    lanCopy?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(lanUrl);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      lanCopy.textContent = '已复制';
      setTimeout(() => {
        lanCopy.textContent = '复制';
      }, 1600);
    });
  } catch {
    // 没有地址接口时保持隐藏
  }
}

showLanAddress();
