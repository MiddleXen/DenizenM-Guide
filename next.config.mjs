import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === 'production';

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: https:",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

const nextConfig = {
  poweredByHeader: false,
  compress: Boolean(process.env.VERCEL),
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: cspDirectives },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
        ],
      },
      {
        source: '/guide-assets/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800' },
        ],
      },
    ];
  },
  turbopack: {
    root: projectRoot,
  },
  outputFileTracingRoot: projectRoot,
  serverExternalPackages: ['adm-zip'],
  outputFileTracingIncludes: {
    '/**': ['./cache/content/**', './cache/sync-state.json', './cache/assets-manifest.json', './guide-source.json'],
  },
  outputFileTracingExcludes: {
    '/**': ['./public/guide-assets/**'],
  },
  cacheMaxMemorySize: 40 * 1024 * 1024,
  compiler: {
    removeConsole: isProd ? { exclude: ['error', 'warn'] } : false,
  },
  experimental: {
    optimizeCss: true,
    optimizePackageImports: ['lucide-react'],
    ...(process.env.VERCEL ? {} : { isrFlushToDisk: false }),
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/index.html', destination: '/' },
        { source: '/search.html', destination: '/search' },
        { source: '/ru/index.html', destination: '/ru' },
        { source: '/ru/search.html', destination: '/ru/search' },
        { source: '/Webhook/Reload', destination: '/webhook/reload' },
        { source: '/Webhook/Reload/', destination: '/webhook/reload' },
      ],
    };
  },
};

export default nextConfig;
