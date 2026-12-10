import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { getGuideIndex } from '@/lib/guide-store';
import { decodePathSegments, normalizeGuideSlug, ownGet, slugToHref } from '@/lib/util';

export const revalidate = 300;

interface GuideSlugPageProps {
  params: Promise<{ slug: string[] }>;
}

export async function generateMetadata({ params }: GuideSlugPageProps): Promise<Metadata> {
  const { slug: segments } = await params;
  const rawJoined = decodePathSegments(segments.join('/'));
  const normalized = normalizeGuideSlug(rawJoined);
  const index = await getGuideIndex();
  const page = ownGet(index.pagesBySlug, normalized);

  if (!page) {
    return {
      title: 'Page Not Found',
    };
  }

  return {
    title: page.title,
    description: page.description || index.config.siteSubtitle,
    alternates: { canonical: page.href },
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
  const page = ownGet(index.pagesBySlug, normalized);

  if (!page) {
    notFound();
  }

  // Canonicalize legacy `.html` / `.md` / `/index` URLs cleanly (compare decoded slugs to avoid loops on Unicode paths)
  if (rawJoined !== normalized) {
    permanentRedirect(slugToHref(normalized));
  }

  return (
    <GuidePageView
      page={page}
      config={index.config}
      sourceCommit={index.sourceCommit}
    />
  );
}
