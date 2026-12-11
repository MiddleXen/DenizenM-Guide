import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ChevronRight, Clock } from 'lucide-react';
import type {
  GuideConfig,
  GuidePage,
  OverviewGroup,
  OverviewSection,
} from '@/lib/guide-types';
import { getUiStrings, localizeHref } from '@/lib/i18n';
import { slugToHref } from '@/lib/util';
import { GuideFooter } from './GuideFooter';
import { HomeOverview } from './HomeOverview';
import { LanguageToggle } from './LanguageToggle';
import { RightToc } from './RightToc';
import { SectionOverview } from './SectionOverview';
import { ThemeDropdown } from './ThemeDropdown';

interface GuidePageViewProps {
  page: GuidePage;
  config: GuideConfig;
  sourceCommit: string | null;
  hasRussian?: boolean;
  enHref?: string;
  ruHref?: string;
  overviewGroups?: OverviewGroup[];
  sectionOverview?: OverviewSection | null;
  totalPages?: number;
  totalSections?: number;
}

export function GuidePageView({
  page,
  config,
  sourceCommit,
  hasRussian = false,
  enHref,
  ruHref,
  overviewGroups,
  sectionOverview,
  totalPages,
  totalSections,
}: GuidePageViewProps) {
  const ui = getUiStrings(page.locale);
  const isHomeOverview = page.slug === '' && Boolean(overviewGroups && overviewGroups.length > 0);
  const isSectionOverview = !isHomeOverview && Boolean(sectionOverview);
  const showRightToc =
    !isHomeOverview && !isSectionOverview && page.showToc !== false && page.headings.length >= 2;
  const minHeadingLevel =
    page.headings.length > 0 ? Math.min(...page.headings.map((h) => h.level)) : 2;
  const homeHref = localizeHref('/', page.locale);
  const targetEnHref = enHref || slugToHref(page.slug);
  const targetRuHref = ruHref || localizeHref(slugToHref(page.slug), 'ru');

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Sticky Top Breadcrumbs + Language/Theme Bar (pinned full-width on desktop matching Meta; hidden on mobile Home) */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className={`${
          page.slug === '' ? 'hidden lg:block' : 'block'
        } lg:sticky lg:top-0 lg:z-30 w-full border-b border-[var(--table-border)] lg:bg-[var(--header-bg)] lg:backdrop-blur-md`}
      >
        <div className="guide-page-container guide-topbar-inner w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-2.5 lg:py-0 lg:h-14 flex items-center justify-between gap-3">
          <ol className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0 flex-1">
            <li className="inline-flex items-center flex-shrink-0">
              <Link
                href={homeHref}
                aria-current={page.slug === '' ? 'page' : undefined}
                className={`whitespace-nowrap transition-colors no-underline hover:no-underline ${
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
              const isDeepTrail = arr.length > 2;
              return (
                <React.Fragment key={crumb.href}>
                  <li aria-hidden="true" className="text-[var(--text-muted)] opacity-50 flex-shrink-0">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </li>
                  <li
                    className={
                      isLast
                        ? 'min-w-0 max-w-full'
                        : isDeepTrail
                          ? 'min-w-0 max-w-full lg:max-w-[180px] xl:max-w-[240px]'
                          : 'min-w-0 max-w-full lg:flex-shrink-0 lg:max-w-[220px] xl:max-w-none'
                    }
                  >
                    {isLast ? (
                      <span
                        title={crumb.label}
                        aria-current="page"
                        className="font-semibold text-[var(--text-page)] truncate block max-w-full"
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <Link
                        href={crumb.href}
                        title={crumb.label}
                        className="lg:block lg:truncate text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </li>
                </React.Fragment>
              );
            })}
          </ol>

          {/* Right side: Language Toggle (EN/RU) + Theme Dropdown */}
          <div className="hidden lg:flex items-center gap-1.5 flex-shrink-0">
            {hasRussian && (
              <LanguageToggle locale={page.locale} enHref={targetEnHref} ruHref={targetRuHref} />
            )}

            <ThemeDropdown locale={page.locale} />
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="guide-page-container flex-1 w-full max-w-[1620px] mx-auto px-4 sm:px-7 lg:px-10 py-4 sm:py-6 lg:py-7 flex flex-col">
        {/* Main Article + Sticky Right On-This-Page TOC */}
        <div className="flex-1 flex items-start justify-between gap-8 xl:gap-10 min-w-0">
          <article className="flex-1 min-w-0 w-full">
            {isHomeOverview && overviewGroups ? (
              <HomeOverview
                page={page}
                config={config}
                overviewGroups={overviewGroups}
                totalPages={totalPages ?? 0}
                totalSections={totalSections ?? 0}
              />
            ) : isSectionOverview && sectionOverview ? (
              <SectionOverview page={page} section={sectionOverview} />
            ) : (
              <>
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

                  <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-page)] leading-[1.16] wrap-anywhere">
                    {page.title}
                  </h1>
                </header>

                {/* Parsed Markdown Document */}
                <div
                  className="guide-prose"
                  dangerouslySetInnerHTML={{ __html: page.html }}
                />
              </>
            )}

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
                      <span className="block text-sm font-display font-semibold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] line-clamp-2 sm:truncate transition-colors">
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
                      <span className="block text-sm font-display font-semibold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] line-clamp-2 sm:truncate transition-colors">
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

          {/* Right Sticky "On This Page" Outline with scrollspy (xl+) */}
          {showRightToc && (
            <RightToc
              key={`${page.locale}:${page.slug}`}
              headings={page.headings}
              title={ui.onThisPage}
              minHeadingLevel={minHeadingLevel}
            />
          )}
        </div>
      </div>
    </div>
  );
}
