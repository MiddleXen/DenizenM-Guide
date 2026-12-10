export const TOC_ACTIVATION_OFFSET_PX = 116;

export interface HeadingOffset {
  id: string;
  top: number;
}

export interface ScrollMetrics {
  scrollY: number;
  innerHeight: number;
  scrollHeight: number;
  activationOffsetPx?: number;
}

export function decodeHashId(rawHash: string): string {
  if (!rawHash || rawHash === '#') return '';
  const raw = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Pure scroll-spy selector for the right-hand "On This Page" TOC:
 * - At the top of the page (`scrollY <= 10`), highlights the first heading (also protects short pages).
 * - At the very bottom of a scrollable page, highlights the final heading so short trailing sections stay reachable.
 * - Otherwise picks the last heading whose top edge has scrolled past `activationOffsetPx`.
 */
export function pickActiveHeadingId(
  elements: readonly HeadingOffset[],
  metrics: ScrollMetrics
): string {
  if (elements.length === 0) return '';

  if (metrics.scrollY <= 10) {
    return elements[0].id;
  }

  const atBottom =
    metrics.scrollHeight > metrics.innerHeight + 24 &&
    Math.ceil(metrics.scrollY + metrics.innerHeight) >= metrics.scrollHeight - 2;
  if (atBottom) {
    return elements[elements.length - 1].id;
  }

  const offset = metrics.activationOffsetPx ?? TOC_ACTIVATION_OFFSET_PX;
  let current = elements[0].id;
  for (const item of elements) {
    if (item.top <= offset) {
      current = item.id;
    }
  }
  return current;
}
