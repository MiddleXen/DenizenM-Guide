'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { rewriteMetaHrefForHost } from '@/lib/companion-url';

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

function resolveInternalProseHref(anchor: HTMLAnchorElement): string | null {
  if (!anchor.closest('.guide-prose')) return null;
  if (anchor.target && anchor.target !== '_self') return null;
  if (anchor.hasAttribute('download')) return null;
  const rawHref = anchor.getAttribute('href');
  if (!rawHref || rawHref.startsWith('#')) return null;

  try {
    const url = new URL(anchor.href, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname.startsWith('/guide-assets/') || url.pathname.startsWith('/api/')) return null;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

function reconcileMetaAnchor(anchor: HTMLAnchorElement): void {
  const rawHref = anchor.getAttribute('href');
  if (!rawHref) return;
  const rewritten = rewriteMetaHrefForHost(rawHref, window.location.hostname);
  if (rewritten && rewritten !== rawHref) {
    anchor.setAttribute('href', rewritten);
    if (anchor.childElementCount === 0 && anchor.textContent?.trim() === rawHref) {
      anchor.textContent = rewritten;
    }
  }
}

export function CodeCopyInit() {
  const router = useRouter();
  const pathname = usePathname();
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const prefetchedRef = useRef<Set<string>>(new Set());

  // Reconcile Meta links inside static Markdown HTML so Vercel <-> Vercel and MiddleXen <-> MiddleXen always match.
  useEffect(() => {
    const anchors = document.querySelectorAll<HTMLAnchorElement>('.guide-prose a[href]');
    for (const anchor of anchors) {
      reconcileMetaAnchor(anchor);
    }
  }, [pathname]);

  useEffect(() => {
    const copyTimers = new WeakMap<HTMLElement, number>();

    const reconcileFromEvent = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (anchor) {
        reconcileMetaAnchor(anchor);
      }
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const clickedAnchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (clickedAnchor) {
        reconcileMetaAnchor(clickedAnchor);
      }

      // 1. Code block Copy button (localized via data-copy-label / data-copied-label)
      const copyBtn = target.closest('.pre-copy-btn') as HTMLButtonElement | null;
      if (copyBtn) {
        const wrap = copyBtn.closest('.pre-wrap');
        const codeEl = wrap?.querySelector('pre code');
        const text = codeEl?.textContent || '';
        if (!text) return;
        const defaultLabel = copyBtn.dataset.copyLabel || 'Copy';
        const copiedLabel = copyBtn.dataset.copiedLabel || 'Copied';
        void copyText(text).then((ok) => {
          if (!ok) return;
          const prevTimer = copyTimers.get(copyBtn);
          if (prevTimer !== undefined) window.clearTimeout(prevTimer);
          copyBtn.classList.add('is-copied');
          copyBtn.textContent = copiedLabel;
          const nextTimer = window.setTimeout(() => {
            copyBtn.classList.remove('is-copied');
            copyBtn.textContent = defaultLabel;
            copyTimers.delete(copyBtn);
          }, 1600);
          copyTimers.set(copyBtn, nextTimer);
        });
        return;
      }

      // 2. Heading permalink anchor (#)
      const headerLink = target.closest('a.guide-headerlink') as HTMLAnchorElement | null;
      if (headerLink) {
        const hash = headerLink.getAttribute('href');
        if (hash && hash.startsWith('#')) {
          const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
          void copyText(fullUrl);
        }
        return;
      }

      // 3. Internal Markdown links & index cards -> instant client-side SPA transition instead of hard page reload
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
        const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
        if (anchor) {
          const internalHref = resolveInternalProseHref(anchor);
          if (internalHref) {
            e.preventDefault();
            router.push(internalHref);
            return;
          }
        }
      }

      // 4. Guide image click -> zoom lightbox
      const img = target.closest('img.guide-img') as HTMLImageElement | null;
      if (img && !img.closest('a')) {
        setLightbox({ src: img.src, alt: img.alt || 'Guide screenshot' });
      }
    };

    const prefetchFromEvent = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const internalHref = resolveInternalProseHref(anchor);
      if (!internalHref) return;
      const pathOnly = internalHref.split('#')[0];
      if (!pathOnly || prefetchedRef.current.has(pathOnly)) return;
      prefetchedRef.current.add(pathOnly);
      router.prefetch(pathOnly);
    };

    const onPointerOver = (e: PointerEvent) => {
      reconcileFromEvent(e);
      if (e.pointerType !== 'mouse') return;
      prefetchFromEvent(e);
    };

    const onPointerDown = (e: PointerEvent) => {
      reconcileFromEvent(e);
      prefetchFromEvent(e);
    };

    document.addEventListener('click', onClick);
    document.addEventListener('pointerover', onPointerOver, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('focusin', reconcileFromEvent, { passive: true });
    document.addEventListener('contextmenu', reconcileFromEvent, { passive: true });
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', reconcileFromEvent);
      document.removeEventListener('contextmenu', reconcileFromEvent);
    };
  }, [router]);

  useEffect(() => {
    if (!lightbox) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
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
        className="fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] w-10 h-10 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] text-[var(--text-page)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] inline-flex items-center justify-center cursor-pointer"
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
