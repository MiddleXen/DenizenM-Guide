import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, FileText, Home, Search, Terminal } from 'lucide-react';
import { getGuideIndex } from '@/lib/guide-store';
import { searchGuides } from '@/lib/search';
import { ThemeDropdown } from '@/components/ThemeDropdown';
import { GuideFooter } from '@/components/GuideFooter';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Search',
  description: 'Search across all DenizenM Guide pages, tutorials, and script examples.',
  robots: { index: false, follow: true },
};

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q = '' } = await searchParams;
  const index = await getGuideIndex();
  const res = searchGuides(index, q, 40);

  return (
    <div className="flex-1 w-full max-w-[1040px] mx-auto px-4 sm:px-8 lg:px-10 py-5 sm:py-7 flex flex-col">
      {/* Top Breadcrumbs Bar */}
      <div
        role="navigation"
        aria-label="Page navigation"
        className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-6 border-b border-[var(--table-border)]"
      >
        <ol className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <li>
            <Link
              href="/"
              aria-label="Home"
              className="inline-flex items-center justify-center w-6 h-6 rounded-md text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
            >
              <Home className="w-3.5 h-3.5" />
            </Link>
          </li>
          <li aria-hidden="true" className="opacity-50">
            <ChevronRight className="w-3.5 h-3.5" />
          </li>
          <li className="font-semibold text-[var(--text-page)]">Search</li>
        </ol>

        <div className="flex items-center gap-1.5">
          <a
            href={index.config.metaUrl}
            target="_blank"
            rel="noopener noreferrer"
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

      <div className="flex-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[var(--text-page)]">
          Search <span className="text-[var(--accent-primary)]">Guides</span>
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          Search across {index.totalPages} guide pages, headings, and script examples.
        </p>

        <form action="/search" method="get" className="mt-5 max-w-2xl">
          <div className="search-shell flex items-center rounded-xl bg-[var(--input-bg)] border border-[var(--table-border)] p-1.5 shadow-[var(--card-shadow)]">
            <Search className="ml-2.5 w-4 h-4 text-[var(--text-muted)] flex-shrink-0" />
            <input
              type="text"
              name="q"
              defaultValue={res.query}
              placeholder="Search task scripts, flags, loops, world events, NPCs..."
              aria-label="Search guides"
              autoFocus
              className="flex-1 min-w-0 px-3 py-1.5 bg-transparent text-sm text-[var(--text-page)] placeholder-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white cursor-pointer transition-colors"
            >
              Search
            </button>
          </div>
        </form>

        {res.query && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-[var(--text-muted)]">
              <div>
                Found <span className="font-mono font-bold text-[var(--accent-primary)]">{res.total}</span>{' '}
                {res.total === 1 ? 'page' : 'pages'} for{' '}
                <span className="font-semibold text-[var(--text-page)]">&ldquo;{res.effectiveQuery}&rdquo;</span>
                {res.layoutCorrected && (
                  <span className="ml-1.5 text-[11px] text-[var(--accent-primary)]">
                    (auto-converted keyboard layout from &ldquo;{res.query}&rdquo;)
                  </span>
                )}
              </div>
            </div>

            {res.results.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--card-bg)] border border-[var(--table-border)] text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-page)]">No matching guide pages found.</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Try fewer keywords, or search commands &amp; tags directly in{' '}
                  <a
                    href={`${index.config.metaUrl}/Docs/Search/${encodeURIComponent(res.query)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[var(--accent-primary)]"
                  >
                    DenizenM Meta Documentation
                  </a>
                  .
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {res.results.map((item) => (
                  <Link
                    key={item.slug || '__home'}
                    href={item.href}
                    className="group block p-4 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] shadow-[var(--card-shadow)] transition-all no-underline hover:no-underline"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-[var(--accent-primary)] flex-shrink-0" />
                        <h2 className="font-display text-base font-bold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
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
                    <div className="mt-2 text-[11px] font-mono text-[var(--text-muted)] opacity-75">
                      {item.href}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <GuideFooter config={index.config} sourceCommit={index.sourceCommit} />
    </div>
  );
}
