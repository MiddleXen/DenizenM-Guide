import type { GuideLocale } from './i18n';

export interface GuideConfig {
  siteName: string;
  siteSubtitle: string;
  siteSubtitleRu: string;
  brandPrefix: string;
  brandAccent: string;
  metaUrl: string;
  discordUrl: string;
  githubRepo: string;
  githubBranch: string;
  rewriteMetaLinks: boolean;
  sidebarGroups: string[];
  sidebarGroupsRu: string[];
}

export interface GuideHeading {
  level: number;
  text: string;
  id: string;
}

export interface BreadcrumbItem {
  label: string;
  href: string;
}

export interface NavPageRef {
  slug: string; // "" for home, "guides/first-steps" for section index, "guides/first-steps/task-script" for page
  href: string; // "/" or "/guides/..." (or "/ru", "/ru/guides/..." for Russian)
  title: string;
  badge?: string;
}

export interface NavSection {
  slug: string; // e.g. "guides/first-steps" (or "__other__" for synthetic orphan group)
  href: string; // e.g. "/guides/first-steps" (or "" for synthetic non-clickable group)
  title: string;
  groupIndex: number;
  items: NavPageRef[];
}

export interface NavGroup {
  label: string;
  sections: NavSection[];
}

export interface ToctreeBlock {
  maxdepth: number;
  titlesonly: boolean;
  caption?: string;
  entries: string[]; // normalized guide slugs
}

export interface GuidePage {
  locale: GuideLocale;
  /** Normalized logical slug (locale-independent): "" for home, "guides/first-steps" for section index, etc. */
  slug: string;
  /** Canonical URL path: "/" or "/guides/..." (or "/ru", "/ru/guides/..." for Russian) */
  href: string;
  /** Relative file path inside the content repo, e.g. "index.md" or "ru/guides/first-steps/task-script.md" */
  sourcePath: string;
  /** Whether this page came from an index.md file */
  isIndex: boolean;
  /** Section slug if inside a section, e.g. "guides/first-steps" */
  sectionSlug: string | null;
  /** Section display title if inside a section */
  sectionTitle: string | null;
  title: string;
  description: string;
  badge?: string;
  order?: number;
  draft?: boolean;
  hidden?: boolean;
  showToc?: boolean;
  headings: GuideHeading[];
  html: string;
  /** Rendered HTML without toctree blocks or orphan toctree headings (for bespoke Home/Section overview views) */
  introHtml: string;
  plainText: string;
  wordCount: number;
  readingTimeMinutes: number;
  toctrees: ToctreeBlock[];
  breadcrumbs: BreadcrumbItem[];
  prev: NavPageRef | null;
  next: NavPageRef | null;
}

export interface SearchDocument {
  slug: string;
  href: string;
  title: string;
  titleLower: string;
  sectionTitle: string;
  sectionLower: string;
  description: string;
  headingsText: string;
  headingsLower: string;
  plainText: string;
  plainLower: string;
}

export interface GuideSearchResult {
  slug: string;
  href: string;
  title: string;
  sectionTitle: string;
  description: string;
  snippet: string;
  score: number;
}

export interface OverviewLessonItem {
  slug: string;
  href: string;
  title: string;
  description: string;
  badge?: string;
  wordCount: number;
  readingTimeMinutes: number;
}

export interface OverviewSection {
  slug: string;
  href: string;
  title: string;
  description: string;
  groupIndex: number;
  groupLabel: string;
  chapterNumber?: number;
  totalReadingMinutes: number;
  items: OverviewLessonItem[];
}

export interface OverviewGroup {
  label: string;
  groupIndex: number;
  sections: OverviewSection[];
}

export interface LocaleGuideIndex {
  locale: GuideLocale;
  pagesBySlug: Record<string, GuidePage>;
  orderedSlugs: string[];
  navGroups: NavGroup[];
  searchDocs: SearchDocument[];
  totalPages: number;
  totalSections: number;
}

export interface GuideIndex {
  config: GuideConfig;
  defaultLocale: GuideLocale;
  locales: GuideLocale[];
  byLocale: Record<GuideLocale, LocaleGuideIndex>;
  /** Default locale ('en') shortcuts */
  pagesBySlug: Record<string, GuidePage>;
  orderedSlugs: string[];
  navGroups: NavGroup[];
  searchDocs: SearchDocument[];
  totalPages: number;
  totalSections: number;
  sourceRepo: string;
  sourceBranch: string;
  sourceCommit: string | null;
  loadedAt: string;
}
