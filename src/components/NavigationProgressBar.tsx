'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [active, setActive] = useState(false);
  const [complete, setComplete] = useState(false);
  const isFirstRender = useRef(true);
  const lastPathnameRef = useRef(pathname);
  const showDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    lastPathnameRef.current = pathname;
    if (showDelayRef.current) {
      clearTimeout(showDelayRef.current);
      showDelayRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }

    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setActive((wasActive) => {
      if (!wasActive) return false;
      setComplete(true);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setActive(false);
        setComplete(false);
        resetTimerRef.current = null;
      }, 220);
      return true;
    });

    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };
  }, [pathname, routeKey]);

  useEffect(() => {
    const startBar = () => {
      if (showDelayRef.current) clearTimeout(showDelayRef.current);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);

      // Only show the progress bar if navigation takes longer than 120ms so prefetched clicks never flicker
      showDelayRef.current = setTimeout(() => {
        showDelayRef.current = null;
        setComplete(false);
        setActive(true);

        safetyTimerRef.current = setTimeout(() => {
          setComplete(true);
          resetTimerRef.current = setTimeout(() => {
            setActive(false);
            setComplete(false);
            resetTimerRef.current = null;
          }, 220);
          safetyTimerRef.current = null;
        }, 6000);
      }, 120);
    };

    const handlePopState = () => {
      if (window.location.pathname !== lastPathnameRef.current) {
        startBar();
      }
    };

    const handleAnchorClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a');
      if (!anchor || !anchor.href) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      try {
        const url = new URL(anchor.href, window.location.origin);
        if (
          url.origin === window.location.origin &&
          !url.pathname.startsWith('/guide-assets/') &&
          (url.pathname !== window.location.pathname || (url.search && url.search !== window.location.search))
        ) {
          startBar();
        }
      } catch {
        // ignore invalid urls
      }
    };

    window.addEventListener('click', handleAnchorClick, true);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('click', handleAnchorClick, true);
      window.removeEventListener('popstate', handlePopState);
      if (showDelayRef.current) clearTimeout(showDelayRef.current);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  if (!active) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 h-[2.5px] z-[99999] pointer-events-none transition-opacity duration-150"
      style={{ opacity: complete ? 0 : 1 }}
      aria-hidden="true"
    >
      <div
        className="h-full"
        style={{
          backgroundColor: 'var(--accent-primary)',
          width: complete ? '100%' : '75%',
          transition: complete
            ? 'width 0.12s ease-out'
            : 'width 2.5s cubic-bezier(0.08, 0.6, 0.08, 1)',
        }}
      />
    </div>
  );
}
