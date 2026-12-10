'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall back below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CodeCopyInit() {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    const copyTimers = new WeakMap<HTMLElement, number>();

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // 1. Code block Copy button
      const copyBtn = target.closest('.pre-copy-btn') as HTMLButtonElement | null;
      if (copyBtn) {
        const wrap = copyBtn.closest('.pre-wrap');
        const codeEl = wrap?.querySelector('pre code');
        const text = codeEl?.textContent || '';
        if (!text) return;
        void copyText(text).then((ok) => {
          if (!ok) return;
          const prevTimer = copyTimers.get(copyBtn);
          if (prevTimer !== undefined) window.clearTimeout(prevTimer);
          copyBtn.classList.add('is-copied');
          copyBtn.textContent = 'Copied';
          const nextTimer = window.setTimeout(() => {
            copyBtn.classList.remove('is-copied');
            copyBtn.textContent = 'Copy';
            copyTimers.delete(copyBtn);
          }, 1600);
          copyTimers.set(copyBtn, nextTimer);
        });
        return;
      }

      // 2. Heading permalink anchor (#): allow default anchor jump and also copy full section URL
      const headerLink = target.closest('a.guide-headerlink') as HTMLAnchorElement | null;
      if (headerLink) {
        const hash = headerLink.getAttribute('href');
        if (hash && hash.startsWith('#')) {
          const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
          void copyText(fullUrl);
        }
        return;
      }

      // 3. Guide image click -> zoom lightbox (only if not wrapped inside an anchor)
      const img = target.closest('img.guide-img') as HTMLImageElement | null;
      if (img && !img.closest('a')) {
        setLightbox({ src: img.src, alt: img.alt || 'Guide screenshot' });
      }
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  if (!lightbox) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
      onClick={() => setLightbox(null)}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <button
        type="button"
        onClick={() => setLightbox(null)}
        aria-label="Close image preview"
        className="fixed top-4 right-4 w-10 h-10 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-page)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] inline-flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={lightbox.src}
        alt={lightbox.alt}
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[88vh] rounded-xl border border-[var(--table-border)] shadow-2xl cursor-default object-contain"
      />
    </div>
  );
}
