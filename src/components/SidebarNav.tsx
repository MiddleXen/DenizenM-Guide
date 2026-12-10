'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, Plus, Minus } from 'lucide-react';
import type { NavGroup } from '@/lib/guide-types';

interface SidebarNavProps {
  navGroups: NavGroup[];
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

export function SidebarNav({ navGroups, onNavigate }: SidebarNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const committedPath = normalizePath(pathname || '/');
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null);
  const activePath = optimisticPath ?? committedPath;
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

  return (
    <nav aria-label="Guide navigation" className="px-2.5 py-3 space-y-4 select-none">
      {navGroups.map((group, gIdx) => (
        <div key={`${group.label}-${gIdx}`}>
          {gIdx > 0 && <div className="mb-3 mx-1.5 border-t border-[var(--row-border)]" />}
          <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.sections.map((section) => {
              const secPath = section.href ? normalizePath(section.href) : '';
              const isSectionExact = Boolean(secPath && activePath === secPath);
              const isInsideSection = sectionContainsPath(section, activePath);
              const isOpen = Boolean(expanded[section.slug]);
              const hasChildren = section.items.length > 0;

              return (
                <li key={section.slug}>
                  <div
                    className={`flex items-start rounded-lg border ${
                      isSectionExact
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                        : isInsideSection
                          ? 'bg-[var(--card-bg)]/80 border-[var(--table-border)] text-[var(--text-page)]'
                          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--accent-soft)]/60'
                    }`}
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => toggleSection(section.slug)}
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${section.title}`}
                        className="pl-2 pr-1.5 py-2 text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-none cursor-pointer flex-shrink-0"
                      >
                        {isOpen ? (
                          <Minus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="pl-2.5 pr-1 pt-[9px] pb-2 flex-shrink-0">
                        <ChevronRight className="w-3 h-3 opacity-50" />
                      </span>
                    )}

                    {section.href ? (
                      <Link
                        href={section.href}
                        prefetch={false}
                        onMouseEnter={() => prefetchHref(section.href)}
                        onFocus={() => prefetchHref(section.href)}
                        onPointerDown={() => prefetchHref(section.href)}
                        onClick={() => handleSectionLinkClick(section.slug, section.href)}
                        className={`flex-1 min-w-0 pr-2.5 py-1.5 text-[13px] leading-snug whitespace-normal break-words [overflow-wrap:anywhere] no-underline hover:no-underline ${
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
                        className={`flex-1 min-w-0 pr-2.5 py-1.5 text-left text-[13px] leading-snug whitespace-normal break-words [overflow-wrap:anywhere] transition-none cursor-pointer ${
                          isInsideSection ? 'font-semibold text-[var(--text-page)]' : 'font-medium text-inherit'
                        }`}
                      >
                        {section.title}
                      </button>
                    )}
                  </div>

                  {hasChildren && isOpen && (
                    <ul className="mt-1 ml-3.5 pl-2.5 border-l border-[var(--table-border)] space-y-0.5">
                      {section.items.map((item) => {
                        const isActive = activePath === normalizePath(item.href);
                        return (
                          <li key={item.slug}>
                            <Link
                              href={item.href}
                              prefetch={false}
                              onMouseEnter={() => prefetchHref(item.href)}
                              onFocus={() => prefetchHref(item.href)}
                              onPointerDown={() => prefetchHref(item.href)}
                              onClick={() => handleItemClick(item.href)}
                              className={`flex items-start justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[12.5px] leading-snug border no-underline hover:no-underline ${
                                isActive
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
                                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--card-bg)]'
                              }`}
                            >
                              <span className="min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]">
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
