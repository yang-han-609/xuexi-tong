import { api, setSession } from './api.js';
import {
  attachPasswordStrength,
  attachPasswordToggle,
  enhanceFloatingLabels,
  setFieldError,
} from './common.js';

const PASSWORD_SHAPE = /^\S{9,64}$/;
const PASSWORD_CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/];
const USERNAME_SHAPE = /^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/;

function passwordError(password) {
  if (!PASSWORD_SHAPE.test(password)) return '密码需为 9–64 位，且不能包含空格';
  const classCount = PASSWORD_CLASSES.filter((pattern) => pattern.test(password)).length;
  if (classCount < 2) return '密码至少包含两类字符：小写字母、大写字母、数字、符号';
  return null;
}

const form = document.getElementById('register-form');
const error = document.getElementById('form-error');
const button = document.getElementById('submit-btn');

const usernameInput = form.querySelector('#username');
const passwordInput = form.querySelector('#password');
const confirmInput = form.querySelector('#confirm');

enhanceFloatingLabels();
attachPasswordToggle(passwordInput);
attachPasswordToggle(confirmInput);
attachPasswordStrength(passwordInput);

const validators = {
  username: () =>
    USERNAME_SHAPE.test(usernameInput.value.trim())
      ? ''
      : '用户名需为 2–20 位字母、数字、下划线或中文',
  password: () => passwordError(passwordInput.value) || '',
  confirm: () => {
    if (!confirmInput.value) return '请再输入一次密码';
    return confirmInput.value === passwordInput.value ? '' : '两次输入的密码不一致';
  },
};

for (const [name, validate] of Object.entries(validators)) {
  const input = form.querySelector(`#${name}`);
  input.addEventListener('blur', () => setFieldError(input, validate()));
  input.addEventListener('input', () => {
    if (input.classList.contains('is-invalid')) setFieldError(input, validate());
    if (name === 'password' && confirmInput.classList.contains('is-invalid')) {
      setFieldError(confirmInput, validators.confirm());
    }
  });
}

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
  button.textContent = '创建中…';
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: { username: usernameInput.value.trim(), password: passwordInput.value },
    });
    setSession(data.token, data.user);
    location.replace('/index.html');
  } catch (err) {
    error.textContent = err.message;
    button.disabled = false;
    button.textContent = '创建账号';
  }
});
