import React from 'react';
import Link from 'next/link';
import { ChevronRight, FileText, Search, Terminal } from 'lucide-react';
import type { GuideIndex } from '@/lib/guide-types';
import { getUiStrings, localizeHref, type GuideLocale } from '@/lib/i18n';
import type { SearchResponse } from '@/lib/search';
import { GuideFooter } from './GuideFooter';
import { LanguageToggle } from './LanguageToggle';
import { MetaLink } from './MetaLink';
import { ThemeDropdown } from './ThemeDropdown';

interface SearchPageViewProps {
  index: GuideIndex;
  res: SearchResponse;
  locale: GuideLocale;
}

export function SearchPageView({ index, res, locale }: SearchPageViewProps) {
  const ui = getUiStrings(locale);
  const hasRussian = index.locales.includes('ru');
  const homeHref = localizeHref('/', locale);
  const searchAction = locale === 'ru' ? '/ru/search' : '/search';
  const qs = res.query ? `?q=${encodeURIComponent(res.query)}` : '';
  const enHref = `/search${qs}`;
  const ruHref = `/ru/search${qs}`;
  const totalPages = index.byLocale[locale]?.totalPages || index.totalPages;

  return (
    <div className="flex-1 w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-5 sm:py-7 flex flex-col">
      {/* Top Breadcrumbs Bar */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-6 border-b border-[var(--table-border)]"
      >
        <ol className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <li>
            <Link
              href={homeHref}
              className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline"
            >
              {ui.homeLabel}
            </Link>
          </li>
          <li aria-hidden="true" className="opacity-50">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>
          <li className="font-semibold text-[var(--text-page)]">{ui.searchPageTitle}</li>
        </ol>

        <div className="flex items-center gap-1.5">
          {hasRussian && (
            <div className="hidden lg:block">
              <LanguageToggle locale={locale} enHref={enHref} ruHref={ruHref} />
            </div>
          )}
          <MetaLink
            defaultBaseUrl={index.config.metaUrl}
            title={ui.metaDocsTitle}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>{ui.metaShort}</span>
          </MetaLink>
          <div className="hidden lg:block">
            <ThemeDropdown locale={locale} />
          </div>
        </div>
      </div>

      <div className="flex-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[var(--text-page)]">
          {ui.searchPageHeadingPrefix}{' '}
          <span className="text-[var(--accent-primary)]">{ui.searchPageHeadingAccent}</span>
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          {ui.searchPageSubtitle(totalPages)}
        </p>

        <form action={searchAction} method="get" className="mt-5 max-w-2xl">
          <div className="search-shell flex items-center rounded-xl bg-[var(--input-bg)] border border-[var(--table-border-hover)] hover:border-[var(--accent-border)] p-1.5 shadow-[var(--card-shadow)]">
            <Search className="ml-2.5 w-4 h-4 text-[var(--text-muted)] flex-shrink-0" />
            <input
              type="text"
              name="q"
              defaultValue={res.query}
              placeholder={ui.searchPageInputPlaceholder}
              aria-label={ui.searchAriaLabel}
              autoFocus
              className="flex-1 min-w-0 px-3 py-1.5 bg-transparent text-sm text-[var(--text-page)] placeholder:text-[var(--text-muted)] placeholder:opacity-100 focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white cursor-pointer transition-colors"
            >
              {ui.searchButton}
            </button>
          </div>
        </form>

        {res.query && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-[var(--text-muted)]">
              <div>
                <span className="font-mono font-bold text-[var(--accent-primary)]">{res.total}</span>{' '}
                {ui.foundMatches(res.total)} {ui.forQuery}{' '}
                <span className="font-semibold text-[var(--text-page)]">&ldquo;{res.effectiveQuery}&rdquo;</span>
                {res.layoutCorrected && (
                  <span className="ml-1.5 text-[11px] text-[var(--accent-primary)]">
                    {ui.autoConvertedLayout(res.query)}
                  </span>
                )}
              </div>
            </div>

            {res.results.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--card-bg)] border border-[var(--table-border)] text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-page)]">{ui.noMatchingPages}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {ui.tryMetaHintPrefix}{' '}
                  <MetaLink
                    defaultBaseUrl={index.config.metaUrl}
                    path={`/Docs/Search/${encodeURIComponent(res.query)}`}
                    className="underline text-[var(--accent-primary)]"
                  >
                    {ui.metaDocsFullName}
                  </MetaLink>
                  .
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {res.results.map((item) => (
                  <Link
                    key={item.slug || '__home'}
                    href={item.href}
                    prefetch={false}
                    className="group block p-4 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] transition-colors no-underline hover:no-underline"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <FileText className="w-4 h-4 mt-1 text-[var(--accent-primary)] flex-shrink-0" />
                        <h2 className="font-display text-base font-bold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] transition-colors leading-snug wrap-anywhere">
                          {item.title}
                        </h2>
                      </div>
                      <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex-shrink-0">
                        {item.sectionTitle}
                      </span>
                    </div>
                    {item.snippet && (
                      <p className="mt-2 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                        {item.snippet}
                      </p>
                    )}
                    <div className="mt-2 text-[11px] font-mono text-[var(--text-muted)]">
                      {item.href}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <GuideFooter config={index.config} sourceCommit={index.sourceCommit} locale={locale} />
    </div>
  );
}
