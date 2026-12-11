'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GuideHeading } from '@/lib/guide-types';
import {
  decodeHashId,
  pickActiveHeadingId,
  TOC_ACTIVATION_OFFSET_PX,
} from '@/lib/toc-scrollspy';

interface RightTocProps {
  headings: GuideHeading[];
  title: string;
  minHeadingLevel: number;
}

const CLICK_LOCK_MS = 550;
const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);

export function RightToc({ headings, title, minHeadingLevel }: RightTocProps) {
  const headingIds = useMemo(() => headings.map((h) => h.id), [headings]);
  const headingIdSet = useMemo(() => new Set(headingIds), [headingIds]);

  const [activeId, setActiveId] = useState<string>(headingIds[0] || '');
  const asideRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const clickLockRef = useRef<{ id: string; timer: number | null }>({ id: '', timer: null });

  const clearClickLock = useCallback(() => {
    if (clickLockRef.current.timer !== null) {
      window.clearTimeout(clickLockRef.current.timer);
      clickLockRef.current.timer = null;
    }
    clickLockRef.current.id = '';
  }, []);

  const engageClickLock = useCallback(
    (id: string) => {
      clearClickLock();
      if (!id) return;
      clickLockRef.current.id = id;
      clickLockRef.current.timer = window.setTimeout(() => {
        clickLockRef.current.id = '';
        clickLockRef.current.timer = null;
      }, CLICK_LOCK_MS);
    },
    [clearClickLock]
  );

  const computeActiveId = useCallback((): string => {
    if (headingIds.length === 0) return '';

    const elements: Array<{ id: string; top: number }> = [];
    for (const id of headingIds) {
      const el = document.getElementById(id);
      if (el) {
        elements.push({ id, top: el.getBoundingClientRect().top });
      }
    }
    if (elements.length === 0) return headingIds[0];

    return pickActiveHeadingId(elements, {
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
      activationOffsetPx: TOC_ACTIVATION_OFFSET_PX,
    });
  }, [headingIds]);

  useEffect(() => {
    clearClickLock();
    if (headingIds.length === 0) {
      setActiveId('');
      return;
    }

    const initialHash = decodeHashId(window.location.hash);
    if (initialHash && headingIdSet.has(initialHash)) {
      engageClickLock(initialHash);
      setActiveId(initialHash);
    } else {
      setActiveId(computeActiveId());
    }

    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (clickLockRef.current.id) return;
        const next = computeActiveId();
        if (next) {
          setActiveId((prev) => (prev === next ? prev : next));
        }
      });
    };

    const onHashChange = () => {
      const hashId = decodeHashId(window.location.hash);
      if (hashId && headingIdSet.has(hashId)) {
        engageClickLock(hashId);
        setActiveId(hashId);
      } else {
        clearClickLock();
        scheduleUpdate();
      }
    };

    const onManualScrollIntent = () => {
      if (clickLockRef.current.id) {
        clearClickLock();
        scheduleUpdate();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!clickLockRef.current.id || !SCROLL_KEYS.has(e.key)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      clearClickLock();
      scheduleUpdate();
    };

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('wheel', onManualScrollIntent, { passive: true });
    window.addEventListener('touchmove', onManualScrollIntent, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      clearClickLock();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('wheel', onManualScrollIntent);
      window.removeEventListener('touchmove', onManualScrollIntent);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [headingIds, headingIdSet, computeActiveId, clearClickLock, engageClickLock]);

  // Keep the active TOC link visible inside the sticky right aside without scrolling the main page.
  useEffect(() => {
    if (!activeId) return;
    const aside = asideRef.current;
    const link = linkRefs.current.get(activeId);
    if (!aside || !link) return;

    const asideRect = aside.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const pad = 24;
    if (linkRect.top < asideRect.top + pad) {
      aside.scrollTop += linkRect.top - asideRect.top - pad;
    } else if (linkRect.bottom > asideRect.bottom - pad) {
      aside.scrollTop += linkRect.bottom - asideRect.bottom + pad;
    }
  }, [activeId]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    engageClickLock(id);
    setActiveId(id);
  };

  return (
    <aside
      ref={asideRef}
      aria-label={title}
      className="hidden xl:block w-[232px] flex-shrink-0 sticky top-[5.25rem] max-h-[calc(100vh-6.75rem)] overflow-y-auto overflow-x-hidden guide-sidebar-scroll"
    >
      <div className="border-l border-[var(--row-border)]">
        <div className="pl-3.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2">
          {title}
        </div>
        <ul className="space-y-0.5 text-xs">
          {headings.map((h) => {
            const depth = Math.max(0, h.level - minHeadingLevel);
            const isActive = activeId === h.id;
            const padLeft = 14 + Math.min(depth, 2) * 10;
            return (
              <li key={h.id}>
                <a
                  ref={(el) => {
                    if (el) linkRefs.current.set(h.id, el);
                    else linkRefs.current.delete(h.id);
                  }}
                  href={`#${h.id}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(e) => handleLinkClick(e, h.id)}
                  style={{ paddingLeft: `${padLeft}px` }}
                  className={`block -ml-px py-1 pr-2.5 border-l-2 rounded-r-md transition-colors leading-snug whitespace-normal wrap-anywhere no-underline hover:no-underline ${
                    isActive
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-page)] hover:border-[var(--table-border-hover)]'
                  }`}
                >
                  {h.text}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
