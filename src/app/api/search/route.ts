import { NextRequest, NextResponse } from 'next/server';
import { getGuideIndex } from '@/lib/guide-store';
import { parseLocale } from '@/lib/i18n';
import { searchGuides } from '@/lib/search';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const q = searchParams.get('q') || '';
  const lang = parseLocale(searchParams.get('lang'));
  const rawLimit = Number.parseInt(searchParams.get('limit') || '20', 10);
  const limit = Number.isFinite(rawLimit) ? rawLimit : 20;

  const index = await getGuideIndex();
  const data = searchGuides(index, q, limit, lang);

  return NextResponse.json({ lang, ...data }, { headers: CORS_HEADERS });
}
