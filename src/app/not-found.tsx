'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, BookOpen, ChevronRight } from 'lucide-react';
import { LanguageToggle } from '@/components/LanguageToggle';
import { ThemeDropdown } from '@/components/ThemeDropdown';
import { getLocaleFromPathname, getUiStrings, localizeHref } from '@/lib/i18n';

export default function NotFound() {
  const pathname = usePathname();
  const locale = getLocaleFromPathname(pathname);
  const ui = getUiStrings(locale);
  const homeHref = localizeHref('/', locale);

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Desktop Sticky Top Bar matching GuidePageView so the collapsed sidebar expand tab docks cleanly and Language/Theme stay reachable */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className="hidden lg:block lg:sticky lg:top-0 lg:z-30 w-full border-b border-[var(--table-border)] lg:bg-[var(--header-bg)] lg:backdrop-blur-md"
      >
        <div className="guide-page-container guide-topbar-inner w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-2.5 lg:py-0 lg:h-14 flex items-center justify-between gap-3">
          <ol className="flex flex-nowrap items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0 flex-1">
            <li className="inline-flex items-center flex-shrink-0">
              <Link
                href={homeHref}
                className="whitespace-nowrap text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline"
              >
                {ui.homeLabel}
              </Link>
            </li>
            <li aria-hidden="true" className="text-[var(--text-muted)] opacity-50 flex-shrink-0">
              <ChevronRight className="w-3.5 h-3.5" />
            </li>
            <li className="min-w-0 max-w-full">
              <span
                aria-current="page"
                className="font-semibold text-[var(--text-page)] truncate block max-w-full"
              >
                {ui.notFoundBadge}
              </span>
            </li>
          </ol>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <LanguageToggle locale={locale} enHref="/" ruHref="/ru" />
            <ThemeDropdown locale={locale} />
          </div>
        </div>
      </div>

      <div className="guide-page-container flex-1 flex flex-col w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-5 sm:py-7">
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="max-w-md w-full p-7 rounded-2xl bg-[var(--card-bg)] border border-[var(--table-border)] shadow-[var(--card-shadow)] text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] inline-flex items-center justify-center">
              <BookOpen className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--accent-primary)]">
                {ui.notFoundBadge}
              </div>
              <h1 className="font-display text-2xl font-bold text-[var(--text-page)]">
                {ui.notFoundTitle}
              </h1>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                {ui.notFoundDescription}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center">
              <Link
                href={homeHref}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white no-underline hover:no-underline transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{ui.backHome}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
