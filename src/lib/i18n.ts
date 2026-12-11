export type GuideLocale = 'en' | 'ru';

export const DEFAULT_LOCALE: GuideLocale = 'en';
export const SUPPORTED_LOCALES: readonly GuideLocale[] = ['en', 'ru'] as const;

export function parseLocale(raw: string | null | undefined): GuideLocale {
  return raw?.toLowerCase() === 'ru' ? 'ru' : 'en';
}

export function getLocaleFromPathname(pathname: string | null | undefined): GuideLocale {
  if (!pathname) return 'en';
  return pathname === '/ru' || pathname.startsWith('/ru/') ? 'ru' : 'en';
}

export function stripLocalePrefix(pathname: string): { locale: GuideLocale; restPath: string } {
  if (pathname === '/ru') return { locale: 'ru', restPath: '/' };
  if (pathname.startsWith('/ru/')) return { locale: 'ru', restPath: pathname.slice(3) || '/' };
  return { locale: 'en', restPath: pathname || '/' };
}

export function localeHrefPrefix(locale: GuideLocale): string {
  return locale === 'ru' ? '/ru' : '';
}

export function localizeHref(href: string, locale: GuideLocale): string {
  const clean = href.startsWith('/') ? href : `/${href}`;
  if (locale === 'en') return clean;
  if (clean === '/') return '/ru';
  if (clean === '/ru' || clean.startsWith('/ru/')) return clean;
  return `/ru${clean}`;
}

export interface GuideUiStrings {
  homeLabel: string;
  searchPlaceholder: string;
  searchAriaLabel: string;
  searchClear: string;
  searching: string;
  noSearchResults: (q: string) => string;
  layoutCorrectedPrefix: string;
  seeAllResultsCount: (count: number, q: string) => string;
  seeAllResults: (q: string) => string;
  searchPageTitle: string;
  searchPageHeadingPrefix: string;
  searchPageHeadingAccent: string;
  searchPageSubtitle: (pages: number) => string;
  searchPageInputPlaceholder: string;
  searchButton: string;
  foundMatches: (total: number) => string;
  forQuery: string;
  autoConvertedLayout: (raw: string) => string;
  noMatchingPages: string;
  tryMetaHintPrefix: string;
  metaDocsFullName: string;
  metaDocsTitle: string;
  onThisPage: string;
  previous: string;
  next: string;
  minRead: (min: number) => string;
  themeLabel: string;
  selectTheme: string;
  themeBlack: string;
  themeDark: string;
  themeGraphite: string;
  themeLight: string;
  metaDocsShort: string;
  metaShort: string;
  pagesBadge: (count: number) => string;
  pagesIndexedTitle: (count: number) => string;
  footerSyncedFrom: string;
  footerSiteLicensePrefix: string;
  footerDenizenLicensePrefix: string;
  footerLicenseLabel: string;
  footerGuidesRepo: string;
  copyLabel: string;
  copiedLabel: string;
  tableOfContents: string;
  backToTop: string;
  notFoundBadge: string;
  notFoundTitle: string;
  notFoundDescription: string;
  backHome: string;
  searchGuides: string;
  switchLanguageAria: string;
  dscriptLabels: {
    green: string;
    blue: string;
    yellow: string;
    red: string;
    default: string;
  };
  callouts: {
    NOTE: string;
    TIP: string;
    IMPORTANT: string;
    WARNING: string;
    CAUTION: string;
  };
  additionalGuides: string;
  morePages: string;
  otherPages: string;
  collapseSidebar: string;
  expandSidebar: string;
  navMenuLabel: string;
  openNavMenu: string;
  closeNavMenu: string;
  sectionOverview: string;
  expandSection: (title: string) => string;
  collapseSection: (title: string) => string;
  startLearning: string;
  readBackground: string;
  startSection: string;
  aboutThisGuide: string;
  lessonsCount: (count: number) => string;
  sectionsCount: (count: number) => string;
  pagesCountFull: (count: number) => string;
  minShort: (min: number) => string;
  chapterLabel: (num: string) => string;
  inThisSection: string;
  homeTrackSubtitle: string;
  specialSectionsSubtitle: string;
  sampleScriptComment: string;
  sampleScriptMessage: string;
}

function ruPlural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

const UI_STRINGS: Record<GuideLocale, GuideUiStrings> = {
  en: {
    homeLabel: 'Home',
    searchPlaceholder: 'Search docs...',
    searchAriaLabel: 'Search docs',
    searchClear: 'Clear search',
    searching: 'Searching guides...',
    noSearchResults: (q) => `No guide pages matching “${q}”`,
    layoutCorrectedPrefix: 'Showing results for',
    seeAllResultsCount: (count, q) => `See all ${count} results for “${q}”`,
    seeAllResults: (q) => `See all results for “${q}”`,
    searchPageTitle: 'Search',
    searchPageHeadingPrefix: 'Search',
    searchPageHeadingAccent: 'Guides',
    searchPageSubtitle: (pages) => `Search across ${pages} guide pages, headings, and script examples.`,
    searchPageInputPlaceholder: 'Search task scripts, flags, loops, world events, NPCs...',
    searchButton: 'Search',
    foundMatches: (total) => (total === 1 ? 'page' : 'pages'),
    forQuery: 'for',
    autoConvertedLayout: (raw) => `(auto-converted keyboard layout from “${raw}”)`,
    noMatchingPages: 'No matching guide pages found.',
    tryMetaHintPrefix: 'Try fewer keywords, or search commands & tags directly in',
    metaDocsFullName: 'DenizenM Meta Documentation',
    metaDocsTitle: 'DenizenM Meta Documentation',
    onThisPage: 'On This Page',
    previous: 'Previous',
    next: 'Next',
    minRead: (min) => `${min} min read`,
    themeLabel: 'Theme',
    selectTheme: 'Select Theme',
    themeBlack: 'Pitch Black',
    themeDark: 'Emerald',
    themeGraphite: 'Graphite',
    themeLight: 'Light',
    metaDocsShort: 'Meta Docs',
    metaShort: 'Meta',
    pagesBadge: (count) => `${count}p`,
    pagesIndexedTitle: (count) => `${count} guide pages indexed`,
    footerSyncedFrom: 'Guides repository:',
    footerSiteLicensePrefix: '© 2026 MiddleXen',
    footerDenizenLicensePrefix: 'Based on Denizen Beginner’s Guide © The Denizen Script Team',
    footerLicenseLabel: 'MIT License',
    footerGuidesRepo: 'GitHub',
    copyLabel: 'Copy',
    copiedLabel: 'Copied',
    tableOfContents: 'Table of Contents',
    backToTop: 'Back to top',
    notFoundBadge: '404 — Not Found',
    notFoundTitle: 'Guide Page Not Found',
    notFoundDescription: 'The guide page you requested does not exist or may have been moved.',
    backHome: 'Back to Guide Home',
    searchGuides: 'Search Guides',
    switchLanguageAria: 'Switch language',
    dscriptLabels: {
      green: 'Good Script',
      blue: 'Needs Changes',
      yellow: 'Imperfect Example',
      red: 'Bad Example — Do Not Use',
      default: 'Denizen Script',
    },
    callouts: {
      NOTE: 'Note',
      TIP: 'Tip',
      IMPORTANT: 'Important',
      WARNING: 'Warning',
      CAUTION: 'Caution',
    },
    additionalGuides: 'Additional Guides',
    morePages: 'More Pages',
    otherPages: 'Other Pages',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Show sidebar',
    navMenuLabel: 'Guide navigation',
    openNavMenu: 'Open navigation menu',
    closeNavMenu: 'Close navigation menu',
    sectionOverview: 'Section overview',
    expandSection: (title) => `Expand ${title}`,
    collapseSection: (title) => `Collapse ${title}`,
    startLearning: 'Start Learning',
    readBackground: 'Background',
    startSection: 'Start section',
    aboutThisGuide: 'About this guide',
    lessonsCount: (count) => (count === 1 ? '1 guide' : `${count} guides`),
    sectionsCount: (count) => (count === 1 ? '1 section' : `${count} sections`),
    pagesCountFull: (count) => (count === 1 ? '1 page' : `${count} pages`),
    minShort: (min) => `~${min} min`,
    chapterLabel: (num) => `Chapter ${num}`,
    inThisSection: 'In this section',
    homeTrackSubtitle: 'Follow the chapters in order and try each script example in-game.',
    specialSectionsSubtitle: 'Troubleshooting, reference guides, and contributing to Denizen.',
    sampleScriptComment: '# Your first task script',
    sampleScriptMessage: 'Hello <player.name>!',
  },
  ru: {
    homeLabel: 'Главная',
    searchPlaceholder: 'Поиск по гайдам...',
    searchAriaLabel: 'Поиск по гайдам',
    searchClear: 'Очистить поиск',
    searching: 'Поиск...',
    noSearchResults: (q) => `Ничего не найдено по запросу «${q}»`,
    layoutCorrectedPrefix: 'Показаны результаты для',
    seeAllResultsCount: (count, q) => `Все результаты (${count}) для «${q}»`,
    seeAllResults: (q) => `Все результаты для «${q}»`,
    searchPageTitle: 'Поиск',
    searchPageHeadingPrefix: 'Поиск по',
    searchPageHeadingAccent: 'гайдам',
    searchPageSubtitle: (pages) => `Поиск по ${pages} страницам руководства, заголовкам и примерам скриптов.`,
    searchPageInputPlaceholder: 'Поиск: task скрипты, флаги, циклы, события, NPC...',
    searchButton: 'Найти',
    foundMatches: (total) => ruPlural(total, 'страница', 'страницы', 'страниц'),
    forQuery: 'по запросу',
    autoConvertedLayout: (raw) => `(раскладка исправлена с «${raw}»)`,
    noMatchingPages: 'Подходящих страниц не найдено.',
    tryMetaHintPrefix: 'Попробуйте сократить запрос или поищите команды и теги в',
    metaDocsFullName: 'документации DenizenM Meta',
    metaDocsTitle: 'Документация DenizenM Meta',
    onThisPage: 'На этой странице',
    previous: 'Назад',
    next: 'Далее',
    minRead: (min) => `${min} мин чтения`,
    themeLabel: 'Тема',
    selectTheme: 'Выбор темы',
    themeBlack: 'Чёрная',
    themeDark: 'Изумруд',
    themeGraphite: 'Графит',
    themeLight: 'Светлая',
    metaDocsShort: 'Meta Docs',
    metaShort: 'Meta',
    pagesBadge: (count) => `${count} стр.`,
    pagesIndexedTitle: (count) => `Проиндексировано страниц: ${count}`,
    footerSyncedFrom: 'Репозиторий гайдов:',
    footerSiteLicensePrefix: '© 2026 MiddleXen',
    footerDenizenLicensePrefix: 'На основе Denizen Beginner’s Guide © The Denizen Script Team',
    footerLicenseLabel: 'Лицензия MIT',
    footerGuidesRepo: 'GitHub',
    copyLabel: 'Копировать',
    copiedLabel: 'Скопировано',
    tableOfContents: 'Содержание',
    backToTop: 'Наверх',
    notFoundBadge: '404 — Не найдено',
    notFoundTitle: 'Страница не найдена',
    notFoundDescription: 'Запрошенная страница гайда не существует или была перемещена.',
    backHome: 'На главную',
    searchGuides: 'Поиск по гайдам',
    switchLanguageAria: 'Переключить язык',
    dscriptLabels: {
      green: 'Рабочий скрипт',
      blue: 'Нужно дополнить',
      yellow: 'Неидеальный пример',
      red: 'Плохой пример',
      default: 'Denizen Script',
    },
    callouts: {
      NOTE: 'Примечание',
      TIP: 'Совет',
      IMPORTANT: 'Важно',
      WARNING: 'Внимание',
      CAUTION: 'Осторожно',
    },
    additionalGuides: 'Дополнительные гайды',
    morePages: 'Другие страницы',
    otherPages: 'Прочее',
    collapseSidebar: 'Свернуть панель',
    expandSidebar: 'Показать панель',
    navMenuLabel: 'Навигация по руководству',
    openNavMenu: 'Открыть меню навигации',
    closeNavMenu: 'Закрыть меню навигации',
    sectionOverview: 'Обзор раздела',
    expandSection: (title) => `Раскрыть «${title}»`,
    collapseSection: (title) => `Свернуть «${title}»`,
    startLearning: 'Начать обучение',
    readBackground: 'Общие сведения',
    startSection: 'Начать раздел',
    aboutThisGuide: 'О руководстве',
    lessonsCount: (count) => `${count} ${ruPlural(count, 'гайд', 'гайда', 'гайдов')}`,
    sectionsCount: (count) => `${count} ${ruPlural(count, 'раздел', 'раздела', 'разделов')}`,
    pagesCountFull: (count) => `${count} ${ruPlural(count, 'страница', 'страницы', 'страниц')}`,
    minShort: (min) => `~${min} мин`,
    chapterLabel: (num) => `Глава ${num}`,
    inThisSection: 'Содержание раздела',
    homeTrackSubtitle: 'Проходите главы по порядку и пробуйте примеры скриптов на практике.',
    specialSectionsSubtitle: 'Решение проблем, смежные темы и участие в разработке Denizen.',
    sampleScriptComment: '# Ваш первый task-скрипт',
    sampleScriptMessage: 'Привет, <player.name>!',
  },
};

export function getUiStrings(locale: GuideLocale): GuideUiStrings {
  return UI_STRINGS[locale];
}
