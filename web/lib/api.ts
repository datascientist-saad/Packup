/** Empty means same-origin `/v1` on this Vercel app. Set only to point at a different host. */
const configured = process.env.NEXT_PUBLIC_API_ORIGIN?.replace(/\/$/, '') || '';
export const API_ORIGIN = configured;
export const API_BASE = configured ? `${configured}/v1` : '/v1';
export const API_BASE_URL = configured;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function errorMessage(body: { message?: string | string[] } | null, fallback: string) {
  if (!body?.message) return fallback;
  return Array.isArray(body.message) ? body.message.join(' ') : body.message;
}

export async function serverGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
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

let refreshInflight: Promise<string | null> | null = null;

async function refreshAccess(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (!refreshInflight) {
    refreshInflight = (async () => {
      const refreshToken = localStorage.getItem('pc_refresh');
      if (!refreshToken) return null;
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        localStorage.removeItem('pc_token');
        localStorage.removeItem('pc_refresh');
        return null;
      }
      const data = await response.json();
      localStorage.setItem('pc_token', data.accessToken);
      localStorage.setItem('pc_refresh', data.refreshToken);
      return data.accessToken as string;
    })().finally(() => {
      refreshInflight = null;
    });
  }
  return refreshInflight;
}

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  if (typeof window === 'undefined') throw new ApiError(500, 'api() is for the browser. Use serverGet() on the server.');
  const headers = new Headers(options.headers);
  const token = localStorage.getItem('pc_token');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (response.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const next = await refreshAccess();
    if (next) return api<T>(path, options, false);
    throw new ApiError(401, 'Please sign in again.');
  }
  if (!response.ok) {
    let message = response.statusText;
    try {
      message = errorMessage(await response.json(), message);
    } catch {
      /* keep status text */
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function get<T>(path: string) {
  return api<T>(path);
}

export function post<T>(path: string, body?: unknown) {
  return api<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
  });
}

export function patch<T>(path: string, body?: unknown) {
  return api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });
}

export function del<T>(path: string) {
  return api<T>(path, { method: 'DELETE' });
}

export async function logout() {
  const refreshToken = localStorage.getItem('pc_refresh');
  if (refreshToken) {
    await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => undefined);
  }
  localStorage.removeItem('pc_token');
  localStorage.removeItem('pc_refresh');
}

export function fileUrl(path: string | null | undefined) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${API_BASE_URL}${path}`;
}
