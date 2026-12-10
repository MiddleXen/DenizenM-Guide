import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ChevronRight, Clock, Terminal } from 'lucide-react';
import type { GuideConfig, GuidePage } from '@/lib/guide-types';
import { getUiStrings, localizeHref } from '@/lib/i18n';
import { slugToHref } from '@/lib/util';
import { GuideFooter } from './GuideFooter';
import { LanguageToggle } from './LanguageToggle';
import { ThemeDropdown } from './ThemeDropdown';

interface GuidePageViewProps {
  page: GuidePage;
  config: GuideConfig;
  sourceCommit: string | null;
  hasRussian?: boolean;
  enHref?: string;
  ruHref?: string;
}

export function GuidePageView({
  page,
  config,
  sourceCommit,
  hasRussian = false,
  enHref,
  ruHref,
}: GuidePageViewProps) {
  const ui = getUiStrings(page.locale);
  const showRightToc = page.showToc !== false && page.headings.length >= 2;
  const minHeadingLevel =
    page.headings.length > 0 ? Math.min(...page.headings.map((h) => h.level)) : 2;
  const homeHref = localizeHref('/', page.locale);
  const targetEnHref = enHref || slugToHref(page.slug);
  const targetRuHref = ruHref || localizeHref(slugToHref(page.slug), 'ru');

  return (
    <div className="flex-1 w-full max-w-[1460px] mx-auto px-4 sm:px-7 lg:px-10 py-5 sm:py-7 flex flex-col">
      {/* Top Breadcrumbs + Actions Bar */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-6 border-b border-[var(--table-border)]"
      >
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0">
          <li className="inline-flex items-center">
            <Link
              href={homeHref}
              className={`transition-colors no-underline hover:no-underline ${
                page.slug === ''
                  ? 'font-semibold text-[var(--text-page)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--accent-primary)]'
              }`}
            >
              {ui.homeLabel}
            </Link>
          </li>

          {page.breadcrumbs.slice(1).map((crumb, idx, arr) => {
            const isLast = idx === arr.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                <li aria-hidden="true" className="text-[var(--text-muted)] opacity-50">
                  <ChevronRight className="w-3.5 h-3.5" />
                </li>
                <li className="min-w-0">
                  {isLast ? (
                    <span className="font-semibold text-[var(--text-page)] truncate block max-w-[240px] sm:max-w-[440px]">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link
                      href={crumb.href}
                      className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline"
                    >
                      {crumb.label}
                    </Link>
                  )}
                </li>
              </React.Fragment>
            );
          })}

          {page.slug === '' && (
            <>
              <li aria-hidden="true" className="text-[var(--text-muted)] opacity-50">
                <ChevronRight className="w-3.5 h-3.5" />
              </li>
              <li className="font-semibold text-[var(--text-page)]">{page.title}</li>
            </>
          )}
        </ol>

        {/* Right side: Language Toggle (EN/RU) + Meta Docs + Theme Dropdown */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {hasRussian && (
            <div className="hidden lg:block">
              <LanguageToggle locale={page.locale} enHref={targetEnHref} ruHref={targetRuHref} />
            </div>
          )}

          <a
            href={config.metaUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={ui.metaDocsFullName}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>{ui.metaShort}</span>
          </a>

          <div className="hidden lg:block">
            <ThemeDropdown locale={page.locale} />
          </div>
        </div>
      </div>

      {/* Main Article + Sticky Right On-This-Page TOC */}
      <div className="flex-1 flex items-start justify-between gap-8 xl:gap-10 min-w-0">
        <article
          className={`flex-1 min-w-0 ${showRightToc ? 'max-w-[1060px]' : 'max-w-[1180px]'}`}
        >
          <header className="mb-6">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              {page.sectionTitle && page.sectionSlug && page.sectionSlug !== page.slug && (
                <Link
                  href={localizeHref(slugToHref(page.sectionSlug), page.locale)}
                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] no-underline hover:no-underline"
                >
                  {page.sectionTitle}
                </Link>
              )}
              {page.badge && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[var(--code-bg)] text-[var(--text-page)] border border-[var(--table-border)]">
                  {page.badge}
                </span>
              )}
              {page.wordCount > 40 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                  <Clock className="w-3 h-3 opacity-75" />
                  {ui.minRead(page.readingTimeMinutes)}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-page)] leading-[1.16]">
              {page.title}
            </h1>
          </header>

          {/* Parsed Markdown Document */}
          <div
            className="guide-prose"
            dangerouslySetInnerHTML={{ __html: page.html }}
          />

          {/* Footer Previous / Next Buttons */}
          {(page.prev || page.next) && (
            <nav
              aria-label="Previous and next guide pages"
              className="mt-10 pt-6 border-t border-[var(--table-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3"
            >
              {page.prev ? (
                <Link
                  href={page.prev.href}
                  rel="prev"
                  accessKey="p"
                  className="group flex-1 sm:max-w-[48%] px-4 py-3 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] flex items-center gap-3 no-underline hover:no-underline transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] group-hover:bg-[var(--accent-soft)] text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0 transition-colors">
                    <ArrowLeft className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {ui.previous}
                    </span>
                    <span className="block text-sm font-display font-semibold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] truncate transition-colors">
                      {page.prev.title}
                    </span>
                  </span>
                </Link>
              ) : (
                <div className="hidden sm:block" />
              )}

              {page.next && (
                <Link
                  href={page.next.href}
                  rel="next"
                  accessKey="n"
                  className="group flex-1 sm:max-w-[48%] px-4 py-3 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] flex items-center justify-end gap-3 no-underline hover:no-underline transition-colors sm:ml-auto"
                >
                  <span className="min-w-0 text-right">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {ui.next}
                    </span>
                    <span className="block text-sm font-display font-semibold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] truncate transition-colors">
                      {page.next.title}
                    </span>
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] group-hover:bg-[var(--accent-soft)] text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0 transition-colors">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </Link>
              )}
            </nav>
          )}

          <GuideFooter config={config} sourceCommit={sourceCommit} locale={page.locale} />
        </article>

        {/* Right Sticky "On This Page" Outline (xl+) */}
        {showRightToc && (
          <aside className="hidden xl:block w-[230px] flex-shrink-0 sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto guide-sidebar-scroll">
            <div className="pl-4 border-l border-[var(--row-border)]">
              <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2.5">
                {ui.onThisPage}
              </div>
              <ul className="space-y-1.5 text-xs">
                {page.headings.map((h) => {
                  const depth = Math.max(0, h.level - minHeadingLevel);
                  return (
                    <li
                      key={h.id}
                      style={{ paddingLeft: `${Math.min(depth, 2) * 10}px` }}
                    >
                      <a
                        href={`#${h.id}`}
                        className="block text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors leading-snug no-underline hover:no-underline"
                      >
                        {h.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
