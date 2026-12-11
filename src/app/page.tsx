import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { buildHomeOverviewGroups } from '@/lib/guide-overview';
import { getGuideIndex } from '@/lib/guide-store';
import { ownGet } from '@/lib/util';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const index = await getGuideIndex();
  const home = ownGet(index.byLocale.en.pagesBySlug, '');
  const hasRussian = Boolean(ownGet(index.byLocale.ru.pagesBySlug, ''));
  return {
    title: home?.title || index.config.siteName,
    description: home?.description || index.config.siteSubtitle,
    alternates: {
      canonical: '/',
      ...(hasRussian ? { languages: { en: '/', ru: '/ru' } } : {}),
    },
  };
}

export default async function HomePage() {
  const index = await getGuideIndex();
  const home = ownGet(index.byLocale.en.pagesBySlug, '');
  if (!home) {
    notFound();
  }
  const hasRussian = index.locales.includes('ru');
  const overviewGroups = buildHomeOverviewGroups(index.byLocale.en);

  return (
    <GuidePageView
      page={home}
      config={index.config}
      sourceCommit={index.sourceCommit}
      hasRussian={hasRussian}
      enHref="/"
      ruHref="/ru"
      overviewGroups={overviewGroups}
      totalPages={index.byLocale.en.totalPages}
      totalSections={index.byLocale.en.totalSections}
    />
  );
}
