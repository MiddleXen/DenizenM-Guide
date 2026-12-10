'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getUiStrings, type GuideLocale } from '@/lib/i18n';

interface LanguageToggleProps {
  locale: GuideLocale;
  enHref: string;
  ruHref: string;
  compact?: boolean;
}

export function LanguageToggle({ locale, enHref, ruHref, compact = false }: LanguageToggleProps) {
  const router = useRouter();
  const prefetchedRef = useRef<Set<string>>(new Set());
  const ui = getUiStrings(locale);

  const prefetch = (href: string) => {
    if (prefetchedRef.current.has(href)) return;
    prefetchedRef.current.add(href);
    router.prefetch(href);
  };

  if (compact) {
    const nextLocale: GuideLocale = locale === 'ru' ? 'en' : 'ru';
    const targetHref = nextLocale === 'ru' ? ruHref : enHref;
    return (
      <Link
        href={targetHref}
        prefetch={false}
        onMouseEnter={() => prefetch(targetHref)}
        onFocus={() => prefetch(targetHref)}
        onPointerDown={() => prefetch(targetHref)}
        aria-label={ui.switchLanguageAria}
        title={nextLocale === 'ru' ? 'Переключить на русский' : 'Switch to English'}
        className="h-9 px-2.5 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] inline-flex items-center justify-center text-[11px] font-mono font-bold tracking-wide no-underline hover:no-underline transition-colors"
      >
        {nextLocale.toUpperCase()}
      </Link>
    );
  }

  return (
    <div
      role="group"
      aria-label={ui.switchLanguageAria}
      className="inline-flex items-center rounded-lg p-0.5 bg-[var(--card-bg)] border border-[var(--table-border)] text-[11px] font-mono"
    >
      <Link
        href={enHref}
        prefetch={false}
        onMouseEnter={() => prefetch(enHref)}
        onFocus={() => prefetch(enHref)}
        onPointerDown={() => prefetch(enHref)}
        aria-current={locale === 'en' ? 'true' : undefined}
        className={`px-2 py-1 rounded-md leading-none no-underline hover:no-underline transition-colors ${
          locale === 'en'
            ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-bold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-page)]'
        }`}
      >
        EN
      </Link>
      <Link
        href={ruHref}
        prefetch={false}
        onMouseEnter={() => prefetch(ruHref)}
        onFocus={() => prefetch(ruHref)}
        onPointerDown={() => prefetch(ruHref)}
        aria-current={locale === 'ru' ? 'true' : undefined}
        className={`px-2 py-1 rounded-md leading-none no-underline hover:no-underline transition-colors ${
          locale === 'ru'
            ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-bold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-page)]'
        }`}
      >
        RU
      </Link>
    </div>
  );
}
