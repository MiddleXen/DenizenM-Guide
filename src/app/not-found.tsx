'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';
import { DesktopSidebarExpandButton } from '@/components/GuideShell';
import { getLocaleFromPathname, getUiStrings, localizeHref } from '@/lib/i18n';

export default function NotFound() {
  const pathname = usePathname();
  const locale = getLocaleFromPathname(pathname);
  const ui = getUiStrings(locale);
  const homeHref = localizeHref('/', locale);
  const searchHref = locale === 'ru' ? '/ru/search' : '/search';

  return (
    <div className="guide-page-container flex-1 flex flex-col w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-5 sm:py-7">
      <div className="hidden lg:flex items-center">
        <DesktopSidebarExpandButton locale={locale} showDivider={false} />
      </div>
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
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <Link
              href={homeHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white no-underline hover:no-underline transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{ui.backHome}</span>
            </Link>
            <Link
              href={searchHref}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--code-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] text-[var(--text-page)] hover:text-[var(--accent-primary)] no-underline hover:no-underline transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{ui.searchGuides}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
