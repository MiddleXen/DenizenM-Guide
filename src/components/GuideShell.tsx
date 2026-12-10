'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Home, Menu, Search, Terminal, X } from 'lucide-react';
import type { GuideConfig, NavGroup } from '@/lib/guide-types';
import { SidebarNav } from './SidebarNav';
import { SidebarSearch } from './SidebarSearch';
import { ThemeDropdown } from './ThemeDropdown';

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

interface GuideShellProps {
  config: GuideConfig;
  navGroups: NavGroup[];
  totalPages: number;
  children: React.ReactNode;
}

export function GuideShell({ config, navGroups, totalPages, children }: GuideShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Global Ctrl+K / Cmd+K focuses the left sidebar search box (matching guide.denizenscript.com + Meta UX)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        if (window.innerWidth >= 1024 && desktopSearchRef.current) {
          desktopSearchRef.current.focus();
          desktopSearchRef.current.select();
        } else {
          setMobileOpen(true);
          window.setTimeout(() => mobileSearchRef.current?.focus(), 60);
        }
      } else if (e.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const githubUrl = `https://github.com/${config.githubRepo}`;

  const renderSidebarInner = (searchRef: React.RefObject<HTMLInputElement | null>, isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[var(--sidebar-bg)] border-r border-[var(--table-border)]">
      {/* Top sidebar block: exact placement of wy-side-nav-search (Brand Home link + Search input) */}
      <div className="p-3.5 border-b border-[var(--table-border)] bg-[var(--card-bg)]/60 space-y-3 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={() => isMobile && setMobileOpen(false)}
            className="flex items-center gap-2 no-underline hover:no-underline group min-w-0"
          >
            <span className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] inline-flex items-center justify-center flex-shrink-0">
              <Home className="w-3.5 h-3.5" />
            </span>
            <span className="font-display font-bold text-[15px] tracking-tight text-[var(--text-page)] truncate flex items-center gap-1.5">
              <span>{config.brandPrefix}</span>
              <span className="text-[var(--accent-primary)]">{config.brandAccent}</span>
            </span>
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation sidebar"
              className="w-8 h-8 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] inline-flex items-center justify-center cursor-pointer flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <SidebarSearch inputRef={searchRef} onNavigate={() => isMobile && setMobileOpen(false)} />
      </div>

      {/* Scrollable Navigation Tree (exact placement of wy-menu-vertical) */}
      <div className="flex-1 overflow-y-auto overscroll-contain guide-sidebar-scroll">
        <SidebarNav navGroups={navGroups} onNavigate={() => isMobile && setMobileOpen(false)} />
      </div>

      {/* Bottom quick utility links matching DenizenM-Meta ecosystem */}
      <div className="px-3.5 py-2.5 border-t border-[var(--table-border)] bg-[var(--card-bg)]/50 flex items-center justify-between gap-2 flex-shrink-0">
        <a
          href={config.metaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--code-bg)] border border-[var(--table-border)] text-[var(--text-page)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors no-underline hover:no-underline"
        >
          <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>Meta Docs</span>
        </a>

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
            title="Guide Markdown Repository on GitHub"
            aria-label="Guide Markdown Repository on GitHub"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--accent-soft)] transition-colors"
          >
            <GithubIcon className="w-4 h-4" />
          </a>
          <span
            className="ml-0.5 text-[10px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--code-bg)] border border-[var(--row-border)]"
            title={`${totalPages} guide pages indexed`}
          >
            {totalPages}p
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:block">
      {/* Desktop Fixed Left Sidebar (exact wy-nav-side layout) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[292px] z-40">
        {renderSidebarInner(desktopSearchRef, false)}
      </aside>

      {/* Mobile Top Bar (exact wy-nav-top layout: Hamburger left, Title center, Search & Theme right) */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-3 bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--table-border)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="w-9 h-9 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] inline-flex items-center justify-center cursor-pointer flex-shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <Link
          href="/"
          className="font-display font-bold text-[15px] tracking-tight text-[var(--text-page)] flex items-center gap-1.5 no-underline hover:no-underline truncate"
        >
          <BookOpen className="w-4 h-4 text-[var(--accent-primary)] flex-shrink-0" />
          <span>{config.brandPrefix}</span>
          <span className="text-[var(--accent-primary)]">{config.brandAccent}</span>
        </Link>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(true);
              window.setTimeout(() => mobileSearchRef.current?.focus(), 60);
            }}
            aria-label="Search docs"
            className="w-9 h-9 rounded-lg border border-[var(--table-border)] bg-[var(--card-bg)] text-[var(--text-muted)] hover:text-[var(--text-page)] inline-flex items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <ThemeDropdown compact />
        </div>
      </header>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[85vw] max-w-[310px] h-full shadow-2xl">
            {renderSidebarInner(mobileSearchRef, true)}
          </aside>
        </div>
      )}

      {/* Main Content Area (exact wy-nav-content-wrap offset) */}
      <div className="flex-1 lg:pl-[292px] min-w-0 flex flex-col min-h-screen">{children}</div>
    </div>
  );
}
