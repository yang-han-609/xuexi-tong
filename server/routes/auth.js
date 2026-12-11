import { Router } from 'express';
import { db } from '../db/sqlite.js';
import {
  createToken,
  hashPassword,
  publicUser,
  requireAuth,
  revokeToken,
  verifyPassword,
} from '../auth.js';

const router = Router();

const PASSWORD_SHAPE = /^\S{9,64}$/;
const PASSWORD_CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/];

function passwordError(password) {
  const value = String(password);
  if (!PASSWORD_SHAPE.test(value)) return '密码需为 9–64 位，且不能包含空格';
  const classCount = PASSWORD_CLASSES.filter((pattern) => pattern.test(value)).length;
  if (classCount < 2) return '密码至少包含两类字符：小写字母、大写字母、数字、符号';
  return null;
}

function validateCredentials(username, password) {
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(username)) {
    return '用户名需为 2–20 位字母、数字、下划线或中文';
  }
  return passwordError(password);
}

router.post('/register', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const error = validateCredentials(username, password);
  if (error) return res.status(400).json({ error });

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) return res.status(409).json({ error: '用户名已被占用' });

  const result = db
    .prepare("INSERT INTO users (username, password, role) VALUES (?, ?, 'student')")
    .run(username, hashPassword(password));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid));
  const token = createToken(user.id);
  res.status(201).json({ token, user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !verifyPassword(password, user.password)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: '账号已被禁用' });

  const token = createToken(user.id);
  res.json({ token, user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

router.post('/logout', requireAuth, (req, res) => {
  revokeToken(req.token);
  res.json({ ok: true });
});

router.patch('/profile', requireAuth, (req, res) => {
  const nickname = String(req.body?.nickname ?? '').trim().slice(0, 30);
  const email = String(req.body?.email ?? '').trim().slice(0, 100);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: '邮箱格式不正确' });
  }
  db.prepare('UPDATE users SET nickname = ?, email = ? WHERE id = ?').run(nickname, email, req.user.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

router.patch('/password', requireAuth, (req, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !verifyPassword(oldPassword, user.password)) {
    return res.status(400).json({ error: '原密码不正确' });
  }
  if (newPassword === oldPassword) {
    return res.status(400).json({ error: '新密码不能与原密码相同' });
  }
  const error = passwordError(newPassword);
  if (error) return res.status(400).json({ error });
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(newPassword), req.user.id);
  // 保留当前登录，撤销其他设备的令牌
  db.prepare('DELETE FROM auth_tokens WHERE userId = ? AND token != ?').run(req.user.id, req.token);
  res.json({ ok: true });
});

export default router;
