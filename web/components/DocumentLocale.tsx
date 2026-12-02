'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

export function DocumentLocale() {
  const pathname = usePathname() || '/en';
  const locale = pathname.startsWith('/ar') ? 'ar' : 'en';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  return null;
}
