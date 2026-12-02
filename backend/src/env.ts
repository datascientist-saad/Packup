import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

let loaded = false;

export function loadEnv() {
  if (loaded) return;
  loaded = true;
  const candidates = [join(process.cwd(), '.env'), join(__dirname, '..', '.env')];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

loadEnv();
