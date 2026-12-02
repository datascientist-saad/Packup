'use client';

import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { homeFor, storeSession } from '@/lib/session';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { Locale, SessionUser } from '@/lib/types';

export default function AuthCompletePage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function finish() {
      if (!supabaseConfigured()) {
        setError('Add the Supabase project URL and anon key before using Google.');
        return;
      }
      const { data, error: sessionError } = await supabase().auth.getSession();
      if (sessionError || !data.session) {
        setError(sessionError?.message || 'Google sign-in did not create a session.');
        return;
      }
      try {
        const result = await post<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/google', {
          accessToken: data.session.access_token,
        });
        storeSession(result);
        window.location.replace(href(locale, homeFor(result.user)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create the PackUp account.');
      }
    }

    finish();
  }, [locale]);

  return (
    <div className="container-page max-w-md py-16">
      <h1 className="text-3xl font-semibold">{error ? 'Sign-in stopped' : 'Signing you in'}</h1>
      <p className="mt-3 text-muted">{error || 'Checking the Google account…'}</p>
    </div>
  );
}
