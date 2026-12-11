import type { GuideIndex, GuideSearchResult, SearchDocument } from './guide-types';
import type { GuideLocale } from './i18n';
import { fixKeyboardLayout, fixLatinToCyrillic, hasCyrillic, hasLatin } from './keyboard-layout';

export interface SearchResponse {
  query: string;
  effectiveQuery: string;
  layoutCorrected: boolean;
  total: number;
  results: GuideSearchResult[];
}

function buildSnippet(doc: SearchDocument, terms: string[]): string {
  const text = doc.plainText || doc.description || '';
  if (!text) return doc.description || '';
  const lower = doc.plainLower || text.toLowerCase();

  let bestPos = -1;
  for (const term of terms) {
    const pos = lower.indexOf(term);
    if (pos !== -1 && (bestPos === -1 || pos < bestPos)) {
      bestPos = pos;
    }
  }

  if (bestPos === -1) {
    return text.length > 180 ? text.slice(0, 180).trimEnd() + '...' : text;
  }

  const start = Math.max(0, bestPos - 65);
  const end = Math.min(text.length, bestPos + 135);
  let slice = text.slice(start, end).trim();
  if (start > 0) {
    const firstSpace = slice.indexOf(' ');
    if (firstSpace > 0 && firstSpace < 20) slice = slice.slice(firstSpace + 1);
    slice = '...' + slice;
  }
  if (end < text.length) {
    const lastSpace = slice.lastIndexOf(' ');
    if (lastSpace > slice.length - 20) slice = slice.slice(0, lastSpace);
    slice = slice + '...';
  }
  return slice;
}

function runSearchPass(
  docs: SearchDocument[],
  query: string,
  limit: number
): { total: number; results: GuideSearchResult[] } {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return { total: 0, results: [] };

  const terms = normalized.split(/\s+/).filter((t) => t.length > 0).slice(0, 8);
  if (terms.length === 0) return { total: 0, results: [] };

  const scored: GuideSearchResult[] = [];

  for (const doc of docs) {
    let score = 0;
    let matchedAll = true;

    // Exact phrase boosts
    if (doc.titleLower === normalized) score += 160;
    else if (doc.titleLower.startsWith(normalized)) score += 110;
    else if (doc.titleLower.includes(normalized)) score += 75;

    if (doc.headingsLower.includes(normalized)) score += 45;
    if (doc.sectionLower.includes(normalized)) score += 25;
    if (doc.plainLower.includes(normalized)) score += 20;

    for (const term of terms) {
      let termScore = 0;
      if (doc.titleLower.includes(term)) termScore += 42;
      if (doc.headingsLower.includes(term)) termScore += 24;
      if (doc.sectionLower.includes(term)) termScore += 14;
      if (doc.plainLower.includes(term)) {
        // Count a few occurrences for relevance without runaway bias on long pages
        let idx = 0;
        let hits = 0;
        while (hits < 5) {
          const found = doc.plainLower.indexOf(term, idx);
          if (found === -1) break;
          hits++;
          idx = found + term.length;
        }
        termScore += 6 + hits * 2;
      }

      if (termScore === 0) {
        matchedAll = false;
        break;
      }
      score += termScore;
    }

    if (!matchedAll || score === 0) continue;

    scored.push({
      slug: doc.slug,
      href: doc.href,
      title: doc.title,
      sectionTitle: doc.sectionTitle,
      description: doc.description,
      snippet: buildSnippet(doc, terms),
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return { total: scored.length, results: scored.slice(0, limit) };
}

export function pickSelectedSearchResult<T>(
  results: readonly T[],
  activeIndex: number,
  isStale: boolean
): T | null {
  if (isStale || results.length === 0) return null;
  if (activeIndex >= 0 && activeIndex < results.length) {
    return results[activeIndex];
  }
  return results[0];
}

export function stepSearchHighlight(
  currentIndex: number,
  direction: 'next' | 'prev',
  count: number,
  isStale: boolean
): number {
  if (isStale || count <= 0) return -1;
  if (direction === 'next') {
    if (currentIndex < 0) return 0;
    return Math.min(currentIndex + 1, count - 1);
  }
  if (currentIndex <= 0) return -1;
  return Math.min(currentIndex, count) - 1;
}

/**
 * Full-text guide search across titles, headings, sections, and content.
 * Supports Russian and English natively; if a query yields 0 direct hits,
 * falls back to bidirectional Russian<->Latin keyboard layout conversion
 * (e.g., "адфпы" -> "flags", ",jccs" -> "боссы").
 */
export function searchGuides(
  index: GuideIndex,
  rawQuery: string,
  limit = 25,
  locale: GuideLocale = 'en'
): SearchResponse {
  const query = rawQuery.trim().slice(0, 160);
  const clampedLimit = Math.min(Math.max(1, limit), 100);
  const localeDocs = index.byLocale?.[locale]?.searchDocs;
  const docs = localeDocs && localeDocs.length > 0 ? localeDocs : index.searchDocs;

  if (!query) {
    return {
      query: '',
      effectiveQuery: '',
      layoutCorrected: false,
      total: 0,
      results: [],
    };
  }

  const direct = runSearchPass(docs, query, clampedLimit);
  if (direct.total > 0) {
    return {
      query,
      effectiveQuery: query,
      layoutCorrected: false,
      total: direct.total,
      results: direct.results,
    };
  }

  const flipped = hasCyrillic(query)
    ? fixKeyboardLayout(query)
    : hasLatin(query)
      ? fixLatinToCyrillic(query)
      : query;

  if (flipped !== query) {
    const fallback = runSearchPass(docs, flipped, clampedLimit);
    if (fallback.total > 0) {
      return {
        query,
        effectiveQuery: flipped,
        layoutCorrected: true,
        total: fallback.total,
        results: fallback.results,
      };
    }
  }

  return {
    query,
    effectiveQuery: query,
    layoutCorrected: false,
    total: 0,
    results: [],
  };
}
