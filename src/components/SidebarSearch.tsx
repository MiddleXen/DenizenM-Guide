'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, X, ArrowRight, FileText } from 'lucide-react';
import type { GuideSearchResult } from '@/lib/guide-types';

interface SidebarSearchProps {
  onNavigate?: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function SidebarSearch({ onNavigate, inputRef: externalRef }: SidebarSearchProps) {
  const router = useRouter();
  const internalRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef || internalRef;
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GuideSearchResult[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [effectiveQuery, setEffectiveQuery] = useState('');
  const [layoutCorrected, setLayoutCorrected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // Debounced search against /api/search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setTotalMatches(0);
      setEffectiveQuery('');
      setLayoutCorrected(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=8`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          results?: GuideSearchResult[];
          total?: number;
          effectiveQuery?: string;
          layoutCorrected?: boolean;
        };
        const items = Array.isArray(data.results) ? data.results : [];
        setResults(items);
        setTotalMatches(typeof data.total === 'number' ? data.total : items.length);
        setEffectiveQuery(data.effectiveQuery || trimmed);
        setLayoutCorrected(Boolean(data.layoutCorrected));
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setResults([]);
          setTotalMatches(0);
        }
      } finally {
        setLoading(false);
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const itemEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
    itemEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const submitFullSearch = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setOpen(false);
    onNavigate?.();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (results.length > 0 ? Math.min(prev + 1, results.length - 1) : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > -1 ? prev - 1 : -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && results[activeIndex]) {
        const target = results[activeIndex];
        setOpen(false);
        onNavigate?.();
        router.push(target.href);
      } else {
        submitFullSearch();
      }
    }
  };

  return (
    <div className="relative" ref={containerRef} role="search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitFullSearch();
        }}
        className="search-shell relative flex items-center w-full rounded-lg bg-[var(--input-bg)] border border-[var(--table-border)]"
      >
        <Search className="ml-2.5 w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none flex-shrink-0" />
        <input
          ref={inputRef}
          type="text"
          name="q"
          aria-label="Search docs"
          placeholder="Search docs..."
          value={query}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => {
            if (query.trim()) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-w-0 px-2 py-1.5 bg-transparent text-xs text-[var(--text-page)] placeholder-[var(--text-muted)] focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setOpen(false);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="mr-1.5 w-5 h-5 inline-flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-page)] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        ) : (
          <kbd className="hidden sm:inline-flex mr-2 px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] bg-[var(--code-bg)] border border-[var(--table-border)] rounded pointer-events-none select-none">
            Ctrl K
          </kbd>
        )}
      </form>

      {open && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] shadow-2xl overflow-hidden z-[90] animate-fade-in">
          {layoutCorrected && effectiveQuery && (
            <div className="px-3 py-1.5 text-[11px] bg-[var(--accent-soft)] text-[var(--accent-primary)] border-b border-[var(--row-border)]">
              Showing results for <span className="font-mono font-semibold">{effectiveQuery}</span>
            </div>
          )}

          {loading && results.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">Searching guides...</div>
          ) : results.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">
              No guide pages matching &ldquo;{query.trim()}&rdquo;
            </div>
          ) : (
            <ul ref={listRef} className="max-h-72 overflow-y-auto divide-y divide-[var(--row-border)]">
              {results.map((item, idx) => (
                <li key={item.slug || '__home'}>
                  <Link
                    href={item.href}
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className={`block px-3 py-2 text-left transition-colors no-underline hover:no-underline ${
                      idx === activeIndex
                        ? 'bg-[var(--accent-soft)] text-[var(--text-page)]'
                        : 'hover:bg-[var(--code-bg)] text-[var(--text-page)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3 h-3 text-[var(--accent-primary)] flex-shrink-0" />
                      <span className="text-xs font-semibold truncate">{item.title}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-medium text-[var(--accent-primary)] opacity-85 truncate">
                      {item.sectionTitle}
                    </div>
                    {item.snippet && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-2 leading-snug">
                        {item.snippet}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={submitFullSearch}
            className="w-full px-3 py-2 text-[11px] font-semibold text-[var(--accent-primary)] bg-[var(--primary-row-bg)] hover:bg-[var(--accent-soft)] border-t border-[var(--row-border)] flex items-center justify-between cursor-pointer"
          >
            <span>
              {totalMatches > 0
                ? `See all ${totalMatches} results for “${query.trim()}”`
                : `See all results for “${query.trim()}”`}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
