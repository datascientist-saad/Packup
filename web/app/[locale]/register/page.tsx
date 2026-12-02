'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { GoogleButton } from '@/components/GoogleButton';
import { useAuth } from '@/components/Providers';
import { post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { storeSession } from '@/lib/session';
import { Locale, SessionUser } from '@/lib/types';

export default function RegisterPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const { setUser } = useAuth();
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await post<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/register', {
        email: form.get('email'),
        password: form.get('password'),
        name: form.get('name'),
      });
      storeSession(result);
      setUser(result.user);
      window.location.assign(href(locale, '/onboarding'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register.');
    }
  }

  return (
    <div className="container-page max-w-lg py-14">
      <h1 className="text-4xl font-semibold">Create an account</h1>
      <p className="mt-2 text-muted">Next you’ll say whether you buy packaging or supply it. It takes about a minute.</p>
      <div className="mt-6">
        <GoogleButton locale={locale} />
      </div>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" required minLength={2} />
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        {error && <p role="alert" className="text-sm text-[#8A3B12]">{error}</p>}
        <button className="btn btn-ink" type="submit">Create account</button>
      </form>
      <p className="mt-4 text-sm">Already registered? <Link className="underline" href={href(locale, '/login')}>Sign in</Link></p>
    </div>
  );
}
