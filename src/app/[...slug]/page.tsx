import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { buildSectionOverview } from '@/lib/guide-overview';
import { getGuideIndex } from '@/lib/guide-store';
import { localizeHref } from '@/lib/i18n';
import { decodePathSegments, normalizeGuideSlug, ownGet, slugToHref } from '@/lib/util';

export const revalidate = 3600;

interface GuideSlugPageProps {
  params: Promise<{ slug: string[] }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string[] }>> {
  const index = await getGuideIndex();
  return index.byLocale.en.orderedSlugs
    .filter((slug) => slug !== '')
    .map((slug) => ({ slug: slug.split('/') }));
}

export async function generateMetadata({ params }: GuideSlugPageProps): Promise<Metadata> {
  const { slug: segments } = await params;
  const rawJoined = decodePathSegments(segments.join('/'));
  const normalized = normalizeGuideSlug(rawJoined);
  const index = await getGuideIndex();
  const page = ownGet(index.byLocale.en.pagesBySlug, normalized);

  if (!page) {
    return { title: 'Page Not Found' };
  }

  const ruCounterpart = ownGet(index.byLocale.ru.pagesBySlug, normalized);

  return {
    title: page.title,
    description: page.description || index.config.siteSubtitle,
    alternates: {
      canonical: page.href,
      ...(ruCounterpart ? { languages: { en: page.href, ru: ruCounterpart.href } } : {}),
    },
    openGraph: {
      title: `${page.title} | ${index.config.siteName}`,
      description: page.description || index.config.siteSubtitle,
      url: page.href,
      type: 'article',
    },
  };
}

export default async function GuideSlugPage({ params }: GuideSlugPageProps) {
  const { slug: segments } = await params;
  const rawJoined = decodePathSegments(segments.join('/')).replace(/^\/+|\/+$/g, '');
  const normalized = normalizeGuideSlug(rawJoined);

  const index = await getGuideIndex();
  const page = ownGet(index.byLocale.en.pagesBySlug, normalized);

  if (!page) {
    notFound();
  }

  if (rawJoined !== normalized) {
    permanentRedirect(slugToHref(normalized));
  }

  const hasRussian = index.locales.includes('ru');
  const ruCounterpart = ownGet(index.byLocale.ru.pagesBySlug, normalized);
  const sectionOverview = page.isIndex
    ? buildSectionOverview(index.byLocale.en, page.slug)
    : null;

  return (
    <GuidePageView
      page={page}
      config={index.config}
      sourceCommit={index.sourceCommit}
      hasRussian={hasRussian}
      enHref={page.href}
      ruHref={ruCounterpart ? ruCounterpart.href : localizeHref('/', 'ru')}
      sectionOverview={sectionOverview}
    />
  );
}
