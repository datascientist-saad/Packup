import { SessionUser } from './types';

export function homeFor(user: SessionUser, next?: string) {
  if (!user.onboardingCompleted) return '/onboarding';
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  if (user.role === 'ADMIN') return '/admin';
  if (user.role === 'FACTORY') return '/factory';
  return '/account';
}

export function storeSession(result: { accessToken: string; refreshToken: string }) {
  localStorage.setItem('pc_token', result.accessToken);
  localStorage.setItem('pc_refresh', result.refreshToken);
}
