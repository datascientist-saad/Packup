'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { homeFor, storeSession } from '@/lib/session';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { Locale, SessionUser } from '@/lib/types';

export default function AuthCallbackPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function finish() {
      if (!supabaseConfigured()) {
        setError('Add the Supabase project URL and anon key before using Google.');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const described = params.get('error_description');
      if (!code) {
        setError(described || 'Google did not return a sign-in code.');
        return;
      }
      const { data, error: exchangeError } = await supabase().auth.exchangeCodeForSession(code);
      if (exchangeError || !data.session) {
        if (!cancelled) setError(exchangeError?.message || 'Could not finish Google sign-in.');
        return;
      }
      try {
        const result = await post<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/google', {
          accessToken: data.session.access_token,
        });
        storeSession(result);
        window.location.assign(href(locale, homeFor(result.user)));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not create the PackUp account.');
      }
    }
    finish();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  return (
    <div className="container-page max-w-md py-16">
      <h1 className="text-3xl font-semibold">{error ? 'Sign-in stopped' : 'Signing you in'}</h1>
      <p className="mt-3 text-muted">{error || 'Checking the Google account…'}</p>
    </div>
  );
}
