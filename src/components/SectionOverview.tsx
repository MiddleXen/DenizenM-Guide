import React from 'react';
import Link from 'next/link';
import { ArrowRight, Clock } from 'lucide-react';
import type { GuidePage, OverviewSection } from '@/lib/guide-types';
import { getUiStrings } from '@/lib/i18n';

interface SectionOverviewProps {
  page: GuidePage;
  section: OverviewSection;
}

export function SectionOverview({ page, section }: SectionOverviewProps) {
  const ui = getUiStrings(page.locale);
  const firstLesson = section.items[0] || null;
  const chapterNum = section.chapterNumber
    ? String(section.chapterNumber).padStart(2, '0')
    : null;

  return (
    <div className="space-y-7">
      {/* Section Header Card */}
      <header className="relative overflow-hidden rounded-2xl border border-[var(--table-border)] guide-hero-surface shadow-[var(--card-shadow)] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent-primary)]/45 to-transparent"
        />

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
            {section.groupLabel}
          </span>
          {chapterNum && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-[var(--code-bg)] text-[var(--text-page)] border border-[var(--table-border)]">
              {ui.chapterLabel(chapterNum)}
            </span>
          )}
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono text-[var(--text-muted)] bg-[var(--code-bg)] border border-[var(--row-border)]">
            {ui.lessonsCount(section.items.length)}
          </span>
          {section.totalReadingMinutes > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
              <Clock className="w-3 h-3 opacity-75" />
              {ui.minShort(section.totalReadingMinutes)}
            </span>
          )}
        </div>

        <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-page)] leading-[1.15]">
          {page.title}
        </h1>

        {page.introHtml && (
          <div className="mt-4">
            <div
              className="guide-prose guide-overview-prose"
              dangerouslySetInnerHTML={{ __html: page.introHtml }}
            />
          </div>
        )}

        {firstLesson && (
          <div className="mt-5 pt-4 border-t border-[var(--row-border)] flex flex-wrap items-center gap-3">
            <Link
              href={firstLesson.href}
              className="inline-flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white no-underline hover:no-underline transition-colors"
            >
              <span>{ui.startSection}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <span className="text-xs text-[var(--text-muted)] min-w-0 wrap-anywhere">
              <span className="font-mono text-[var(--accent-primary)] font-semibold mr-1.5">
                01
              </span>
              {firstLesson.title}
            </span>
          </div>
        )}
      </header>

      {/* Ordered Section Syllabus */}
      {section.items.length > 0 && (
        <section aria-labelledby="section-syllabus-heading">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2
              id="section-syllabus-heading"
              className="font-display text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]"
            >
              {ui.inThisSection}
            </h2>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              {ui.lessonsCount(section.items.length)}
            </span>
          </div>

          <ol className="rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] overflow-hidden divide-y divide-[var(--row-border)]">
            {section.items.map((item, idx) => (
              <li key={item.slug}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className="group flex items-start sm:items-center gap-3.5 sm:gap-4 px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-[var(--accent-soft)]/50 transition-colors no-underline hover:no-underline"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] border border-[var(--table-border)] group-hover:bg-[var(--accent-soft)] group-hover:border-[var(--accent-border)] text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] font-mono text-xs font-bold inline-flex items-center justify-center flex-shrink-0 mt-0.5 sm:mt-0 transition-colors">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[15px] sm:text-base font-bold text-[var(--text-page)] group-hover:text-[var(--accent-primary)] leading-snug wrap-anywhere transition-colors">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex-shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    )}
                    {item.wordCount > 40 && (
                      <span className="mt-1.5 sm:hidden inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                        <Clock className="w-3 h-3 opacity-70" />
                        {ui.minShort(item.readingTimeMinutes)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 flex-shrink-0 self-center">
                    {item.wordCount > 40 && (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)]">
                        <Clock className="w-3 h-3 opacity-70" />
                        {ui.minShort(item.readingTimeMinutes)}
                      </span>
                    )}
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition-all" />
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
