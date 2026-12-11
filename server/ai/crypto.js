import crypto from 'node:crypto';
import { AI_SECRET } from '../config.js';

const PREFIX = 'v1';

export function secretReady() {
  return Boolean(AI_SECRET && AI_SECRET.length >= 16);
}

function deriveKey() {
  if (!secretReady()) throw new Error('AI_SECRET 未配置或长度不足 16 位');
  return crypto.scryptSync(AI_SECRET, 'b2-ai-key', 32);
}

export function encryptSecret(value) {
  if (!value) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':');
}

export function decryptSecret(payload) {
  if (!payload) return '';
  const parts = String(payload).split(':');
  if (parts.length !== 4 || parts[0] !== PREFIX) return String(payload);
  const [, ivText, tagText, dataText] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), Buffer.from(ivText, 'base64'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataText, 'base64')), decipher.final()]).toString('utf8');
}

export function maskSecret(value) {
  if (!value) return '';
  if (value.length <= 6) return '******';
  return `${value.slice(0, 3)}****${value.slice(-4)}`;
}
