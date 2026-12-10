'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import { getLocaleFromPathname, getUiStrings } from '@/lib/i18n';

export function BackToTop() {
  const pathname = usePathname();
  const locale = getLocaleFromPathname(pathname);
  const ui = getUiStrings(locale);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    let lastVisible = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const nowVisible = window.scrollY > 400;
          if (nowVisible !== lastVisible) {
            lastVisible = nowVisible;
            setVisible(nowVisible);
          }
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={ui.backToTop}
      className="fixed fab-bottom right-4 sm:right-6 z-40 w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg bg-[var(--card-bg)]/95 text-[var(--text-page)] border border-[var(--table-border)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] shadow-sm transition-colors cursor-pointer"
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
}
