import { NextResponse } from 'next/server';
import { createSupabaseRouteClient } from '@/lib/supabase-server';

export async function GET(request: Request, { params }: { params: { locale: string } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const described = searchParams.get('error_description');
  const complete = new URL(`/${locale}/auth/complete`, origin);
  const failed = new URL(`/${locale}/login`, origin);

  if (!code) {
    failed.searchParams.set('error', described || 'Google did not return a sign-in code.');
    return NextResponse.redirect(failed);
  }

  const response = NextResponse.redirect(complete);
  try {
    const supabase = createSupabaseRouteClient(response);
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      failed.searchParams.set('error', error.message);
      return NextResponse.redirect(failed);
    }
    return response;
  } catch (err) {
    failed.searchParams.set('error', err instanceof Error ? err.message : 'Google sign-in failed.');
    return NextResponse.redirect(failed);
  }
}
