import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function loadEnvFile() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadEnvFile();

export const PUBLIC_DIR = path.join(ROOT, 'public');
export const ASSETS_DIR = path.join(ROOT, 'assets');
export const SERVER_DIR = path.join(ROOT, 'server');
export const DATA_DIR = path.join(SERVER_DIR, 'data');
export const DB_PATH = path.join(DATA_DIR, 'b2.sqlite');
export const PORT = Number(process.env.PORT || 3000);
export const AI_SECRET = process.env.AI_SECRET || '';
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
