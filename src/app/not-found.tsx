import Link from 'next/link';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full p-7 rounded-2xl bg-[var(--card-bg)] border border-[var(--table-border)] shadow-[var(--card-shadow)] text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-primary)] inline-flex items-center justify-center">
          <BookOpen className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--accent-primary)]">
            404 — Not Found
          </div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-page)]">
            Guide Page Not Found
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            The guide page you requested does not exist or may have been moved.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--btn-accent-bg)] hover:bg-[var(--btn-accent-hover)] text-white no-underline hover:no-underline transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Guide Home</span>
          </Link>
          <Link
            href="/search"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--code-bg)] border border-[var(--table-border)] hover:border-[var(--accent-border)] text-[var(--text-page)] hover:text-[var(--accent-primary)] no-underline hover:no-underline transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search Guides</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
