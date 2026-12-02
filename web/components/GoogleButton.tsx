'use client';

import { useState } from 'react';
import { Locale } from '@/lib/types';
import { supabase, supabaseConfigured } from '@/lib/supabase';

export function GoogleButton({ locale }: { locale: Locale }) {
  const [error, setError] = useState('');
  const configured = supabaseConfigured();

  async function start() {
    setError('');
    try {
      const redirectTo = `${window.location.origin}/${locale}/auth/callback`;
      const { data, error: oauthError } = await supabase().auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      if (!oauthError && data.url) {
        window.location.assign(data.url);
        return;
      }
      if (oauthError) setError(oauthError.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }

  return (
    <div>
      <button type="button" className="btn w-full border border-line bg-white" onClick={start} disabled={!configured}>
        Continue with Google
      </button>
      {!configured && (
        <p className="mt-2 text-sm text-muted">
          Add the Supabase project URL and anon key to web/.env.local to turn Google sign-in on.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-[#8A3B12]">{error}</p>}
    </div>
  );
}
