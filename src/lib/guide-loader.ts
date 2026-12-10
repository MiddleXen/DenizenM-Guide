import fs from 'node:fs';
import path from 'node:path';
import { load as yamlLoad, JSON_SCHEMA } from 'js-yaml';
import type {
  BreadcrumbItem,
  GuideConfig,
  GuideIndex,
  GuidePage,
  LocaleGuideIndex,
  NavGroup,
  NavPageRef,
  NavSection,
  SearchDocument,
} from './guide-types';
import { getUiStrings, localizeHref, type GuideLocale } from './i18n';
import { hydrateGuideHtml, parseMarkdownDocument, type ParsedMarkdownDocument } from './markdown';
import { normalizeGuideSlug, ownGet, safeResolveInside, slugToHref } from './util';

export const DEFAULT_GUIDE_CONFIG: GuideConfig = {
  siteName: 'DenizenM Guide',
  siteSubtitle: 'Guide & documentation for DenizenM scripting',
  siteSubtitleRu: 'Руководство и документация по скриптам DenizenM',
  brandPrefix: 'DenizenM',
  brandAccent: 'Guide',
  metaUrl: process.env.NEXT_PUBLIC_META_URL || 'https://denizenm-meta.middlexen.dev',
  discordUrl: 'https://discord.gg/F2nftfP3nq',
  githubRepo: 'MiddleXen/DenizenM-Guide-Content',
  githubBranch: 'main',
  rewriteMetaLinks: true,
  sidebarGroups: ["Beginner's Guide", 'Special Sections'],
  sidebarGroupsRu: ['Руководство новичка', 'Специальные разделы'],
};

function loadGuideConfig(contentDir: string, fallbackRepo: string, fallbackBranch: string): GuideConfig {
  const cfgPath = path.join(contentDir, 'guide.yaml');
  let raw: Record<string, unknown> = {};
  if (fs.existsSync(cfgPath)) {
    try {
      const parsed = yamlLoad(fs.readFileSync(cfgPath, 'utf8'), { schema: JSON_SCHEMA });
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        raw = parsed as Record<string, unknown>;
      }
    } catch (err) {
      console.warn('[guide-loader] Failed to parse guide.yaml, using defaults:', err);
    }
  }

  const envMetaUrl = process.env.NEXT_PUBLIC_META_URL;
  return {
    siteName:
      typeof raw.siteName === 'string' && raw.siteName.trim()
        ? raw.siteName.trim()
        : DEFAULT_GUIDE_CONFIG.siteName,
    siteSubtitle:
      typeof raw.siteSubtitle === 'string' && raw.siteSubtitle.trim()
        ? raw.siteSubtitle.trim()
        : DEFAULT_GUIDE_CONFIG.siteSubtitle,
    siteSubtitleRu:
      typeof raw.siteSubtitleRu === 'string' && raw.siteSubtitleRu.trim()
        ? raw.siteSubtitleRu.trim()
        : DEFAULT_GUIDE_CONFIG.siteSubtitleRu,
    brandPrefix:
      typeof raw.brandPrefix === 'string' && raw.brandPrefix.trim()
        ? raw.brandPrefix.trim()
        : DEFAULT_GUIDE_CONFIG.brandPrefix,
    brandAccent:
      typeof raw.brandAccent === 'string' && raw.brandAccent.trim()
        ? raw.brandAccent.trim()
        : DEFAULT_GUIDE_CONFIG.brandAccent,
    metaUrl:
      envMetaUrl ||
      (typeof raw.metaUrl === 'string' && raw.metaUrl.trim() ? raw.metaUrl.trim() : DEFAULT_GUIDE_CONFIG.metaUrl),
    discordUrl:
      typeof raw.discordUrl === 'string' && raw.discordUrl.trim()
        ? raw.discordUrl.trim()
        : DEFAULT_GUIDE_CONFIG.discordUrl,
    githubRepo:
      typeof raw.githubRepo === 'string' && raw.githubRepo.trim()
        ? raw.githubRepo.trim()
        : fallbackRepo || DEFAULT_GUIDE_CONFIG.githubRepo,
    githubBranch:
      typeof raw.githubBranch === 'string' && raw.githubBranch.trim()
        ? raw.githubBranch.trim()
        : fallbackBranch || DEFAULT_GUIDE_CONFIG.githubBranch,
    rewriteMetaLinks:
      typeof raw.rewriteMetaLinks === 'boolean' ? raw.rewriteMetaLinks : DEFAULT_GUIDE_CONFIG.rewriteMetaLinks,
    sidebarGroups:
      Array.isArray(raw.sidebarGroups) && raw.sidebarGroups.every((x) => typeof x === 'string')
        ? (raw.sidebarGroups as string[])
        : DEFAULT_GUIDE_CONFIG.sidebarGroups,
    sidebarGroupsRu:
      Array.isArray(raw.sidebarGroupsRu) && raw.sidebarGroupsRu.every((x) => typeof x === 'string')
        ? (raw.sidebarGroupsRu as string[])
        : DEFAULT_GUIDE_CONFIG.sidebarGroupsRu,
  };
}

const SKIP_LOCALE_SUBDIRS = new Set(['ru']);

function walkMarkdownFiles(
  dir: string,
  rootDir: string,
  skipRootSubdirs: boolean,
  out: string[] = []
): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '_static' || entry.name === '_static_extra') continue;
      if (skipRootSubdirs && dir === rootDir && SKIP_LOCALE_SUBDIRS.has(entry.name.toLowerCase())) continue;
      walkMarkdownFiles(full, rootDir, skipRootSubdirs, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      if (!rel.includes('/') && rel.toLowerCase() !== 'index.md') continue;
      out.push(rel);
    }
  }
  return out;
}

interface RawParsedEntry {
  slug: string;
  sourcePath: string;
  isIndex: boolean;
  parsed: ParsedMarkdownDocument;
}

function buildGithubUrls(config: GuideConfig, sourcePath: string): { source: string | null; edit: string | null } {
  if (!config.githubRepo) return { source: null, edit: null };
  const encodedPath = sourcePath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  return {
    source: `https://github.com/${config.githubRepo}/blob/${encodeURIComponent(config.githubBranch)}/${encodedPath}`,
    edit: `https://github.com/${config.githubRepo}/edit/${encodeURIComponent(config.githubBranch)}/${encodedPath}`,
  };
}

function buildLocaleIndex(
  localeDir: string,
  locale: GuideLocale,
  config: GuideConfig,
  assetExists: (relPath: string) => boolean
): LocaleGuideIndex {
  const ui = getUiStrings(locale);
  const groupLabels = locale === 'ru' ? config.sidebarGroupsRu : config.sidebarGroups;
  const relFiles = walkMarkdownFiles(localeDir, localeDir, locale === 'en').sort();
  const rawBySlug: Record<string, RawParsedEntry> = Object.create(null);

  for (const relPath of relFiles) {
    const fullPath = path.join(localeDir, relPath);
    const rawMd = fs.readFileSync(fullPath, 'utf8');
    const parsed = parseMarkdownDocument(rawMd, relPath, config, { locale, assetExists });
    if (parsed.frontmatter.draft) continue;

    const slug = normalizeGuideSlug(relPath);
    const isIndex = path.posix.basename(relPath).toLowerCase() === 'index.md';
    const repoSourcePath = locale === 'en' ? relPath : `${locale}/${relPath}`;
    rawBySlug[slug] = { slug, sourcePath: repoSourcePath, isIndex, parsed };
  }

  const pagesBySlug: Record<string, GuidePage> = Object.create(null);
  for (const entry of Object.values(rawBySlug)) {
    const gh = buildGithubUrls(config, entry.sourcePath);
    pagesBySlug[entry.slug] = {
      locale,
      slug: entry.slug,
      href: localizeHref(slugToHref(entry.slug), locale),
      sourcePath: entry.sourcePath,
      isIndex: entry.isIndex,
      sectionSlug: null,
      sectionTitle: null,
      title: entry.parsed.title,
      description: entry.parsed.description,
      badge: entry.parsed.frontmatter.badge,
      order: entry.parsed.frontmatter.order,
      draft: entry.parsed.frontmatter.draft,
      hidden: entry.parsed.frontmatter.hidden,
      showToc: entry.parsed.frontmatter.toc,
      headings: entry.parsed.headings,
      html: entry.parsed.htmlWithPlaceholders,
      plainText: entry.parsed.plainText,
      wordCount: entry.parsed.wordCount,
      readingTimeMinutes: entry.parsed.readingTimeMinutes,
      toctrees: entry.parsed.toctrees,
      breadcrumbs: [],
      prev: null,
      next: null,
      githubSourceUrl: gh.source,
      githubEditUrl: gh.edit,
    };
  }

  const homePage = ownGet(pagesBySlug, '');
  const navGroups: NavGroup[] = [];
  const placedSections = new Set<string>();
  const placedPages = new Set<string>();
  if (homePage) placedPages.add('');

  const allSectionIndexSlugs = new Set<string>(
    Object.values(pagesBySlug)
      .filter((p) => !p.hidden && p.isIndex && p.slug !== '')
      .map((p) => p.slug)
  );

  function belongsToNestedSection(pageSlug: string, parentSectionSlug: string): boolean {
    if (pageSlug === parentSectionSlug) return false;
    if (allSectionIndexSlugs.has(pageSlug)) return true;
    for (const secSlug of allSectionIndexSlugs) {
      if (
        secSlug !== parentSectionSlug &&
        secSlug.startsWith(`${parentSectionSlug}/`) &&
        pageSlug.startsWith(`${secSlug}/`)
      ) {
        return true;
      }
    }
    return false;
  }

  function buildSection(sectionSlug: string, groupIndex: number): NavSection | null {
    const secPage = ownGet(pagesBySlug, sectionSlug);
    if (!secPage || secPage.hidden || placedSections.has(sectionSlug)) return null;
    placedSections.add(sectionSlug);
    placedPages.add(sectionSlug);

    const items: NavPageRef[] = [];
    const seenChild = new Set<string>();

    for (const toc of secPage.toctrees) {
      for (const childSlug of toc.entries) {
        const child = ownGet(pagesBySlug, childSlug);
        if (!child || child.hidden || seenChild.has(childSlug) || childSlug === sectionSlug) continue;
        seenChild.add(childSlug);
        placedPages.add(childSlug);
        if (child.isIndex) placedSections.add(childSlug);
        child.sectionSlug = sectionSlug;
        child.sectionTitle = secPage.title;
        items.push({
          slug: child.slug,
          href: child.href,
          title: child.title,
          badge: child.badge,
        });
      }
    }

    const prefix = `${sectionSlug}/`;
    const extras = Object.values(pagesBySlug)
      .filter(
        (p) =>
          !p.hidden &&
          p.slug.startsWith(prefix) &&
          !seenChild.has(p.slug) &&
          !placedPages.has(p.slug) &&
          !belongsToNestedSection(p.slug, sectionSlug)
      )
      .sort((a, b) => {
        const ao = a.order ?? Number.MAX_SAFE_INTEGER;
        const bo = b.order ?? Number.MAX_SAFE_INTEGER;
        if (ao !== bo) return ao - bo;
        return a.title.localeCompare(b.title);
      });

    for (const extra of extras) {
      seenChild.add(extra.slug);
      placedPages.add(extra.slug);
      extra.sectionSlug = sectionSlug;
      extra.sectionTitle = secPage.title;
      items.push({
        slug: extra.slug,
        href: extra.href,
        title: extra.title,
        badge: extra.badge,
      });
    }

    if (extras.length > 0) {
      if (secPage.toctrees.length > 0) {
        secPage.toctrees[0].entries.push(...extras.map((e) => e.slug));
      } else {
        secPage.toctrees.push({
          maxdepth: 1,
          titlesonly: true,
          entries: extras.map((e) => e.slug),
        });
      }
    }

    secPage.sectionSlug = sectionSlug;
    secPage.sectionTitle = secPage.title;

    return {
      slug: secPage.slug,
      href: secPage.href,
      title: secPage.title,
      groupIndex,
      items,
    };
  }

  if (homePage && homePage.toctrees.length > 0) {
    homePage.toctrees.forEach((toc, groupIndex) => {
      const sections: NavSection[] = [];
      for (const entrySlug of toc.entries) {
        const sec = buildSection(entrySlug, groupIndex);
        if (sec) sections.push(sec);
      }
      if (sections.length > 0) {
        navGroups.push({
          label: toc.caption || groupLabels[groupIndex] || `Section ${groupIndex + 1}`,
          sections,
        });
      }
    });
  }

  const unlistedSectionPages = Object.values(pagesBySlug)
    .filter((p) => !p.hidden && p.isIndex && p.slug !== '' && !placedSections.has(p.slug) && !placedPages.has(p.slug))
    .sort((a, b) => {
      const ao = a.order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.order ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.title.localeCompare(b.title);
    });

  if (unlistedSectionPages.length > 0) {
    const extraGroupIdx = navGroups.length;
    const extraSections: NavSection[] = [];
    for (const secPage of unlistedSectionPages) {
      const sec = buildSection(secPage.slug, extraGroupIdx);
      if (sec) extraSections.push(sec);
    }
    if (extraSections.length > 0) {
      navGroups.push({
        label: ui.additionalGuides,
        sections: extraSections,
      });
    }
  }

  const orphanPages = Object.values(pagesBySlug)
    .filter((p) => !p.hidden && !placedPages.has(p.slug))
    .sort((a, b) => {
      const ao = a.order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.order ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.title.localeCompare(b.title);
    });

  if (orphanPages.length > 0) {
    const items: NavPageRef[] = orphanPages.map((p) => {
      placedPages.add(p.slug);
      return { slug: p.slug, href: p.href, title: p.title, badge: p.badge };
    });
    navGroups.push({
      label: ui.morePages,
      sections: [
        {
          slug: '__other__',
          href: '',
          title: ui.otherPages,
          groupIndex: navGroups.length,
          items,
        },
      ],
    });
  }

  const orderedSlugs: string[] = [];
  const seenOrder = new Set<string>();
  const pushOrder = (slug: string) => {
    if (!seenOrder.has(slug) && ownGet(pagesBySlug, slug)) {
      seenOrder.add(slug);
      orderedSlugs.push(slug);
    }
  };

  if (homePage) pushOrder('');
  for (const group of navGroups) {
    for (const section of group.sections) {
      if (section.href) {
        pushOrder(section.slug);
      }
      for (const item of section.items) {
        pushOrder(item.slug);
      }
    }
  }

  for (let i = 0; i < orderedSlugs.length; i++) {
    const page = ownGet(pagesBySlug, orderedSlugs[i]);
    if (!page) continue;

    if (i > 0) {
      const prevPage = ownGet(pagesBySlug, orderedSlugs[i - 1]);
      if (prevPage) {
        page.prev = { slug: prevPage.slug, href: prevPage.href, title: prevPage.title };
      }
    }
    if (i + 1 < orderedSlugs.length) {
      const nextPage = ownGet(pagesBySlug, orderedSlugs[i + 1]);
      if (nextPage) {
        page.next = { slug: nextPage.slug, href: nextPage.href, title: nextPage.title };
      }
    }
  }

  const homeHref = localizeHref('/', locale);
  for (const page of Object.values(pagesBySlug)) {
    if (!page.sectionSlug && page.slug.includes('/')) {
      const parentDir = path.posix.dirname(page.slug);
      const parentSec = ownGet(pagesBySlug, parentDir);
      if (parentSec && parentSec.isIndex) {
        page.sectionSlug = parentSec.slug;
        page.sectionTitle = parentSec.title;
      }
    }

    const crumbs: BreadcrumbItem[] = [{ label: ui.homeLabel, href: homeHref }];
    if (page.slug !== '') {
      if (page.sectionSlug && page.sectionSlug !== page.slug) {
        const sec = ownGet(pagesBySlug, page.sectionSlug);
        if (sec) {
          crumbs.push({ label: sec.title, href: sec.href });
        }
      }
      crumbs.push({ label: page.title, href: page.href });
    }
    page.breadcrumbs = crumbs;

    page.html = hydrateGuideHtml(page.html, page, pagesBySlug, locale);
  }

  const searchDocs: SearchDocument[] = [];
  for (const slug of orderedSlugs) {
    const page = ownGet(pagesBySlug, slug);
    if (!page) continue;

    const headingsText = page.headings.map((h) => h.text).join(' ');
    const sectionTitle = page.slug === '' ? config.siteName : page.sectionTitle || config.siteName;
    searchDocs.push({
      slug: page.slug,
      href: page.href,
      title: page.title,
      titleLower: page.title.toLowerCase(),
      sectionTitle,
      sectionLower: sectionTitle.toLowerCase(),
      description: page.description,
      headingsText,
      headingsLower: headingsText.toLowerCase(),
      plainText: page.plainText,
      plainLower: page.plainText.toLowerCase(),
    });
  }

  const totalSections = navGroups.reduce((acc, g) => acc + g.sections.length, 0);

  return {
    locale,
    pagesBySlug,
    orderedSlugs,
    navGroups,
    searchDocs,
    totalPages: orderedSlugs.length,
    totalSections,
  };
}

export function loadGuideIndexFromDir(
  contentDir: string,
  meta: { repo: string; branch: string; commit: string | null; assetsDir?: string }
): GuideIndex {
  const config = loadGuideConfig(contentDir, meta.repo, meta.branch);
  const assetsDir = meta.assetsDir || path.join(process.cwd(), 'public', 'guide-assets');

  const assetExists = (relPath: string): boolean => {
    const inAssets = safeResolveInside(assetsDir, relPath);
    if (inAssets && fs.existsSync(inAssets)) return true;
    const inContent = safeResolveInside(contentDir, relPath);
    if (inContent && fs.existsSync(inContent)) return true;
    return false;
  };

  const enIndex = buildLocaleIndex(contentDir, 'en', config, assetExists);
  const ruDir = path.join(contentDir, 'ru');
  const ruIndex = fs.existsSync(ruDir)
    ? buildLocaleIndex(ruDir, 'ru', config, assetExists)
    : {
        locale: 'ru' as const,
        pagesBySlug: Object.create(null) as Record<string, GuidePage>,
        orderedSlugs: [],
        navGroups: [],
        searchDocs: [],
        totalPages: 0,
        totalSections: 0,
      };

  const locales: GuideLocale[] = ruIndex.totalPages > 0 ? ['en', 'ru'] : ['en'];

  return {
    config,
    defaultLocale: 'en',
    locales,
    byLocale: {
      en: enIndex,
      ru: ruIndex,
    },
    pagesBySlug: enIndex.pagesBySlug,
    orderedSlugs: enIndex.orderedSlugs,
    navGroups: enIndex.navGroups,
    searchDocs: enIndex.searchDocs,
    totalPages: enIndex.totalPages,
    totalSections: enIndex.totalSections,
    sourceRepo: meta.repo,
    sourceBranch: meta.branch,
    sourceCommit: meta.commit,
    loadedAt: new Date().toISOString(),
  };
}
