import type { Metadata } from 'next';
import { SearchPageView } from '@/components/SearchPageView';
import { getGuideIndex } from '@/lib/guide-store';
import { searchGuides } from '@/lib/search';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Поиск',
  description: 'Поиск по всем страницам руководства DenizenM Guide и примерам скриптов.',
  robots: { index: false, follow: true },
};

interface RuSearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function RuSearchPage({ searchParams }: RuSearchPageProps) {
  const { q = '' } = await searchParams;
  const index = await getGuideIndex();
  const res = searchGuides(index, q, 40, 'ru');
  return <SearchPageView index={index} res={res} locale="ru" />;
}
