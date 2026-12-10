'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { useTheme, type Theme } from './ThemeProvider';

const THEMES: Array<{ id: Theme; label: string; dotClass: string; dividerBefore?: boolean }> = [
  { id: 'black', label: 'Pitch Black', dotClass: 'theme-dot-black' },
  { id: 'dark', label: 'Emerald', dotClass: 'theme-dot-emerald' },
  { id: 'graphite', label: 'Graphite', dotClass: 'theme-dot-graphite' },
  { id: 'light', label: 'Light', dotClass: 'theme-dot-light', dividerBefore: true },
];

export function ThemeDropdown({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Select theme"
        aria-expanded={open}
        aria-haspopup="menu"
        title="Theme"
        className={`inline-flex items-center gap-1.5 rounded-lg text-xs font-medium leading-none cursor-pointer border transition-colors ${
          compact ? 'p-1.5 sm:px-2.5 sm:py-1.5' : 'px-2.5 py-1.5'
        } ${
          open
            ? 'bg-[var(--accent-soft)] text-[var(--text-page)] border-[var(--accent-border)]'
            : 'bg-[var(--card-bg)] text-[var(--text-muted)] border-[var(--table-border)] hover:text-[var(--text-page)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]'
        }`}
      >
        <Palette className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Theme</span>
        <ChevronDown
          className={`w-3 h-3 opacity-60 transition-transform duration-150 ${
            compact ? 'hidden sm:inline' : ''
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1.5 w-48 rounded-xl bg-[var(--card-bg)] border border-[var(--table-border)] shadow-xl py-1.5 z-50 animate-fade-in"
        >
          <div className="px-3 py-1 text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
            Select Theme
          </div>
          {THEMES.map((item) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && <div className="my-1 border-t border-[var(--row-border)]" />}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={theme === item.id}
                onClick={() => {
                  setTheme(item.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                  theme === item.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-page)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-page)] hover:bg-[var(--code-bg)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={`theme-dot ${item.dotClass}`} />
                  <span>{item.label}</span>
                </span>
                {theme === item.id && <Check className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
