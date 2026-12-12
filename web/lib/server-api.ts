import 'server-only';
import { ApiError } from './api';
import { invoke } from './backend';

function errorMessage(body: { message?: string | string[] } | null, fallback: string) {
  if (!body?.message) return fallback;
  return Array.isArray(body.message) ? body.message.join(' ') : body.message;
}

export async function serverGet<T>(path: string): Promise<T> {
  const response = await invoke('GET', path);
  if (!response.ok) {
    let message = response.statusText;
    try {
      message = errorMessage(await response.json(), message);
    } catch {
      message = (await response.text()) || message;
    }
    throw new ApiError(response.status, message);
  }
  return response.json();
}
