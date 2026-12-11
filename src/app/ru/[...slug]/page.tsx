import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { buildSectionOverview } from '@/lib/guide-overview';
import { getGuideIndex } from '@/lib/guide-store';
import { localizeHref } from '@/lib/i18n';
import { decodePathSegments, normalizeGuideSlug, ownGet, slugToHref } from '@/lib/util';

export const revalidate = 3600;

interface RuGuideSlugPageProps {
  params: Promise<{ slug: string[] }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string[] }>> {
  const index = await getGuideIndex();
  return index.byLocale.ru.orderedSlugs
    .filter((slug) => slug !== '')
    .map((slug) => ({ slug: slug.split('/') }));
}

export async function generateMetadata({ params }: RuGuideSlugPageProps): Promise<Metadata> {
  const { slug: segments } = await params;
  const rawJoined = decodePathSegments(segments.join('/'));
  const normalized = normalizeGuideSlug(rawJoined);
  const index = await getGuideIndex();
  const page = ownGet(index.byLocale.ru.pagesBySlug, normalized);

  if (!page) {
    return { title: 'Страница не найдена' };
  }

  const enCounterpart = ownGet(index.byLocale.en.pagesBySlug, normalized);

  return {
    title: page.title,
    description: page.description || index.config.siteSubtitleRu,
    alternates: {
      canonical: page.href,
      ...(enCounterpart ? { languages: { en: enCounterpart.href, ru: page.href } } : {}),
    },
    openGraph: {
      title: `${page.title} | ${index.config.siteName}`,
      description: page.description || index.config.siteSubtitleRu,
      url: page.href,
      type: 'article',
    },
  };
}

export default async function RuGuideSlugPage({ params }: RuGuideSlugPageProps) {
  const { slug: segments } = await params;
  const rawJoined = decodePathSegments(segments.join('/')).replace(/^\/+|\/+$/g, '');
  const normalized = normalizeGuideSlug(rawJoined);

  const index = await getGuideIndex();
  const page = ownGet(index.byLocale.ru.pagesBySlug, normalized);

  if (!page) {
    notFound();
  }

  if (rawJoined !== normalized) {
    permanentRedirect(localizeHref(slugToHref(normalized), 'ru'));
  }

  const enCounterpart = ownGet(index.byLocale.en.pagesBySlug, normalized);
  const sectionOverview = page.isIndex
    ? buildSectionOverview(index.byLocale.ru, page.slug)
    : null;

  return (
    <GuidePageView
      page={page}
      config={index.config}
      sourceCommit={index.sourceCommit}
      hasRussian
      enHref={enCounterpart ? enCounterpart.href : '/'}
      ruHref={page.href}
      sectionOverview={sectionOverview}
    />
  );
}
