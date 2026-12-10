import { siteUrl } from './site-url';

export const META_URL_MIDDLEXEN = 'https://denizenm-meta.middlexen.dev';
export const META_URL_VERCEL = 'https://denizenm-meta.vercel.app';

const META_ORIGIN_RE =
  /^https?:\/\/(?:meta\.denizenscript\.com|denizenm-meta\.middlexen\.dev|denizenm-meta\.vercel\.app)(?=[/?#]|$)/i;

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/**
 * Picks the matching DenizenM Meta origin for the active Guide hostname:
 * - `*.vercel.app` -> `https://denizenm-meta.vercel.app`
 * - `*.middlexen.dev` -> `https://denizenm-meta.middlexen.dev`
 * - anything else (e.g. localhost) -> `fallback`
 */
export function resolveMetaUrlForHost(
  hostname: string | null | undefined,
  fallback: string = META_URL_MIDDLEXEN
): string {
  const host = (hostname || '').trim().toLowerCase().replace(/:\d+$/, '');
  if (host === 'vercel.app' || host.endsWith('.vercel.app')) {
    return META_URL_VERCEL;
  }
  if (host === 'middlexen.dev' || host.endsWith('.middlexen.dev')) {
    return META_URL_MIDDLEXEN;
  }
  return normalizeBaseUrl(fallback) || META_URL_MIDDLEXEN;
}

/**
 * Server/build-time default DenizenM Meta base URL derived from the deployment's canonical host.
 */
export function resolveDefaultMetaUrl(configuredMetaUrl?: string): string {
  const envMeta = normalizeBaseUrl(process.env.NEXT_PUBLIC_META_URL || '');
  const fallback = envMeta || normalizeBaseUrl(configuredMetaUrl || '') || META_URL_MIDDLEXEN;

  try {
    const currentHost = new URL(siteUrl()).hostname.toLowerCase();
    if (currentHost === 'vercel.app' || currentHost.endsWith('.vercel.app')) {
      return META_URL_VERCEL;
    }
    if (currentHost === 'middlexen.dev' || currentHost.endsWith('.middlexen.dev')) {
      return META_URL_MIDDLEXEN;
    }
  } catch {
    // Fall through to env checks
  }

  if (process.env.VERCEL && !envMeta) {
    return META_URL_VERCEL;
  }

  return fallback;
}

/**
 * Rewrites any Denizen Meta URL (`meta.denizenscript.com`, `denizenm-meta.middlexen.dev`,
 * `denizenm-meta.vercel.app`) to the target `metaBaseUrl`, preserving path, query, and hash.
 * Returns `null` if `href` does not target a Denizen Meta origin.
 */
export function rewriteMetaHref(href: string, metaBaseUrl: string): string | null {
  if (!href || !META_ORIGIN_RE.test(href)) return null;
  const base = normalizeBaseUrl(metaBaseUrl) || META_URL_MIDDLEXEN;
  return href.replace(META_ORIGIN_RE, base);
}

/**
 * Rewrites any Denizen Meta URL to match the active browser `hostname`.
 */
export function rewriteMetaHrefForHost(
  href: string,
  hostname: string | null | undefined,
  fallback: string = META_URL_MIDDLEXEN
): string | null {
  return rewriteMetaHref(href, resolveMetaUrlForHost(hostname, fallback));
}
