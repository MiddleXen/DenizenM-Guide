import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, Space_Grotesk, Inter, JetBrains_Mono } from 'next/font/google';
import { Suspense } from 'react';
import { ThemeProvider } from '@/components/ThemeProvider';
import { NavigationProgressBar } from '@/components/NavigationProgressBar';
import { BackToTop } from '@/components/BackToTop';
import { CodeCopyInit } from '@/components/CodeCopyInit';
import { GuideShell } from '@/components/GuideShell';
import { getGuideIndex } from '@/lib/guide-store';
import { siteUrl } from '@/lib/site-url';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
  adjustFontFallback: false,
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
  adjustFontFallback: false,
});

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-inter',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const FONT_VARS_CLASS = `${plusJakartaSans.variable} ${spaceGrotesk.variable} ${inter.variable} ${jetBrainsMono.variable}`;

const THEME_INIT_SCRIPT =
  "(function(){try{var v=function(x){return x==='dark'||x==='black'||x==='graphite'||x==='light'};var t='';var m=null;try{m=document.cookie.match(/(?:^|; )cookie_theme=([^;]*)/)}catch(e){}if(m){try{t=decodeURIComponent(m[1])}catch(e){t=m[1]}}if(!v(t)){try{t=localStorage.getItem('theme')||''}catch(e){}}if(v(t)&&t!=='black'){var r=document.documentElement;r.classList.remove('dark','theme-black','theme-graphite');if(t==='graphite')r.classList.add('dark','theme-graphite');else if(t==='dark')r.classList.add('dark');r.setAttribute('data-theme',t);r.style.colorScheme=t==='light'?'light':'dark';}}catch(e){}})();";

const SIDEBAR_INIT_SCRIPT =
  "(function(){try{if(localStorage.getItem('denizenm_sidebar_collapsed')==='1'){document.documentElement.setAttribute('data-sidebar-collapsed','true');}}catch(e){}})();";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f9f8' },
    { media: '(prefers-color-scheme: dark)', color: '#080a0a' },
  ],
};

const isPreviewDeployment = !!process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  ...(isPreviewDeployment ? { robots: { index: false, follow: false } } : {}),
  title: {
    default: 'DenizenM Guide',
    template: '%s | DenizenM Guide',
  },
  description:
    'Guide and documentation for DenizenM scripting: setup, commands, tags, world scripts, flags, loops, NPCs, and more.',
  keywords: ['DenizenM', 'Denizen', 'DenizenScript', 'Guide', 'Tutorial', 'Minecraft', 'Scripting'],
  openGraph: {
    title: 'DenizenM Guide',
    description:
      'Guide and documentation for DenizenM scripting: setup, commands, tags, world scripts, flags, loops, NPCs, and more.',
    siteName: 'DenizenM Guide',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'DenizenM Guide',
    description:
      'Guide and documentation for DenizenM scripting: setup, commands, tags, world scripts, flags, loops, NPCs, and more.',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const index = await getGuideIndex();
  const hasRussian = index.locales.includes('ru');

  return (
    <html
      lang="en"
      className={`${FONT_VARS_CLASS} dark theme-black`}
      data-theme="black"
      style={{ colorScheme: 'dark' }}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="dark light" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--accent-primary)]">
        <ThemeProvider initialTheme="black">
          <Suspense fallback={null}>
            <NavigationProgressBar />
          </Suspense>
          <GuideShell
            config={index.config}
            navGroupsByLocale={{
              en: index.byLocale.en.navGroups,
              ru: index.byLocale.ru.navGroups,
            }}
            totalPagesByLocale={{
              en: index.byLocale.en.totalPages,
              ru: index.byLocale.ru.totalPages,
            }}
            slugsByLocale={{
              en: Object.keys(index.byLocale.en.pagesBySlug),
              ru: Object.keys(index.byLocale.ru.pagesBySlug),
            }}
            hasRussian={hasRussian}
          >
            {children}
          </GuideShell>
          <CodeCopyInit />
          <BackToTop />
        </ThemeProvider>
      </body>
    </html>
  );
}
