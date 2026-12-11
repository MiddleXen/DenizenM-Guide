'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, X, FileText } from 'lucide-react';
import type { GuideSearchResult } from '@/lib/guide-types';
import { getUiStrings, type GuideLocale } from '@/lib/i18n';
import { pickSelectedSearchResult, stepSearchHighlight } from '@/lib/search';

interface SidebarSearchProps {
  locale: GuideLocale;
  onNavigate?: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function SidebarSearch({ locale, onNavigate, inputRef: externalRef }: SidebarSearchProps) {
  const router = useRouter();
  const ui = getUiStrings(locale);
  const internalRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef || internalRef;
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GuideSearchResult[]>([]);
  const [resultsKey, setResultsKey] = useState('');
  const [totalMatches, setTotalMatches] = useState(0);
  const [effectiveQuery, setEffectiveQuery] = useState('');
  const [layoutCorrected, setLayoutCorrected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);

  const trimmedQuery = query.trim();
  const currentKey = trimmedQuery ? `${locale}:${trimmedQuery}:${retryNonce}` : '';
  const isStale = Boolean(currentKey) && resultsKey !== currentKey;

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    setActiveIndex(-1);

    if (!trimmedQuery) {
      setResults([]);
      setResultsKey('');
      setTotalMatches(0);
      setEffectiveQuery('');
      setLayoutCorrected(false);
      setSearchError(false);
      setLoading(false);
      return;
    }

    const requestKey = `${locale}:${trimmedQuery}:${retryNonce}`;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError(false);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmedQuery)}&limit=100&lang=${encodeURIComponent(locale)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setResults([]);
            setTotalMatches(0);
            setEffectiveQuery(trimmedQuery);
            setLayoutCorrected(false);
            setSearchError(true);
            setResultsKey(requestKey);
          }
          return;
        }
        const data = (await res.json()) as {
          results?: GuideSearchResult[];
          total?: number;
          effectiveQuery?: string;
          layoutCorrected?: boolean;
        };
        if (controller.signal.aborted) return;
        const items = Array.isArray(data.results) ? data.results : [];
        setResults(items);
        setTotalMatches(typeof data.total === 'number' ? data.total : items.length);
        setEffectiveQuery(data.effectiveQuery || trimmedQuery);
        setLayoutCorrected(Boolean(data.layoutCorrected));
        setSearchError(false);
        setResultsKey(requestKey);
        setActiveIndex(-1);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setResults([]);
          setTotalMatches(0);
          setEffectiveQuery(trimmedQuery);
          setLayoutCorrected(false);
          setSearchError(true);
          setResultsKey(requestKey);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, locale, retryNonce]);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const itemEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
    itemEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const openSelectedResult = () => {
    if (!trimmedQuery) return;
    if (searchError && !isStale) {
      setOpen(true);
      setRetryNonce((n) => n + 1);
      return;
    }
    const target = pickSelectedSearchResult(results, activeIndex, isStale);
    if (!target) {
      setOpen(true);
      return;
    }
    setOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
    router.push(target.href);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => stepSearchHighlight(prev, 'next', results.length, isStale));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) {
        setActiveIndex((prev) => stepSearchHighlight(prev, 'prev', results.length, isStale));
      }
    } else if (e.key === 'Escape') {
      if (open && trimmedQuery.length > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openSelectedResult();
    }
  };

  return (
    <div className="relative" ref={containerRef} role="search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          openSelectedResult();
        }}
        className="search-shell relative flex items-center w-full rounded-lg bg-[var(--input-bg)] border border-[var(--table-border-hover)] hover:border-[var(--accent-border)]"
      >
        <Search className="ml-2.5 w-4 h-4 text-[var(--text-muted)] pointer-events-none flex-shrink-0" />
        <input
          ref={inputRef}
          type="text"
          name="q"
          enterKeyHint="search"
          aria-label={ui.searchAriaLabel}
          placeholder={ui.searchPlaceholder}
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
            if (query.trim()) {
              setOpen(true);
              if (searchError && !isStale) {
                setRetryNonce((n) => n + 1);
              }
            }
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-w-0 px-2.5 py-2 bg-transparent text-base lg:text-[13px] leading-snug text-[var(--text-page)] placeholder:text-[var(--text-muted)] placeholder:opacity-100 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setResultsKey('');
              setTotalMatches(0);
              setEffectiveQuery('');
              setLayoutCorrected(false);
              setSearchError(false);
              setActiveIndex(-1);
              setOpen(false);
              inputRef.current?.focus();
            }}
            aria-label={ui.searchClear}
            className="mr-1.5 w-7 h-7 lg:w-5 lg:h-5 inline-flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-page)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
          </button>
        )}
      </form>

      {open && trimmedQuery.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border-hover)] shadow-2xl overflow-hidden z-[90] animate-fade-in">
          {!isStale && layoutCorrected && effectiveQuery && (
            <div className="px-3 py-1.5 text-[11px] bg-[var(--accent-soft)] text-[var(--accent-primary)] border-b border-[var(--row-border)]">
              {ui.layoutCorrectedPrefix} <span className="font-mono font-semibold">{effectiveQuery}</span>
            </div>
          )}

          {isStale || (loading && results.length === 0) ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">{ui.searching}</div>
          ) : searchError ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">{ui.searchError}</div>
          ) : results.length === 0 ? (
            <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">
              {ui.noSearchResults(trimmedQuery)}
            </div>
          ) : (
            <ul ref={listRef} className="max-h-[42dvh] lg:max-h-80 overflow-y-auto divide-y divide-[var(--row-border)]">
              {results.map((item, idx) => (
                <li key={item.slug || '__home'}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    onMouseEnter={() => router.prefetch(item.href)}
                    onPointerDown={() => router.prefetch(item.href)}
                    onClick={() => {
                      setOpen(false);
                      setActiveIndex(-1);
                      onNavigate?.();
                    }}
                    className={`block px-3 py-2.5 lg:py-2 text-left transition-colors no-underline hover:no-underline ${
                      idx === activeIndex
                        ? 'bg-[var(--accent-soft)] text-[var(--text-page)]'
                        : 'hover:bg-[var(--code-bg)] text-[var(--text-page)]'
                    }`}
                  >
                    <div className="flex items-start gap-1.5">
                      <FileText className="w-3 h-3 mt-0.5 text-[var(--accent-primary)] flex-shrink-0" />
                      <span className="text-xs font-semibold leading-snug line-clamp-2 wrap-anywhere">{item.title}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-medium text-[var(--accent-primary)] opacity-90 truncate">
                      {item.sectionTitle}
                    </div>
                    {item.snippet && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)] line-clamp-2 leading-snug">
                        {item.snippet}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {!isStale && !searchError && results.length > 0 && totalMatches > 0 && (
            <div className="px-3 py-1.5 text-[11px] text-[var(--text-muted)] bg-[var(--primary-row-bg)] border-t border-[var(--row-border)]">
              {totalMatches > results.length ? (
                ui.shownOfMatches(results.length, totalMatches)
              ) : (
                <>
                  <span className="font-mono font-semibold text-[var(--accent-primary)]">
                    {totalMatches}
                  </span>{' '}
                  {ui.foundMatches(totalMatches)}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
