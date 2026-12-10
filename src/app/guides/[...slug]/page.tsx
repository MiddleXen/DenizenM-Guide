import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { GuidePageView } from '@/components/GuidePageView';
import { getGuideIndex } from '@/lib/guide-store';
import { normalizeGuideSlug, ownGet, slugToHref } from '@/lib/util';

export const revalidate = 300;

interface GuideSlugPageProps {
  params: Promise<{ slug: string[] }>;
}

function decodeSlugSegments(segments: string[]): string {
  return segments
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    })
    .join('/');
}

export async function generateMetadata({ params }: GuideSlugPageProps): Promise<Metadata> {
  const { slug: segments } = await params;
  const rawPath = `guides/${decodeSlugSegments(segments)}`;
  const normalized = normalizeGuideSlug(rawPath);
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
  const rawJoined = decodeSlugSegments(segments);
  const rawPath = `guides/${rawJoined}`;
  const normalized = normalizeGuideSlug(rawPath);

  const index = await getGuideIndex();
  const page = ownGet(index.pagesBySlug, normalized);

  if (!page) {
    notFound();
  }

  // Canonicalize legacy `.html` / `.md` / `/index` URLs cleanly
  const canonicalHref = slugToHref(normalized);
  const requestedHref = `/guides/${rawJoined}`;
  if (requestedHref !== canonicalHref) {
    permanentRedirect(canonicalHref);
  }

  return (
    <GuidePageView
      page={page}
      config={index.config}
      sourceCommit={index.sourceCommit}
    />
  );
}
