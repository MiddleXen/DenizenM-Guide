import type { Metadata } from 'next';
import { SearchPageView } from '@/components/SearchPageView';
import { getGuideIndex } from '@/lib/guide-store';
import { searchGuides } from '@/lib/search';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Search',
  description: 'Search across all DenizenM Guide pages, tutorials, and script examples.',
  robots: { index: false, follow: true },
};

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q = '' } = await searchParams;
  const index = await getGuideIndex();
  const res = searchGuides(index, q, 40, 'en');
  return <SearchPageView index={index} res={res} locale="en" />;
}
