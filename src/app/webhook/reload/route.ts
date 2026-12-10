import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  getLastReloadAt,
  isReloadInFlight,
  readGuideSourceConfig,
  reloadGuideIndex,
} from '@/lib/guide-store';

export const dynamic = 'force-dynamic';

const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024;
const RELOAD_COOLDOWN_MS = 10_000;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isHeaderAuthorized(req: NextRequest, secret: string): boolean {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    if (safeEqual(authHeader.slice(7).trim(), secret)) return true;
  }
  const headerToken = req.headers.get('x-webhook-token');
  if (headerToken && safeEqual(headerToken.trim(), secret)) return true;
  return false;
}

class BodyTooLargeError extends Error {}

async function readBoundedBuffer(req: NextRequest, maxBytes: number): Promise<Buffer> {
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new BodyTooLargeError();
  }
  const body = req.body;
  if (!body) return Buffer.alloc(0);
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

export async function POST(req: NextRequest) {
  const secret = process.env.RELOAD_WEBHOOK_TOKEN;
  if (!secret) {
    return NextResponse.json(
      { success: false, error: 'Webhook reload token is not configured on the server.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  let authorized = isHeaderAuthorized(req, secret);
  let rawBody: Buffer | null = null;
  if (!authorized) {
    const signature = req.headers.get('x-hub-signature-256');
    if (signature) {
      try {
        rawBody = await readBoundedBuffer(req, MAX_WEBHOOK_BODY_BYTES);
      } catch (err) {
        if (err instanceof BodyTooLargeError) {
          return NextResponse.json(
            { success: false, error: 'Webhook payload too large.' },
            { status: 413, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json(
          { success: false, error: 'Could not read webhook body.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      authorized = safeEqual(signature.trim(), expected);
    }
  }

  if (!authorized) {
    return NextResponse.json({ success: false, error: 'Invalid token.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const ghEvent = req.headers.get('x-github-event');
  if (ghEvent === 'ping') {
    return NextResponse.json({ success: true, message: 'pong' }, { headers: NO_STORE_HEADERS });
  }

  // If GitHub sent a push event for an unrelated branch (e.g. draft-wip), skip needlessly reloading main
  if (ghEvent === 'push') {
    try {
      if (rawBody === null) {
        rawBody = await readBoundedBuffer(req, MAX_WEBHOOK_BODY_BYTES);
      }
      if (rawBody.byteLength > 0) {
        const parsed = JSON.parse(rawBody.toString('utf8')) as { ref?: unknown };
        const expectedRef = `refs/heads/${readGuideSourceConfig().branch}`;
        if (typeof parsed.ref === 'string' && parsed.ref && parsed.ref !== expectedRef) {
          return NextResponse.json(
            {
              success: true,
              skipped: true,
              message: `Ignored push event for ${parsed.ref} (tracking ${expectedRef}).`,
            },
            { headers: NO_STORE_HEADERS }
          );
        }
      }
    } catch {
      // Malformed or empty push payload: proceed safely with reload
    }
  }

  if (isReloadInFlight() || Date.now() - getLastReloadAt() < RELOAD_COOLDOWN_MS) {
    return NextResponse.json(
      {
        success: true,
        cooldown: true,
        message: isReloadInFlight()
          ? 'A guide reload is already in progress.'
          : 'Guides were reloaded very recently; skipping duplicate trigger.',
        timestamp: new Date().toISOString(),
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
        success: true,
        message: 'DenizenM Guide content reloaded and revalidated successfully.',
        timestamp: new Date().toISOString(),
        commit: updated.sourceCommit,
        totalPages: updated.totalPages,
        totalSections: updated.totalSections,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[guide webhook/reload] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to reload guide content.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export function GET() {
  return NextResponse.json(
    { success: false, error: 'Use POST with Authorization, X-Webhook-Token, or GitHub X-Hub-Signature-256.' },
    { status: 405, headers: { Allow: 'POST', ...NO_STORE_HEADERS } }
  );
}
