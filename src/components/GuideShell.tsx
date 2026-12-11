'use client';

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Menu, PanelLeftClose, PanelLeftOpen, Search, Terminal, X } from 'lucide-react';
import type { GuideConfig, NavGroup } from '@/lib/guide-types';
import {
  getLocaleFromPathname,
  getUiStrings,
  localizeHref,
  stripLocalePrefix,
  type GuideLocale,
} from '@/lib/i18n';
import { normalizeGuideSlug } from '@/lib/util';
import { LanguageToggle } from './LanguageToggle';
import { MetaLink } from './MetaLink';
import { SidebarNav } from './SidebarNav';
import { SidebarSearch } from './SidebarSearch';
import { ThemeDropdown } from './ThemeDropdown';

const SIDEBAR_STORAGE_KEY = 'denizenm_sidebar_collapsed';

interface DesktopSidebarContextValue {
  collapsed: boolean;
  setCollapsed: (next: boolean) => void;
  toggleCollapsed: () => void;
}

const DesktopSidebarContext = createContext<DesktopSidebarContextValue>({
  collapsed: false,
  setCollapsed: () => {},
  toggleCollapsed: () => {},
});

export function useDesktopSidebar() {
  return useContext(DesktopSidebarContext);
}

export function DesktopSidebarExpandButton({
  locale,
  showDivider = true,
}: {
  locale: GuideLocale;
  showDivider?: boolean;
}) {
  const { setCollapsed } = useDesktopSidebar();
  const ui = getUiStrings(locale);

  return (
    <>
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        aria-label={ui.expandSidebar}
        title={ui.expandSidebar}
        className="guide-sidebar-expand-btn h-8 w-8 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] items-center justify-center cursor-pointer flex-shrink-0 transition-colors"
      >
        <PanelLeftOpen className="w-4 h-4" />
      </button>
      {showDivider && (
        <span
          aria-hidden="true"
          className="guide-sidebar-divider h-4 w-px bg-[var(--table-border)] flex-shrink-0"
        />
      )}
    </>
  );
}

function DiscordIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function GithubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

function SearchAwareCompactLanguageToggle({
  locale,
  enHref,
  ruHref,
  isSearchRoute,
}: {
  locale: GuideLocale;
  enHref: string;
  ruHref: string;
  isSearchRoute: boolean;
}) {
  const searchParams = useSearchParams();
  const q = isSearchRoute ? searchParams.get('q') : null;
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return (
    <LanguageToggle
      locale={locale}
      enHref={isSearchRoute ? `${enHref}${qs}` : enHref}
      ruHref={isSearchRoute ? `${ruHref}${qs}` : ruHref}
      compact
    />
  );
}

interface GuideShellProps {
  config: GuideConfig;
  navGroupsByLocale: Record<GuideLocale, NavGroup[]>;
  totalPagesByLocale: Record<GuideLocale, number>;
  slugsByLocale: Record<GuideLocale, string[]>;
  hasRussian: boolean;
  children: React.ReactNode;
}

export function GuideShell({
  config,
  navGroupsByLocale,
  totalPagesByLocale,
  slugsByLocale,
  hasRussian,
  children,
}: GuideShellProps) {
  const pathname = usePathname() || '/';
  const locale: GuideLocale = hasRussian ? getLocaleFromPathname(pathname) : 'en';
  const ui = getUiStrings(locale);
  const navGroups = navGroupsByLocale[locale]?.length ? navGroupsByLocale[locale] : navGroupsByLocale.en;
  const totalPages = totalPagesByLocale[locale] || totalPagesByLocale.en;
  const homeHref = localizeHref('/', locale);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsedState] = useState(false);
  const [scrolledPastTop, setScrolledPastTop] = useState(false);
  const desktopSidebarRef = useRef<HTMLElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const focusSearchOnOpenRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const animTimerRef = useRef<number | null>(null);

  const setDesktopCollapsed = useCallback((next: boolean) => {
    setDesktopCollapsedState(next);
    if (typeof document !== 'undefined') {
      if (
        next &&
        desktopSidebarRef.current &&
        document.activeElement instanceof HTMLElement &&
        desktopSidebarRef.current.contains(document.activeElement)
      ) {
        document.activeElement.blur();
      }
      const root = document.documentElement;
      root.classList.add('sidebar-animating');
      if (next) {
        root.setAttribute('data-sidebar-collapsed', 'true');
      } else {
        root.removeAttribute('data-sidebar-collapsed');
      }
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
      animTimerRef.current = window.setTimeout(() => {
        root.classList.remove('sidebar-animating');
        animTimerRef.current = null;
      }, 260);
    }
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors in private mode
    }
  }, []);

  const toggleDesktopCollapsed = useCallback(() => {
    setDesktopCollapsed(!desktopCollapsed);
  }, [desktopCollapsed, setDesktopCollapsed]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isCollapsed = document.documentElement.getAttribute('data-sidebar-collapsed') === 'true';
    setDesktopCollapsedState(isCollapsed);
    return () => {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!desktopCollapsed) {
      setScrolledPastTop(false);
      return;
    }
    let ticking = false;
    const checkScroll = () => {
      const next = window.scrollY > 140;
      setScrolledPastTop((prev) => (prev === next ? prev : next));
    };
    checkScroll();
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          checkScroll();
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [desktopCollapsed]);

  const enSlugSet = useMemo(() => new Set(slugsByLocale.en), [slugsByLocale.en]);
  const ruSlugSet = useMemo(() => new Set(slugsByLocale.ru), [slugsByLocale.ru]);

  const { enHref, ruHref, isSearchRoute } = useMemo(() => {
    const { restPath } = stripLocalePrefix(pathname);
    if (restPath === '/search' || restPath === '/search.html') {
      return { enHref: '/search', ruHref: '/ru/search', isSearchRoute: true };
    }
    const logicalSlug = normalizeGuideSlug(restPath);
    const targetEn = enSlugSet.has(logicalSlug) ? restPath : '/';
    const targetRu = ruSlugSet.has(logicalSlug) ? localizeHref(restPath, 'ru') : '/ru';
    return { enHref: targetEn, ruHref: targetRu, isSearchRoute: false };
  }, [pathname, enSlugSet, ruSlugSet]);

  const closeMobile = useCallback((restoreFocus = false) => {
    setMobileOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        mobileMenuBtnRef.current?.focus();
      });
    }
  }, []);

  const handleMobileNavigate = useCallback(() => {
    setMobileOpen(false);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement.lang !== locale) {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (focusSearchOnOpenRef.current) {
      focusSearchOnOpenRef.current = false;
      window.requestAnimationFrame(() => {
        mobileSearchRef.current?.focus({ preventScroll: true });
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        closeMobile(true);
      }
    };

    // Auto-close mobile drawer when viewport expands to desktop (>= 1024px) so body scroll never gets stuck
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const onBreakpointChange = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        setMobileOpen(false);
      }
    };
    if (mq?.matches) {
      setMobileOpen(false);
    }

    const useEventListener = Boolean(
      mq && typeof mq.addEventListener === 'function' && typeof mq.removeEventListener === 'function'
    );
    window.addEventListener('keydown', onKeyDown);
    if (mq) {
      if (useEventListener) {
        mq.addEventListener('change', onBreakpointChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onBreakpointChange);
      }
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (mq) {
        if (useEventListener) {
          mq.removeEventListener('change', onBreakpointChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onBreakpointChange);
        }
      }
    };
  }, [mobileOpen, closeMobile]);

  const handleDrawerTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, []);

  const handleDrawerTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (dx < -65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        closeMobile(false);
      }
    },
    [closeMobile]
  );

  const sidebarCtxValue = useMemo<DesktopSidebarContextValue>(
    () => ({
      collapsed: desktopCollapsed,
      setCollapsed: setDesktopCollapsed,
      toggleCollapsed: toggleDesktopCollapsed,
    }),
    [desktopCollapsed, setDesktopCollapsed, toggleDesktopCollapsed]
  );

  const githubUrl = `https://github.com/${config.githubRepo}`;

  const renderSidebarInner = (searchRef: React.RefObject<HTMLInputElement | null>, isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[var(--sidebar-bg)] border-r border-[var(--table-border)]">
      {/* Top sidebar block: clean brand typography (no house icon) + Search input */}
      <div
        className={`p-3.5 border-b border-[var(--table-border)] bg-[var(--card-bg)]/60 space-y-3 flex-shrink-0 ${
          isMobile ? 'pt-[max(0.875rem,env(safe-area-inset-top))]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <Link
            href={homeHref}
            onClick={isMobile ? handleMobileNavigate : undefined}
            className="block min-w-0 font-display font-bold text-base tracking-tight text-[var(--text-page)] truncate select-none no-underline hover:no-underline"
          >
            <span>{config.brandPrefix}</span>{' '}
            <span className="text-[var(--accent-primary)]">{config.brandAccent}</span>
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={() => closeMobile(true)}
              aria-label={ui.closeNavMenu}
              className="w-9 h-9 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] inline-flex items-center justify-center cursor-pointer flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDesktopCollapsed(true)}
              aria-label={ui.collapseSidebar}
              title={ui.collapseSidebar}
              className="w-8 h-8 rounded-lg border border-transparent hover:border-[var(--table-border)] hover:bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--accent-primary)] inline-flex items-center justify-center cursor-pointer flex-shrink-0 transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <SidebarSearch
          locale={locale}
          inputRef={searchRef}
          onNavigate={isMobile ? handleMobileNavigate : undefined}
        />
      </div>

      {/* Scrollable Navigation Tree */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain guide-sidebar-scroll">
        <SidebarNav
          navGroups={navGroups}
          homeHref={homeHref}
          locale={locale}
          isMobile={isMobile}
          onNavigate={isMobile ? handleMobileNavigate : undefined}
        />
      </div>

      {/* Bottom quick utility links */}
      <div
        className={`px-3.5 py-2.5 border-t border-[var(--table-border)] bg-[var(--card-bg)]/50 flex items-center justify-between gap-2 flex-shrink-0 ${
          isMobile ? 'pb-[max(0.625rem,env(safe-area-inset-bottom))]' : ''
        }`}
      >
        <MetaLink
          defaultBaseUrl={config.metaUrl}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--code-bg)] border border-[var(--table-border)] text-[var(--text-page)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
        >
          <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>{ui.metaDocsShort}</span>
        </MetaLink>

        <div className="flex items-center gap-1">
          <a
            href={config.discordUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="DenizenM Discord"
            aria-label="DenizenM Discord"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#5865F2] hover:bg-[var(--accent-soft)] transition-colors"
          >
            <DiscordIcon className="w-4 h-4" />
          </a>
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub"
            aria-label="GitHub"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--accent-soft)] transition-colors"
          >
            <GithubIcon className="w-4 h-4" />
          </a>
          <span
            className="ml-0.5 text-[10px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--code-bg)] border border-[var(--row-border)]"
            title={ui.pagesIndexedTitle(totalPages)}
          >
            {ui.pagesBadge(totalPages)}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <DesktopSidebarContext.Provider value={sidebarCtxValue}>
      <div className="min-h-screen flex flex-col lg:block">
        {/* Desktop Fixed Collapsible Left Sidebar */}
        <aside
          ref={desktopSidebarRef}
          aria-hidden={desktopCollapsed || undefined}
          inert={desktopCollapsed || undefined}
          className="hidden lg:block fixed inset-y-0 left-0 w-[292px] z-40 guide-desktop-sidebar"
        >
          {renderSidebarInner(desktopSearchRef, false)}
        </aside>

        {/* Left-edge docked desktop restore tab when scrolled down with collapsed sidebar (zero overlap at 1024px+) */}
        {desktopCollapsed && scrolledPastTop && (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            aria-label={ui.expandSidebar}
            title={ui.expandSidebar}
            className="hidden lg:inline-flex fixed fab-bottom left-0 z-40 w-9 h-10 items-center justify-center rounded-r-xl border border-l-0 border-[var(--table-border)] bg-[var(--card-bg)]/95 text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] shadow-sm transition-colors cursor-pointer animate-fade-in"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        {/* Mobile Top Bar: brand cleanly left-aligned next to menu trigger */}
        <header className="lg:hidden sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--table-border)]">
          <div className="h-14 px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                ref={mobileMenuBtnRef}
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label={ui.openNavMenu}
                aria-expanded={mobileOpen}
                aria-controls="mobile-guide-drawer"
                className="w-9 h-9 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] active:bg-[var(--accent-soft)] inline-flex items-center justify-center cursor-pointer flex-shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <Link
                href={homeHref}
                className="block min-w-0 font-display font-bold text-[15px] tracking-tight text-[var(--text-page)] no-underline hover:no-underline truncate select-none"
              >
                <span>{config.brandPrefix}</span>{' '}
                <span className="text-[var(--accent-primary)]">{config.brandAccent}</span>
              </Link>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {hasRussian && (
                <Suspense fallback={<LanguageToggle locale={locale} enHref={enHref} ruHref={ruHref} compact />}>
                  <SearchAwareCompactLanguageToggle
                    locale={locale}
                    enHref={enHref}
                    ruHref={ruHref}
                    isSearchRoute={isSearchRoute}
                  />
                </Suspense>
              )}
              <button
                type="button"
                onClick={() => {
                  focusSearchOnOpenRef.current = true;
                  setMobileOpen(true);
                }}
                aria-label={ui.searchAriaLabel}
                className="w-9 h-9 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] active:bg-[var(--accent-soft)] inline-flex items-center justify-center cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
              <ThemeDropdown compact locale={locale} />
            </div>
          </div>
        </header>

        {/* Mobile Slide-Over Sidebar Drawer (supports backdrop click, Escape, and swipe-left to close) */}
        {mobileOpen && (
          <div
            id="mobile-guide-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={ui.navMenuLabel}
            className="lg:hidden fixed inset-0 z-50 flex"
          >
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-[1px] touch-none animate-backdrop-in"
              onClick={() => closeMobile(true)}
              aria-hidden="true"
            />
            <aside
              onTouchStart={handleDrawerTouchStart}
              onTouchEnd={handleDrawerTouchEnd}
              className="relative z-10 w-[86vw] max-w-[320px] h-full shadow-2xl animate-drawer-in"
            >
              {renderSidebarInner(mobileSearchRef, true)}
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 guide-main-wrap min-w-0 flex flex-col min-h-screen">{children}</div>
      </div>
    </DesktopSidebarContext.Provider>
  );
}
