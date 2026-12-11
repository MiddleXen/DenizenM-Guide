'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, ChevronRight, Home } from 'lucide-react';
import type { NavGroup } from '@/lib/guide-types';
import { getUiStrings, type GuideLocale } from '@/lib/i18n';

interface SidebarNavProps {
  navGroups: NavGroup[];
  homeHref: string;
  locale: GuideLocale;
  isMobile?: boolean;
  onNavigate?: () => void;
}

function normalizePath(p: string): string {
  if (!p || p === '/') return '/';
  const decoded = p
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');
  return decoded.replace(/\/+$/, '').replace(/\/index$/, '').replace(/\.(html|md)$/i, '') || '/';
}

function sectionContainsPath(section: NavGroup['sections'][number], currentPath: string): boolean {
  const secPath = section.href ? normalizePath(section.href) : '';
  if (secPath && (currentPath === secPath || currentPath.startsWith(secPath + '/'))) {
    return true;
  }
  return section.items.some((item) => normalizePath(item.href) === currentPath);
}

export function SidebarNav({
  navGroups,
  homeHref,
  locale,
  isMobile = false,
  onNavigate,
}: SidebarNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const ui = getUiStrings(locale);
  const committedPath = normalizePath(pathname || '/');
  const normalizedHome = normalizePath(homeHref);
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null);
  const activePath = optimisticPath ?? committedPath;
  const navRef = useRef<HTMLElement>(null);
  const prefetchedRef = useRef<Set<string>>(new Set());

  const prefetchHref = useCallback(
    (href: string) => {
      if (!href || prefetchedRef.current.has(href)) return;
      prefetchedRef.current.add(href);
      router.prefetch(href);
    },
    [router]
  );

  // Clear optimistic override once route transition finishes (or safety-reset if navigation stalls/aborts)
  useEffect(() => {
    setOptimisticPath(null);
  }, [committedPath]);

  useEffect(() => {
    if (!optimisticPath) return;
    const timer = window.setTimeout(() => setOptimisticPath(null), 4000);
    return () => window.clearTimeout(timer);
  }, [optimisticPath]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const g of navGroups) {
      for (const sec of g.sections) {
        if (sectionContainsPath(sec, committedPath)) {
          init[sec.slug] = true;
        }
      }
    }
    return init;
  });

  useEffect(() => {
    for (const g of navGroups) {
      for (const sec of g.sections) {
        if (sectionContainsPath(sec, committedPath)) {
          setExpanded((prev) => (prev[sec.slug] ? prev : { ...prev, [sec.slug]: true }));
        }
      }
    }
  }, [committedPath, navGroups]);

  const toggleSection = useCallback((slug: string) => {
    setExpanded((prev) => ({ ...prev, [slug]: !prev[slug] }));
  }, []);

  const handleSectionLinkClick = useCallback(
    (slug: string, href: string) => {
      // Immediately expand section & highlight on frame 0 without waiting for network navigation
      setExpanded((prev) => (prev[slug] ? prev : { ...prev, [slug]: true }));
      const target = normalizePath(href);
      if (target !== committedPath) {
        setOptimisticPath(target);
      }
      onNavigate?.();
    },
    [committedPath, onNavigate]
  );

  const handleItemClick = useCallback(
    (href: string) => {
      const target = normalizePath(href);
      if (target !== committedPath) {
        setOptimisticPath(target);
      }
      onNavigate?.();
    },
    [committedPath, onNavigate]
  );

  useEffect(() => {
    if (!isMobile) return;
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector<HTMLElement>('[aria-current="page"]');
    if (activeEl) {
      try {
        activeEl.scrollIntoView({ block: 'center', behavior: 'auto' });
      } catch {
        activeEl.scrollIntoView();
      }
    }
  }, [isMobile]);

  const isHomeActive = activePath === normalizedHome;

  return (
    <nav ref={navRef} aria-label={ui.navMenuLabel} className="px-2.5 py-3 space-y-3.5 select-none">
      {/* Dedicated Home link in the left sidebar */}
      <div className="pb-2.5 border-b border-[var(--row-border)]">
        <Link
          href={homeHref}
          prefetch={false}
          aria-current={isHomeActive ? 'page' : undefined}
          onMouseEnter={() => prefetchHref(homeHref)}
          onFocus={() => prefetchHref(homeHref)}
          onPointerDown={() => prefetchHref(homeHref)}
          onClick={() => handleItemClick(homeHref)}
          className={`flex items-center gap-2.5 rounded-lg border no-underline hover:no-underline ${
            isMobile ? 'px-3 py-2.5 text-[14px]' : 'px-2.5 py-2 text-[13px]'
          } leading-snug ${
            isHomeActive
              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--accent-soft)]/60 font-medium'
          }`}
        >
          <Home className="w-4 h-4 flex-shrink-0" />
          <span className="min-w-0 flex-1 whitespace-normal wrap-anywhere">{ui.homeLabel}</span>
        </Link>
      </div>

      {navGroups.map((group, gIdx) => (
        <div key={`${group.label}-${gIdx}`}>
          {gIdx > 0 && <div className="mb-3 mx-1.5 border-t border-[var(--row-border)]" />}
          <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {group.label}
          </div>
          <ul className={isMobile ? 'space-y-1' : 'space-y-0.5'}>
            {group.sections.map((section) => {
              const secPath = section.href ? normalizePath(section.href) : '';
              const isSectionExact = Boolean(secPath && activePath === secPath);
              const isInsideSection = sectionContainsPath(section, activePath);
              const isOpen = Boolean(expanded[section.slug]);
              const hasChildren = section.items.length > 0;
              // On mobile, when the section accordion is open, the child "Section overview" row carries the active accent pill;
              // avoid double-highlighting both the header toggle and the overview link at the same time.
              const highlightParentExact = isSectionExact && !(isMobile && hasChildren && isOpen);

              const rowSurfaceClass = highlightParentExact
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                : isInsideSection
                  ? 'bg-[var(--card-bg)]/80 border-[var(--table-border)] text-[var(--text-page)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--accent-soft)]/60';

              return (
                <li key={section.slug}>
                  {isMobile && hasChildren ? (
                    /* Mobile accordion: tapping anywhere on the category row expands/collapses it */
                    <button
                      type="button"
                      onClick={() => toggleSection(section.slug)}
                      aria-expanded={isOpen}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left cursor-pointer transition-none ${rowSurfaceClass}`}
                    >
                      <span
                        className={`min-w-0 flex-1 text-[14px] leading-snug whitespace-normal wrap-anywhere ${
                          highlightParentExact
                            ? 'font-semibold text-[var(--accent-primary)]'
                            : isInsideSection
                              ? 'font-semibold text-[var(--text-page)]'
                              : 'font-medium text-inherit'
                        }`}
                      >
                        {section.title}
                      </span>
                      <span className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="text-[10.5px] font-mono text-[var(--text-muted)] opacity-80">
                          {section.items.length}
                        </span>
                        <ChevronRight
                          className={`w-4 h-4 transition-transform duration-150 ${
                            isOpen ? 'rotate-90 text-[var(--accent-primary)]' : 'opacity-65'
                          }`}
                        />
                      </span>
                    </button>
                  ) : (
                    <div className={`flex items-stretch rounded-lg border ${rowSurfaceClass}`}>
                      {section.href ? (
                        <Link
                          href={section.href}
                          prefetch={false}
                          aria-current={isSectionExact ? 'page' : undefined}
                          onMouseEnter={() => prefetchHref(section.href)}
                          onFocus={() => prefetchHref(section.href)}
                          onPointerDown={() => prefetchHref(section.href)}
                          onClick={() => handleSectionLinkClick(section.slug, section.href)}
                          className={`flex-1 min-w-0 ${
                            isMobile ? 'px-3 py-2.5 text-[14px]' : 'pl-2.5 pr-1.5 py-1.5 text-[13px]'
                          } leading-snug whitespace-normal wrap-anywhere no-underline hover:no-underline ${
                            isSectionExact
                              ? 'font-semibold text-[var(--accent-primary)]'
                              : isInsideSection
                                ? 'font-semibold text-[var(--text-page)]'
                                : 'font-medium text-inherit'
                          }`}
                        >
                          {section.title}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSection(section.slug)}
                          aria-expanded={isOpen}
                          className={`flex-1 min-w-0 text-left ${
                            isMobile ? 'px-3 py-2.5 text-[14px]' : 'pl-2.5 pr-1.5 py-1.5 text-[13px]'
                          } leading-snug whitespace-normal wrap-anywhere transition-none cursor-pointer ${
                            isInsideSection ? 'font-semibold text-[var(--text-page)]' : 'font-medium text-inherit'
                          }`}
                        >
                          {section.title}
                        </button>
                      )}

                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleSection(section.slug)}
                          aria-expanded={isOpen}
                          aria-label={isOpen ? ui.collapseSection(section.title) : ui.expandSection(section.title)}
                          className="w-8 self-stretch inline-flex items-center justify-center rounded-r-lg text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/70 transition-none cursor-pointer flex-shrink-0"
                        >
                          <ChevronRight
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isOpen ? 'rotate-90 text-[var(--accent-primary)]' : 'opacity-65'
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  )}

                  {hasChildren && isOpen && (
                    <ul
                      className={`mt-1 ml-3 pl-2.5 border-l border-[var(--table-border)] ${
                        isMobile ? 'space-y-1' : 'space-y-0.5'
                      }`}
                    >
                      {isMobile && section.href && (
                        <li>
                          <Link
                            href={section.href}
                            prefetch={false}
                            aria-current={isSectionExact ? 'page' : undefined}
                            onPointerDown={() => prefetchHref(section.href)}
                            onClick={() => handleSectionLinkClick(section.slug, section.href)}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] leading-snug border no-underline hover:no-underline ${
                              isSectionExact
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
                                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--card-bg)] font-medium'
                            }`}
                          >
                            <BookOpen className="w-3.5 h-3.5 flex-shrink-0 opacity-80" />
                            <span className="min-w-0 flex-1 whitespace-normal wrap-anywhere">
                              {ui.sectionOverview}
                            </span>
                          </Link>
                        </li>
                      )}

                      {section.items.map((item) => {
                        const isActive = activePath === normalizePath(item.href);
                        return (
                          <li key={item.slug}>
                            <Link
                              href={item.href}
                              prefetch={false}
                              aria-current={isActive ? 'page' : undefined}
                              onMouseEnter={() => prefetchHref(item.href)}
                              onFocus={() => prefetchHref(item.href)}
                              onPointerDown={() => prefetchHref(item.href)}
                              onClick={() => handleItemClick(item.href)}
                              className={`flex items-start justify-between gap-1.5 rounded-lg leading-snug border no-underline hover:no-underline ${
                                isMobile ? 'px-3 py-2.5 text-[13.5px]' : 'px-2.5 py-1.5 text-[12.5px]'
                              } ${
                                isActive
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
                                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--card-bg)]'
                              }`}
                            >
                              <span className="min-w-0 flex-1 whitespace-normal wrap-anywhere">
                                {item.title}
                              </span>
                              {item.badge && (
                                <span className="mt-0.5 text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--code-bg)] text-[var(--accent-primary)] border border-[var(--table-border)] flex-shrink-0">
                                  {item.badge}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
