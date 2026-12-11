const TOKEN_KEY = 'b2_token';
const USER_KEY = 'b2_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function setUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function loginUrl() {
  const next = encodeURIComponent(location.pathname + location.search);
  return `/login.html?next=${next}`;
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  const response = await fetch(path, { ...options, headers, body });
  if (response.status === 401) {
    clearSession();
    location.href = loginUrl();
    throw new Error('请先登录');
  }

  const type = response.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof data === 'object' && data?.error ? data.error : '请求失败';
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function uploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      let data = xhr.responseText;
      try {
        data = JSON.parse(data);
      } catch {
        // 保持纯文本响应
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else if (xhr.status === 401) {
        clearSession();
        location.href = loginUrl();
        reject(new Error('请先登录'));
      } else {
        reject(new Error((data && data.error) || '上传失败'));
      }
    };
    xhr.onerror = () => reject(new Error('网络异常，上传失败'));
    xhr.send(formData);
  });
}

export async function requireLogin({ admin = false, student = false } = {}) {  if (!getToken()) {
    location.href = loginUrl();
    throw new Error('请先登录');
  }

  if (!getUser()) {
    try {
      const data = await api('/api/auth/me');
      setUser(data.user);
    } catch {
      clearSession();
      location.href = loginUrl();
      throw new Error('请先登录');
    }
  }

  const user = getUser();
  if (admin && user?.role !== 'admin') {
    location.href = '/index.html';
    throw new Error('需要管理员权限');
  }
  if (student && user?.role !== 'student') {
    location.href = '/admin.html';
    throw new Error('管理员无需做题');
  }
  return user;
}

export async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
  clearSession();
  location.href = '/login.html';
}
