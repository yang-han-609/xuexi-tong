import { api, getUser, setUser } from './api.js';
import {
  attachPasswordStrength,
  attachPasswordToggle,
  enhanceFloatingLabels,
  escapeHtml,
  formatDate,
  openModal,
  setFieldError,
  toast,
} from './common.js';

const PASSWORD_SHAPE = /^\S{9,64}$/;
const PASSWORD_CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/];
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordError(password) {
  if (!PASSWORD_SHAPE.test(password)) return '新密码需为 9–64 位，且不能包含空格';
  const classCount = PASSWORD_CLASSES.filter((pattern) => pattern.test(password)).length;
  if (classCount < 2) return '新密码至少包含两类字符：小写字母、大写字母、数字、符号';
  return null;
}

export function openProfile() {
  const user = getUser() || {};
  const body = `
    <div class="profile-read">
      <div><span class="profile-read-label">用户名</span><span class="profile-read-value">${escapeHtml(user.username || '')}</span></div>
      <div><span class="profile-read-label">角色</span><span class="profile-read-value">${user.role === 'admin' ? '管理员' : '学生'}</span></div>
      <div><span class="profile-read-label">注册时间</span><span class="profile-read-value">${user.createdAt ? formatDate(user.createdAt) : '—'}</span></div>
    </div>
    <div class="field">
      <label for="pf-nickname">昵称（选填）</label>
      <input class="input" id="pf-nickname" maxlength="30" value="${escapeHtml(user.nickname || '')}" placeholder="用于顶部展示">
      <p class="field-help">留空时顶部显示用户名。</p>
    </div>
    <div class="field">
      <label for="pf-email">邮箱（选填）</label>
      <input class="input" id="pf-email" type="email" maxlength="100" value="${escapeHtml(user.email || '')}" placeholder="name@example.com">
      <p class="field-help">仅用于资料展示，系统不会发送邮件。</p>
    </div>
    <p class="error-text" id="pf-error" role="alert"></p>

    <hr class="profile-divider">
    <h4>修改密码</h4>
    <p class="hint">新密码需 9–64 位，且至少包含小写、大写、数字、符号中的两类。</p>
    <div class="field">
      <label for="pf-old">原密码</label>
      <input class="input" id="pf-old" type="password" autocomplete="current-password">
    </div>
    <div class="field">
      <label for="pf-new">新密码</label>
      <input class="input" id="pf-new" type="password" autocomplete="new-password">
    </div>
    <div class="field">
      <label for="pf-new2">确认新密码</label>
      <input class="input" id="pf-new2" type="password" autocomplete="new-password">
    </div>
    <p class="error-text" id="pw-error" role="alert"></p>
  `;

  const modal = openModal({
    title: '个人中心',
    body,
    wide: true,
    footer: `
      <button class="btn btn-secondary btn-sm" type="button" data-close>关闭</button>
      <button class="btn btn-secondary btn-sm" type="button" data-save-pw>保存密码</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>保存资料</button>
    `,
  });

  const root = modal.element;
  const pfError = root.querySelector('#pf-error');
  const pwError = root.querySelector('#pw-error');
  const nicknameInput = root.querySelector('#pf-nickname');
  const emailInput = root.querySelector('#pf-email');
  const oldInput = root.querySelector('#pf-old');
  const newInput = root.querySelector('#pf-new');
  const newInput2 = root.querySelector('#pf-new2');

  enhanceFloatingLabels(root);
  [oldInput, newInput, newInput2].forEach(attachPasswordToggle);
  attachPasswordStrength(newInput);

  const emailError = () =>
    !emailInput.value.trim() || EMAIL_SHAPE.test(emailInput.value.trim())
      ? ''
      : '请输入有效的邮箱地址，例如 name@example.com';

  emailInput.addEventListener('blur', () => setFieldError(emailInput, emailError()));
  emailInput.addEventListener('input', () => {
    if (emailInput.classList.contains('is-invalid')) setFieldError(emailInput, '');
  });

  newInput.addEventListener('blur', () => {
    setFieldError(newInput, newInput.value ? passwordError(newInput.value) || '' : '');
  });
  newInput.addEventListener('input', () => {
    if (newInput.classList.contains('is-invalid')) {
      setFieldError(newInput, newInput.value ? passwordError(newInput.value) || '' : '');
    }
    if (newInput2.classList.contains('is-invalid') && newInput2.value) {
      setFieldError(newInput2, newInput2.value === newInput.value ? '' : '两次输入的新密码不一致');
    }
  });
  newInput2.addEventListener('blur', () => {
    if (!newInput2.value) return;
    setFieldError(
      newInput2,
      newInput2.value === newInput.value ? '' : '两次输入的新密码不一致',
    );
  });

  root.querySelector('[data-close]')?.addEventListener('click', modal.close);

  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    pfError.textContent = '';
    if (emailError()) {
      setFieldError(emailInput, emailError());
      emailInput.focus();
      return;
    }
    const save = root.querySelector('[data-save]');
    save.disabled = true;
    save.textContent = '保存中…';
    try {
      const data = await api('/api/auth/profile', {
        method: 'PATCH',
        body: {
          nickname: nicknameInput.value,
          email: emailInput.value,
        },
      });
      setUser(data.user);
      const display = data.user.nickname?.trim() || data.user.username;
      document.querySelectorAll('.nav-username').forEach((element) => {
        element.textContent = display;
      });
      toast('个人资料已保存');
    } catch (error) {
      pfError.textContent = error.message;
    } finally {
      save.disabled = false;
      save.textContent = '保存资料';
    }
  });

  root.querySelector('[data-save-pw]')?.addEventListener('click', async () => {
    pwError.textContent = '';
    const oldPassword = oldInput.value;
    const newPassword = newInput.value;
    const newPassword2 = newInput2.value;
    if (!oldPassword) {
      setFieldError(oldInput, '请输入原密码');
      oldInput.focus();
      return;
    }
    if (!newPassword) {
      setFieldError(newInput, '请输入新密码');
      newInput.focus();
      return;
    }
    if (passwordError(newPassword)) {
      setFieldError(newInput, passwordError(newPassword));
      newInput.focus();
      return;
    }
    if (newPassword !== newPassword2) {
      setFieldError(newInput2, '两次输入的新密码不一致');
      newInput2.focus();
      return;
    }
    const save = root.querySelector('[data-save-pw]');
    save.disabled = true;
    save.textContent = '保存中…';
    try {
      await api('/api/auth/password', {
        method: 'PATCH',
        body: { oldPassword, newPassword },
      });
      toast('密码已修改，其他设备已下线');
      [oldInput, newInput, newInput2].forEach((input) => {
        input.value = '';
        setFieldError(input, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    } catch (error) {
      pwError.textContent = error.message;
    } finally {
      save.disabled = false;
      save.textContent = '保存密码';
    }
  });
}
