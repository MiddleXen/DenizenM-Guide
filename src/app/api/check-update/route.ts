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
import {
  buildSourceStateKey,
  getConfiguredVercelDeployHook,
  retryPendingVercelDeploy,
  triggerVercelDeployHook,
} from '@/lib/vercel-deploy-hook';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };
const CHECK_RELOAD_COOLDOWN_MS = 25_000;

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

  const isVercel = Boolean(process.env.VERCEL);
  const mode = isVercel ? 'redeploy' : 'reload';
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
        mode,
        upToDate: false,
        reloaded: false,
        deployTriggered: false,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        error: 'Failed to check remote repository HEAD.',
      },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  const stateKey = buildSourceStateKey(source.repo, latestSha);

  if (deployedSha && latestSha === deployedSha) {
    if (!isVercel) {
      const pendingHook = await retryPendingVercelDeploy(stateKey);
      if (pendingHook) {
        return NextResponse.json(
          {
            ok: true,
            mode,
            upToDate: true,
            reloaded: false,
            deployTriggered: pendingHook.triggered,
            vercelDeploy: pendingHook,
            repo: source.repo,
            branch: source.branch,
            deployed: deployedSha,
            latest: latestSha,
            totalPages: current.totalPages,
            loadedAt: current.loadedAt,
            ...(pendingHook.triggered ? { message: 'VDS is up to date; triggered pending Vercel redeploy.' } : {}),
          },
          { headers: NO_STORE_HEADERS }
        );
      }
    }
    return NextResponse.json(
      {
        ok: true,
        mode,
        upToDate: true,
        reloaded: false,
        deployTriggered: false,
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

  // On Vercel, filesystem is read-only: trigger VERCEL_DEPLOY_HOOK instead of in-place reload
  if (isVercel) {
    const hookResult = await triggerVercelDeployHook(stateKey);
    if (!hookResult.configured || (!hookResult.ok && hookResult.error?.includes('HTTPS'))) {
      return NextResponse.json(
        {
          ok: false,
          mode,
          upToDate: false,
          reloaded: false,
          deployTriggered: false,
          repo: source.repo,
          branch: source.branch,
          deployed: deployedSha,
          latest: latestSha,
          error: 'VERCEL_DEPLOY_HOOK is not configured as an HTTPS URL.',
        },
        { status: 501, headers: NO_STORE_HEADERS }
      );
    }
    if (!hookResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          mode,
          upToDate: false,
          reloaded: false,
          deployTriggered: false,
          repo: source.repo,
          branch: source.branch,
          deployed: deployedSha,
          latest: latestSha,
          error: 'Failed to trigger the Vercel deploy hook.',
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      {
        ok: true,
        mode,
        upToDate: false,
        reloaded: false,
        deployTriggered: hookResult.triggered,
        repo: source.repo,
        branch: source.branch,
        deployed: deployedSha,
        latest: latestSha,
        message: hookResult.triggered
          ? `New commits in ${source.repo}; Vercel redeploy started.`
          : 'A redeploy for this change was already triggered; waiting for cooldown.',
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (isReloadInFlight() || Date.now() - getLastReloadAt() < CHECK_RELOAD_COOLDOWN_MS) {
    return NextResponse.json(
      {
        ok: true,
        mode,
        upToDate: false,
        reloaded: false,
        deployTriggered: false,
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
      revalidatePath('/ru', 'layout');
      revalidatePath('/sitemap.xml');
    } catch {
      // safe in dev/standalone contexts
    }

    const synced = updated.sourceCommit === latestSha;
    const hookCfg = getConfiguredVercelDeployHook();
    const vercelDeploy = hookCfg.configured
      ? synced
        ? await triggerVercelDeployHook(buildSourceStateKey(source.repo, updated.sourceCommit))
        : { ok: true, configured: true, triggered: false, skippedReason: 'archive-lagging' as const }
      : null;

    return NextResponse.json(
      {
        ok: true,
        mode,
        upToDate: synced,
        reloaded: true,
        deployTriggered: Boolean(vercelDeploy?.triggered),
        ...(vercelDeploy ? { vercelDeploy } : {}),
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
        mode,
        upToDate: false,
        reloaded: false,
        deployTriggered: false,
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
