import crypto from 'node:crypto';
import { db } from './db/sqlite.js';
import { TOKEN_TTL_MS } from './config.js';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const actual = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function createToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM auth_tokens WHERE expiresAt <= ?').run(Date.now());
  db.prepare('INSERT INTO auth_tokens (token, userId, expiresAt) VALUES (?, ?, ?)').run(
    token,
    userId,
    Date.now() + TOKEN_TTL_MS,
  );
  return token;
}

export function revokeToken(token) {
  if (token) db.prepare('DELETE FROM auth_tokens WHERE token = ?').run(token);
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname || '',
    email: user.email || '',
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

export function requireAuth(req, res, next) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: '请先登录' });

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.nickname, u.email, u.role, u.status, u.createdAt, t.token
       FROM auth_tokens t
       JOIN users u ON u.id = t.userId
       WHERE t.token = ? AND t.expiresAt > ?`,
    )
    .get(token, Date.now());

  if (!row || row.status !== 'active') {
    return res.status(401).json({ error: '登录已失效，请重新登录' });
  }

  req.user = {
    id: row.id,
    username: row.username,
    nickname: row.nickname || '',
    email: row.email || '',
    role: row.role,
    createdAt: row.createdAt,
  };
  req.token = token;
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '请先登录' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' });
  next();
}

export function requireStudent(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '请先登录' });
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: '管理员无需做题，请前往管理后台' });
  }
  next();
}
