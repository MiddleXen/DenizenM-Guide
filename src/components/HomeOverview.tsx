import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  Compass,
  GitPullRequest,
  Info,
  Layers,
  Wrench,
} from 'lucide-react';
import { computeSpecialSectionSpans } from '@/lib/guide-overview';
import type { GuideConfig, GuidePage, OverviewGroup } from '@/lib/guide-types';
import { getUiStrings, localizeHref } from '@/lib/i18n';

interface HomeOverviewProps {
  page: GuidePage;
  config: GuideConfig;
  overviewGroups: OverviewGroup[];
  totalPages: number;
  totalSections: number;
}

function getSpecialSectionIcon(slug: string) {
  if (slug.includes('troubleshooting')) return Wrench;
  if (slug.includes('this-guide')) return BookOpen;
  if (slug.includes('non-denizen')) return Compass;
  if (slug.includes('contributing')) return GitPullRequest;
  return Layers;
}

export function HomeOverview({
  page,
  config,
  overviewGroups,
  totalPages,
  totalSections,
}: HomeOverviewProps) {
  const ui = getUiStrings(page.locale);
  const subtitle = page.locale === 'ru' ? config.siteSubtitleRu : config.siteSubtitle;

  const allSections = overviewGroups.flatMap((g) => g.sections);
  const firstStepsSec = allSections.find((s) => s.slug === 'guides/first-steps');
  const backgroundSec = allSections.find((s) => s.slug === 'guides/background');

  const primaryCtaHref =
    firstStepsSec?.href ||
    allSections[0]?.href ||
    page.next?.href ||
    localizeHref('/', page.locale);
  const secondaryCtaHref =
    backgroundSec && backgroundSec.href !== primaryCtaHref ? backgroundSec.href : null;

  const primaryGroup = overviewGroups[0] || null;
  const secondaryGroups = overviewGroups.slice(1);

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--table-border)] guide-hero-surface shadow-[var(--card-shadow)] p-5 sm:p-7 lg:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent-primary)]/50 to-transparent"
        />

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 xl:gap-8 items-center">
          <div className="min-w-0">
            <div className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--code-bg)] border border-[var(--table-border)] text-[11px] font-mono text-[var(--text-muted)] mb-3.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] flex-shrink-0" />
              <span>{ui.pagesCountFull(totalPages)}</span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span>{ui.sectionsCount(totalSections)}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-page)] leading-[1.14]">
              {page.title}
            </h1>

            <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--text-muted)] leading-relaxed max-w-2xl">
              {subtitle}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href={primaryCtaHref}
                className="inline-flex items-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white no-underline hover:no-underline transition-colors"
              >
                <span>{ui.startLearning}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              {secondaryCtaHref && (
                <Link
                  href={secondaryCtaHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--code-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] text-[var(--text-page)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] no-underline hover:no-underline transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{ui.readBackground}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Authentic DenizenScript mini-preview (xl+) — lines sized to avoid horizontal scrollbars */}
          <div
            aria-hidden="true"
            className="hidden xl:block rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden shadow-sm"
          >
            <div className="px-3 py-2 border-b border-[var(--code-border)] bg-[var(--primary-row-bg)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--table-border-hover)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--table-border-hover)]" />
                <span className="w-2 h-2 rounded-full bg-[var(--table-border-hover)]" />
                <span className="ml-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                  hello_world.dsc
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />
                DenizenScript
              </span>
            </div>
            <pre className="m-0 p-3.5 font-mono text-[12px] leading-[1.65] overflow-x-auto bg-transparent border-0">
              <code>
                <span className="script_comment_normal">{ui.sampleScriptComment}</span>
                {'\n'}
                <span className="script_key">hello_guide</span>
                <span className="script_colon">:</span>
                {'\n'}
                {'    '}
                <span className="script_key">type</span>
                <span className="script_colon">:</span>
                <span className="script_normal"> task</span>
                {'\n'}
                {'    '}
                <span className="script_key">script</span>
                <span className="script_colon">:</span>
                {'\n'}
                {'    '}
                <span className="script_normal">- </span>
                <span className="script_command">narrate</span>
                <span className="script_normal"> </span>
                <span className="script_quote_double">
                  &quot;{ui.sampleScriptMessage.split('<player.name>')[0]}
                  <span className="script_tag">&lt;player</span>
                  <span className="script_tag_dot">.</span>
                  <span className="script_tag">name&gt;</span>
                  {ui.sampleScriptMessage.split('<player.name>')[1] || ''}&quot;
                </span>
                {'\n'}
                {'    '}
                <span className="script_normal">- </span>
                <span className="script_command">give</span>
                <span className="script_normal"> diamond quantity</span>
                <span className="script_colon">:</span>
                <span className="script_normal">1</span>
              </code>
            </pre>
          </div>
        </div>
      </section>

      {/* Primary Learning Path: Connected Numbered Chapter Roadmap */}
      {primaryGroup && (
        <section aria-labelledby="home-primary-track">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <h2
                id="home-primary-track"
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-page)]"
              >
                {primaryGroup.label}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[var(--text-muted)]">
                {ui.homeTrackSubtitle}
              </p>
            </div>
            <span className="text-[11px] font-mono text-[var(--text-muted)] px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)]">
              {ui.sectionsCount(primaryGroup.sections.length)}
            </span>
          </div>

          <ol className="relative space-y-3 sm:space-y-3.5">
            {primaryGroup.sections.map((section, idx) => {
              const num = String(section.chapterNumber ?? idx + 1).padStart(2, '0');
              const isLast = idx === primaryGroup.sections.length - 1;
              const hasDesc = Boolean(section.description);
              return (
                <li key={section.slug} className="relative sm:flex sm:items-stretch sm:gap-4">
                  {/* Desktop/tablet timeline step rail */}
                  <div className="hidden sm:flex flex-col items-center flex-shrink-0 w-9 pt-4">
                    <Link
                      href={section.href}
                      aria-hidden="true"
                      tabIndex={-1}
                      className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] font-mono text-xs font-bold inline-flex items-center justify-center flex-shrink-0 no-underline hover:no-underline shadow-xs"
                    >
                      {num}
                    </Link>
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="w-px flex-1 mt-2 -mb-4 bg-gradient-to-b from-[var(--accent-border)] via-[var(--table-border)] to-[var(--table-border)]"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)] hover:border-[var(--table-border-hover)] shadow-[var(--card-shadow)] p-4 sm:p-5 transition-colors">
                    <div
                      className={`flex flex-col sm:flex-row justify-between gap-2.5 sm:gap-4 ${
                        hasDesc ? 'sm:items-start' : 'sm:items-center'
                      }`}
                    >
                      <div className={`flex gap-3 min-w-0 ${hasDesc ? 'items-start' : 'items-center'}`}>
                        <Link
                          href={section.href}
                          aria-hidden="true"
                          tabIndex={-1}
                          className="sm:hidden w-8 h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] font-mono text-xs font-bold inline-flex items-center justify-center flex-shrink-0 no-underline hover:no-underline"
                        >
                          {num}
                        </Link>
                        <div className="min-w-0">
                          <Link
                            href={section.href}
                            className="group inline-flex items-center gap-1.5 font-display text-base sm:text-[17px] font-bold text-[var(--text-page)] hover:text-[var(--accent-primary)] leading-snug no-underline hover:no-underline transition-colors"
                          >
                            <span className="wrap-anywhere">{section.title}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[var(--accent-primary)] opacity-70 sm:opacity-0 sm:-translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all flex-shrink-0" />
                          </Link>
                          {section.description && (
                            <p className="mt-1 text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                              {section.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0 pl-11 sm:pl-0">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)] text-[var(--text-muted)]">
                          {ui.lessonsCount(section.items.length)}
                        </span>
                        {section.totalReadingMinutes > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                            <Clock className="w-3 h-3 opacity-70" />
                            {ui.minShort(section.totalReadingMinutes)}
                          </span>
                        )}
                      </div>
                    </div>

                    {section.items.length > 0 && (
                      <div className="mt-3.5 pt-3 border-t border-[var(--row-border)] flex flex-wrap gap-1.5">
                        {section.items.map((item, itemIdx) => (
                          <Link
                            key={item.slug}
                            href={item.href}
                            prefetch={false}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium bg-[var(--primary-row-bg)] border border-[var(--row-border)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
                          >
                            <span className="font-mono text-[10px] opacity-55">
                              {String(itemIdx + 1).padStart(2, '0')}
                            </span>
                            <span className="wrap-anywhere">{item.title}</span>
                            {item.badge && (
                              <span className="text-[9.5px] font-mono font-semibold px-1 py-0.5 rounded bg-[var(--code-bg)] text-[var(--accent-primary)]">
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Secondary / Special Section Groups */}
      {secondaryGroups.map((group) => (
        <section key={group.label} aria-labelledby={`home-group-${group.groupIndex}`}>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <h2
                id={`home-group-${group.groupIndex}`}
                className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-page)]"
              >
                {group.label}
              </h2>
              {group.groupIndex === 1 && (
                <p className="mt-0.5 text-xs sm:text-sm text-[var(--text-muted)]">
                  {ui.specialSectionsSubtitle}
                </p>
              )}
            </div>
            <span className="text-[11px] font-mono text-[var(--text-muted)] px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)]">
              {ui.sectionsCount(group.sections.length)}
            </span>
          </div>

          {(() => {
            const spans = computeSpecialSectionSpans(group.sections);
            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {group.sections.map((section, idx) => {
                  const Icon = getSpecialSectionIcon(section.slug);
                  const spanFull = spans[idx];

                  if (spanFull && section.items.length === 1) {
                    const onlyItem = section.items[0];
                    return (
                      <div
                        key={section.slug}
                        className="md:col-span-2 rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)] hover:border-[var(--table-border-hover)] shadow-[var(--card-shadow)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
                      >
                        <div
                          className={`flex gap-3 min-w-0 flex-1 ${
                            section.description ? 'items-start' : 'items-center'
                          }`}
                        >
                          <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] border border-[var(--table-border)] text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={section.href}
                                className="font-display text-base font-bold text-[var(--text-page)] hover:text-[var(--accent-primary)] leading-snug wrap-anywhere no-underline hover:no-underline transition-colors"
                              >
                                {section.title}
                              </Link>
                              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)] text-[var(--text-muted)] flex-shrink-0">
                                {ui.lessonsCount(section.items.length)}
                              </span>
                            </div>
                            {section.description && (
                              <p className="mt-1 text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                                {section.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <Link
                          href={onlyItem.href}
                          prefetch={false}
                          className="group inline-flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--primary-row-bg)] border border-[var(--row-border)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/70 text-xs sm:text-[13px] font-medium text-[var(--text-page)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline md:max-w-[46%] xl:max-w-[380px] shrink"
                        >
                          <span className="min-w-0 wrap-anywhere">{onlyItem.title}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--accent-primary)] opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                        </Link>
                      </div>
                    );
                  }

                  if (spanFull && section.items.length > 1) {
                    const tileColsClass =
                      section.items.length === 2 || section.items.length === 4
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
                    return (
                      <div
                        key={section.slug}
                        className="md:col-span-2 flex flex-col rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)] hover:border-[var(--table-border-hover)] shadow-[var(--card-shadow)] overflow-hidden transition-colors"
                      >
                        <div className="p-4 sm:p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div
                              className={`flex gap-3 min-w-0 ${
                                section.description ? 'items-start' : 'items-center'
                              }`}
                            >
                              <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] border border-[var(--table-border)] text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0">
                                <Icon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={section.href}
                                  className="font-display text-base font-bold text-[var(--text-page)] hover:text-[var(--accent-primary)] leading-snug wrap-anywhere no-underline hover:no-underline transition-colors"
                                >
                                  {section.title}
                                </Link>
                                {section.description && (
                                  <p className="mt-1 text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
                                    {section.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)] text-[var(--text-muted)] flex-shrink-0">
                              {ui.lessonsCount(section.items.length)}
                            </span>
                          </div>
                        </div>

                        <ul
                          className={`border-t border-[var(--row-border)] bg-[var(--primary-row-bg)]/45 p-3 sm:p-3.5 grid ${tileColsClass} gap-2`}
                        >
                          {section.items.map((item) => (
                            <li key={item.slug} className="min-w-0">
                              <Link
                                href={item.href}
                                prefetch={false}
                                className="group h-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--card-bg)] border border-[var(--row-border)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]/60 text-xs sm:text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors no-underline hover:no-underline"
                              >
                                <span className="min-w-0 flex-1 wrap-anywhere">{item.title}</span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 text-[var(--accent-primary)] transition-all flex-shrink-0" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={section.slug}
                      className={`flex flex-col rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)] hover:border-[var(--table-border-hover)] shadow-[var(--card-shadow)] overflow-hidden transition-colors ${
                        spanFull ? 'md:col-span-2' : ''
                      }`}
                    >
                      <div className="p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className={`flex gap-3 min-w-0 ${
                              section.description ? 'items-start' : 'items-center'
                            }`}
                          >
                            <span className="w-8 h-8 rounded-lg bg-[var(--code-bg)] border border-[var(--table-border)] text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0">
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <Link
                                href={section.href}
                                className="font-display text-base font-bold text-[var(--text-page)] hover:text-[var(--accent-primary)] leading-snug wrap-anywhere no-underline hover:no-underline transition-colors"
                              >
                                {section.title}
                              </Link>
                              {section.description && (
                                <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                                  {section.description}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--code-bg)] border border-[var(--row-border)] text-[var(--text-muted)] flex-shrink-0">
                            {ui.lessonsCount(section.items.length)}
                          </span>
                        </div>
                      </div>

                      {section.items.length > 0 && (
                        <ul className="flex-1 border-t border-[var(--row-border)] bg-[var(--primary-row-bg)]/50 divide-y divide-[var(--row-border)]">
                          {section.items.map((item) => (
                            <li key={item.slug}>
                              <Link
                                href={item.href}
                                prefetch={false}
                                className="group flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/50 transition-colors no-underline hover:no-underline"
                              >
                                <span className="min-w-0 flex-1 wrap-anywhere">{item.title}</span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 text-[var(--accent-primary)] transition-all flex-shrink-0" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>
      ))}

      {/* Preserved author intro, notes & links from index.md in a dedicated compact note card */}
      {page.introHtml && (
        <section
          aria-labelledby="home-about-guide"
          className="rounded-2xl border border-[var(--table-border)] bg-[var(--card-bg)]/80 shadow-[var(--card-shadow)] p-4 sm:p-5"
        >
          <div className="flex items-center gap-2 mb-3">
            <span className="w-6 h-6 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0">
              <Info className="w-3.5 h-3.5" />
            </span>
            <h2
              id="home-about-guide"
              className="font-display text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]"
            >
              {ui.aboutThisGuide}
            </h2>
          </div>
          <div
            className="guide-prose guide-overview-prose"
            dangerouslySetInnerHTML={{ __html: page.introHtml }}
          />
        </section>
      )}
    </div>
  );
}
