import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  fetchRemoteBranchHead,
  getGuideIndex,
  getLastReloadAt,
  isReloadInFlight,
  readGuideSourceConfig,
  reloadGuideIndex,
} from '@/lib/guide-store';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const CHECK_RELOAD_COOLDOWN_MS = 60_000;

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isAuthorized(req: NextRequest, secret: string): boolean {
  const auth = req.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ') && safeEqual(auth.slice(7).trim(), secret)) return true;
  const token = req.headers.get('x-webhook-token');
  return Boolean(token && safeEqual(token.trim(), secret));
}

export async function GET(req: NextRequest) {
  const secret = process.env.RELOAD_WEBHOOK_TOKEN;
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'Not configured.' }, { status: 404, headers: NO_STORE_HEADERS });
  }
  if (!isAuthorized(req, secret)) {
    return NextResponse.json({ ok: false, error: 'Invalid token.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const source = readGuideSourceConfig();
  const current = await getGuideIndex();
  const deployedSha = current.sourceCommit;

  let latestSha: string;
  try {
    latestSha = await fetchRemoteBranchHead(source.repo, source.branch);
  } catch (err) {
    console.error('[guide check-update] Remote ref check failed:', err);
    return NextResponse.json(
      {
        ok: false,
        upToDate: false,
        reloaded: false,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        error: 'Failed to check remote repository HEAD.',
      },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  if (deployedSha && latestSha === deployedSha) {
    return NextResponse.json(
      {
        ok: true,
        upToDate: true,
        reloaded: false,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        latest: latestSha,
        totalPages: current.totalPages,
        loadedAt: current.loadedAt,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (isReloadInFlight() || Date.now() - getLastReloadAt() < CHECK_RELOAD_COOLDOWN_MS) {
    return NextResponse.json(
      {
        ok: true,
        upToDate: false,
        reloaded: false,
        cooldown: true,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        latest: latestSha,
        message: isReloadInFlight()
          ? 'A guide reload is already in progress.'
          : 'Guides were reloaded very recently; waiting for cooldown.',
      },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const updated = await reloadGuideIndex();
    try {
      revalidatePath('/', 'layout');
      revalidatePath('/sitemap.xml');
    } catch {
      // safe in dev/standalone contexts
    }

    return NextResponse.json(
      {
        ok: true,
        upToDate: updated.sourceCommit === latestSha,
        reloaded: true,
        repo: source.repo,
        branch: source.branch,
        previous: deployedSha,
        deployed: updated.sourceCommit,
        latest: latestSha,
        totalPages: updated.totalPages,
        totalSections: updated.totalSections,
        loadedAt: updated.loadedAt,
        message: `Guides reloaded in place from ${source.repo}@${source.branch}.`,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[guide check-update] Reload error:', err);
    return NextResponse.json(
      {
        ok: false,
        upToDate: false,
        reloaded: false,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        latest: latestSha,
        error: 'Failed to reload guide content.',
      },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
