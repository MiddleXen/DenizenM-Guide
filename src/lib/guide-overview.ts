import type {
  LocaleGuideIndex,
  OverviewGroup,
  OverviewLessonItem,
  OverviewSection,
} from './guide-types';
import { ownGet } from './util';

export function cleanOverviewDescription(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Skip internal author TODO placeholder notes in visual overview cards
  if (/^TODO\b/i.test(trimmed)) return '';
  return trimmed;
}

/**
 * Computes which sections in a 2-column Special Sections grid should span full width (`md:col-span-2`).
 * - Single-item (or empty) sections always span full width so they render as balanced compact rows
 *   instead of tall empty squares beside multi-item siblings.
 * - Any multi-item section left unpaired in a 2-column row (before a full-width section or at the end)
 *   is also promoted to full width so no ragged orphan column gaps remain.
 */
export function computeSpecialSectionSpans(
  sections: ReadonlyArray<{ items: ReadonlyArray<unknown> }>
): boolean[] {
  const spans = new Array<boolean>(sections.length).fill(false);
  let pendingHalfIndex: number | null = null;

  for (let i = 0; i < sections.length; i++) {
    if (sections[i].items.length <= 1) {
      if (pendingHalfIndex !== null) {
        spans[pendingHalfIndex] = true;
        pendingHalfIndex = null;
      }
      spans[i] = true;
    } else if (pendingHalfIndex === null) {
      pendingHalfIndex = i;
    } else {
      pendingHalfIndex = null;
    }
  }

  if (pendingHalfIndex !== null) {
    spans[pendingHalfIndex] = true;
  }

  return spans;
}

function buildLessonItems(
  itemSlugs: string[],
  locIndex: LocaleGuideIndex
): { items: OverviewLessonItem[]; totalMinutes: number } {
  const items: OverviewLessonItem[] = [];
  let totalMinutes = 0;

  for (const slug of itemSlugs) {
    const p = ownGet(locIndex.pagesBySlug, slug);
    if (!p || p.hidden) continue;
    if (p.wordCount > 40) {
      totalMinutes += p.readingTimeMinutes;
    }
    items.push({
      slug: p.slug,
      href: p.href,
      title: p.title,
      description: cleanOverviewDescription(p.description),
      badge: p.badge,
      wordCount: p.wordCount,
      readingTimeMinutes: p.readingTimeMinutes,
    });
  }

  return { items, totalMinutes };
}

export function buildHomeOverviewGroups(locIndex: LocaleGuideIndex): OverviewGroup[] {
  const groups: OverviewGroup[] = [];

  locIndex.navGroups.forEach((group, groupIndex) => {
    const sections: OverviewSection[] = [];
    let chapterCounter = 0;

    for (const sec of group.sections) {
      if (!sec.href) continue;
      const secPage = ownGet(locIndex.pagesBySlug, sec.slug);
      const { items, totalMinutes } = buildLessonItems(
        sec.items.map((it) => it.slug),
        locIndex
      );
      if (groupIndex === 0) {
        chapterCounter++;
      }

      sections.push({
        slug: sec.slug,
        href: sec.href,
        title: sec.title,
        description: cleanOverviewDescription(secPage?.description),
        groupIndex,
        groupLabel: group.label,
        chapterNumber: groupIndex === 0 ? chapterCounter : undefined,
        totalReadingMinutes: totalMinutes,
        items,
      });
    }

    if (sections.length > 0) {
      groups.push({
        label: group.label,
        groupIndex,
        sections,
      });
    }
  });

  return groups;
}

export function buildSectionOverview(
  locIndex: LocaleGuideIndex,
  sectionSlug: string
): OverviewSection | null {
  for (let groupIndex = 0; groupIndex < locIndex.navGroups.length; groupIndex++) {
    const group = locIndex.navGroups[groupIndex];
    let chapterCounter = 0;
    for (const sec of group.sections) {
      if (!sec.href) continue;
      if (groupIndex === 0) {
        chapterCounter++;
      }
      if (sec.slug === sectionSlug) {
        const secPage = ownGet(locIndex.pagesBySlug, sec.slug);
        const { items, totalMinutes } = buildLessonItems(
          sec.items.map((it) => it.slug),
          locIndex
        );
        return {
          slug: sec.slug,
          href: sec.href,
          title: sec.title,
          description: cleanOverviewDescription(secPage?.description),
          groupIndex,
          groupLabel: group.label,
          chapterNumber: groupIndex === 0 ? chapterCounter : undefined,
          totalReadingMinutes: totalMinutes,
          items,
        };
      }
    }
  }

  // Fallback for an unlisted section index page that has toctree entries
  const page = ownGet(locIndex.pagesBySlug, sectionSlug);
  if (!page || !page.isIndex || page.slug === '') return null;
  const entrySlugs = Array.from(
    new Set(page.toctrees.flatMap((t) => t.entries))
  );
  if (entrySlugs.length === 0) return null;
  const { items, totalMinutes } = buildLessonItems(entrySlugs, locIndex);
  if (items.length === 0) return null;

  return {
    slug: page.slug,
    href: page.href,
    title: page.title,
    description: cleanOverviewDescription(page.description),
    groupIndex: locIndex.navGroups.length,
    groupLabel: page.sectionTitle || page.title,
    totalReadingMinutes: totalMinutes,
    items,
  };
}
