/**
 * Public base URL of the site (no trailing slash), for canonical URLs, sitemap.xml, and robots.txt.
 */
export function siteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    `localhost:${process.env.PORT || 8099}`;
  const withProto = raw.startsWith('http')
    ? raw
    : raw.startsWith('localhost')
      ? `http://${raw}`
      : `https://${raw}`;
  return withProto.replace(/\/+$/, '');
}
