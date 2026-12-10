import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { getGuideIndex } from '@/lib/guide-store';
import { ownGet } from '@/lib/util';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const index = await getGuideIndex();
  const home = ownGet(index.pagesBySlug, '');
  return {
    title: home?.title || index.config.siteName,
    description: home?.description || index.config.siteSubtitle,
    alternates: { canonical: '/' },
  };
}

export default async function HomePage() {
  const index = await getGuideIndex();
  const home = ownGet(index.pagesBySlug, '');
  if (!home) {
    notFound();
  }

  return (
    <GuidePageView
      page={home}
      config={index.config}
      sourceCommit={index.sourceCommit}
    />
  );
}
