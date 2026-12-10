import type { MetadataRoute } from 'next';
import { getGuideIndex } from '@/lib/guide-store';
import { siteUrl } from '@/lib/site-url';
import { ownGet } from '@/lib/util';

export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const index = await getGuideIndex();
  const lastModified = new Date(index.loadedAt);

  const entries: MetadataRoute.Sitemap = [];
  for (const locale of index.locales) {
    const loc = index.byLocale[locale];
    if (!loc) continue;
    for (const slug of loc.orderedSlugs) {
      const page = ownGet(loc.pagesBySlug, slug);
      if (!page || page.hidden) continue;
      entries.push({
        url: `${base}${page.href === '/' ? '' : page.href}`,
        lastModified,
        changeFrequency: page.slug === '' ? 'weekly' : 'monthly',
        priority: page.slug === '' ? 1.0 : page.isIndex ? 0.85 : 0.7,
      });
    }
  }
  return entries;
}
