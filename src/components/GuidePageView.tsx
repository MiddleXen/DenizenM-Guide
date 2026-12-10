import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Clock,
  FileCode2,
  Home,
  Pencil,
  Terminal,
} from 'lucide-react';
import type { GuideConfig, GuidePage } from '@/lib/guide-types';
import { slugToHref } from '@/lib/util';
import { ThemeDropdown } from './ThemeDropdown';
import { GuideFooter } from './GuideFooter';

interface GuidePageViewProps {
  page: GuidePage;
  config: GuideConfig;
  sourceCommit: string | null;
}

export function GuidePageView({ page, config, sourceCommit }: GuidePageViewProps) {
  const showRightToc = page.showToc !== false && page.headings.length >= 2;
  const minHeadingLevel =
    page.headings.length > 0 ? Math.min(...page.headings.map((h) => h.level)) : 2;

  return (
    <div className="flex-1 w-full max-w-[1260px] mx-auto px-4 sm:px-8 lg:px-10 py-5 sm:py-7 flex flex-col">
      {/* Top Breadcrumbs + Page Actions Bar (exact wy-breadcrumbs / wy-breadcrumbs-aside placement from guide.denizenscript.com) */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-6 border-b border-[var(--table-border)]"
      >
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0">
          <li className="inline-flex items-center">
            <Link
              href="/"
              aria-label="Home"
              className="inline-flex items-center justify-center w-6 h-6 rounded-md text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
            >
              <Home className="w-3.5 h-3.5" />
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
                    <span className="font-semibold text-[var(--text-page)] truncate block max-w-[240px] sm:max-w-[380px]">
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

        {/* Right side: View page source (from guide.denizenscript.com) + Edit + Meta Docs + Theme Dropdown (desktop) */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {page.githubSourceUrl && (
            <a
              href={page.githubSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="View Markdown source on GitHub"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View source</span>
            </a>
          )}

          {page.githubEditUrl && (
            <a
              href={page.githubEditUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Edit this page on GitHub"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </a>
          )}

          <a
            href={config.metaUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="DenizenM Meta Documentation"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Meta</span>
          </a>

          <div className="hidden lg:block">
            <ThemeDropdown />
          </div>
        </div>
      </div>

      {/* Main Article + Sticky Right On-This-Page TOC */}
      <div className="flex-1 flex items-start gap-10 min-w-0">
        <article className="flex-1 min-w-0 max-w-[820px]">
          <header className="mb-6">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              {page.sectionTitle && page.sectionSlug && page.sectionSlug !== page.slug && (
                <Link
                  href={slugToHref(page.sectionSlug)}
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
                  {page.readingTimeMinutes} min read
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

          {/* Footer Previous / Next Buttons (exact rst-footer-buttons placement from guide.denizenscript.com!) */}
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
                  className="group flex-1 sm:max-w-[48%] px-4 py-3 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] flex items-center gap-3 no-underline hover:no-underline transition-all"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] group-hover:bg-[var(--accent-soft)] text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0 transition-colors">
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Previous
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
                  className="group flex-1 sm:max-w-[48%] px-4 py-3 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] flex items-center justify-end gap-3 no-underline hover:no-underline transition-all sm:ml-auto"
                >
                  <span className="min-w-0 text-right">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Next
                    </span>
                    <span className="block text-sm font-display font-semibold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] truncate transition-colors">
                      {page.next.title}
                    </span>
                  </span>
                  <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] group-hover:bg-[var(--accent-soft)] text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0 transition-colors">
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </Link>
              )}
            </nav>
          )}

          <GuideFooter config={config} sourceCommit={sourceCommit} />
        </article>

        {/* Right Sticky "On This Page" Outline (xl+) */}
        {showRightToc && (
          <aside className="hidden xl:block w-[220px] flex-shrink-0 sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto guide-sidebar-scroll">
            <div className="pl-4 border-l border-[var(--row-border)]">
              <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2.5">
                On This Page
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
