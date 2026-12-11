import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { buildHomeOverviewGroups } from '@/lib/guide-overview';
import { getGuideIndex } from '@/lib/guide-store';
import { ownGet } from '@/lib/util';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const index = await getGuideIndex();
  const home = ownGet(index.byLocale.ru.pagesBySlug, '');
  return {
    title: home?.title || index.config.siteName,
    description: home?.description || index.config.siteSubtitleRu,
    alternates: {
      canonical: '/ru',
      languages: { en: '/', ru: '/ru' },
    },
  };
}

export default async function RuHomePage() {
  const index = await getGuideIndex();
  const home = ownGet(index.byLocale.ru.pagesBySlug, '');
  if (!home) {
    notFound();
  }

  const overviewGroups = buildHomeOverviewGroups(index.byLocale.ru);

  return (
    <GuidePageView
      page={home}
      config={index.config}
      sourceCommit={index.sourceCommit}
      hasRussian
      enHref="/"
      ruHref="/ru"
      overviewGroups={overviewGroups}
      totalPages={index.byLocale.ru.totalPages}
      totalSections={index.byLocale.ru.totalSections}
    />
  );
}
