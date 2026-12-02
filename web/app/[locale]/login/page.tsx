'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { GoogleButton } from '@/components/GoogleButton';
import { useAuth } from '@/components/Providers';
import { post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { homeFor, storeSession } from '@/lib/session';
import { Locale, SessionUser } from '@/lib/types';

export default function LoginPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const search = useSearchParams();
  const next = search.get('next') || '';
  const { setUser } = useAuth();
  const [error, setError] = useState(search.get('error') || '');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await post<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/login', {
        email: form.get('email'),
        password: form.get('password'),
      });
      storeSession(result);
      setUser(result.user);
      window.location.assign(href(locale, homeFor(result.user, next)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    }
  }

  return (
    <div className="container-page max-w-md py-14">
      <h1 className="text-4xl font-semibold">Sign in</h1>
      <div className="mt-6">
        <GoogleButton locale={locale} />
      </div>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
        {error && <p role="alert" className="text-sm text-[#8A3B12]">{error}</p>}
        <button className="btn btn-ink w-full" type="submit">Sign in</button>
      </form>
      <p className="mt-4 text-sm">No account? <Link className="underline" href={href(locale, '/register')}>Register</Link></p>
      <div className="mt-6 rounded-2xl bg-[#EFE8DC] p-4 text-sm">
        <p className="font-semibold">Demo accounts · Packup123!</p>
        <p>buyer@packup.qa</p>
        <p>factory@packup.qa</p>
        <p>admin@packup.qa</p>
        <p>overdue@packup.qa</p>
      </div>
    </div>
  );
}
