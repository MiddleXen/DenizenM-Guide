'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
  const pathname = usePathname();
  const currentPath = normalizePath(pathname || '/');

  // Track explicitly expanded/collapsed sections; active section auto-expands on route change
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const g of navGroups) {
      for (const sec of g.sections) {
        if (sectionContainsPath(sec, currentPath)) {
          init[sec.slug] = true;
        }
      }
    }
    return init;
  });

  useEffect(() => {
    for (const g of navGroups) {
      for (const sec of g.sections) {
        if (sectionContainsPath(sec, currentPath)) {
          setExpanded((prev) => (prev[sec.slug] ? prev : { ...prev, [sec.slug]: true }));
        }
      }
    }
  }, [currentPath, navGroups]);

  const toggleSection = (slug: string) => {
    setExpanded((prev) => ({ ...prev, [slug]: !prev[slug] }));
  };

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
              const isSectionExact = Boolean(secPath && currentPath === secPath);
              const isInsideSection = sectionContainsPath(section, currentPath);
              const isOpen = Boolean(expanded[section.slug]);
              const hasChildren = section.items.length > 0;

              return (
                <li key={section.slug}>
                  <div
                    className={`flex items-center rounded-lg border transition-colors ${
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
                        className="pl-2 pr-1 py-2 text-[var(--text-muted)] hover:text-[var(--accent-primary)] cursor-pointer flex-shrink-0"
                      >
                        {isOpen ? (
                          <Minus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    ) : (
                      <span className="pl-2.5 pr-1 py-2 flex-shrink-0">
                        <ChevronRight className="w-3 h-3 opacity-50" />
                      </span>
                    )}

                    {section.href ? (
                      <Link
                        href={section.href}
                        onClick={onNavigate}
                        className={`flex-1 min-w-0 pr-2.5 py-1.5 text-[13px] leading-snug no-underline hover:no-underline truncate ${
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
                        className={`flex-1 min-w-0 pr-2.5 py-1.5 text-left text-[13px] leading-snug truncate cursor-pointer ${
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
                        const isActive = currentPath === normalizePath(item.href);
                        return (
                          <li key={item.slug}>
                            <Link
                              href={item.href}
                              onClick={onNavigate}
                              className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[12.5px] leading-snug border transition-colors no-underline hover:no-underline ${
                                isActive
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
                                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--card-bg)]'
                              }`}
                            >
                              <span className="truncate">{item.title}</span>
                              {item.badge && (
                                <span className="text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--code-bg)] text-[var(--accent-primary)] border border-[var(--table-border)] flex-shrink-0">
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
