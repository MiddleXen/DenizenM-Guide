import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  META_URL_MIDDLEXEN,
  META_URL_VERCEL,
  resolveDefaultMetaUrl,
  resolveMetaUrlForHost,
  rewriteMetaHref,
  rewriteMetaHrefForHost,
} from '../src/lib/companion-url';
import { DEFAULT_GUIDE_CONFIG, loadGuideIndexFromDir } from '../src/lib/guide-loader';
import {
  buildHomeOverviewGroups,
  buildSectionOverview,
  cleanOverviewDescription,
  computeSpecialSectionSpans,
} from '../src/lib/guide-overview';
import { getAssetsDir, getContentDir, readAssetsManifest } from '../src/lib/guide-store';
import { getLocaleFromPathname, getUiStrings, localizeHref, stripLocalePrefix } from '../src/lib/i18n';
import {
  parseMarkdownDocument,
  resolveMarkdownHref,
  resolveMarkdownImageSrc,
  stripToctreeHtml,
} from '../src/lib/markdown';
import { pickSelectedSearchResult, searchGuides, stepSearchHighlight } from '../src/lib/search';
import { decodeHashId, pickActiveHeadingId } from '../src/lib/toc-scrollspy';
import {
  normalizeGuideSlug,
  ownGet,
  safeResolveInside,
  slugToHref,
  slugifyHeading,
  stripInlineMarkdown,
} from '../src/lib/util';
import {
  _resetVercelHookStateForTests,
  ANY_DEPLOY_COOLDOWN_MS,
  buildSourceStateKey,
  isValidHttpsUrl,
  retryPendingVercelDeploy,
  triggerVercelDeployHook,
} from '../src/lib/vercel-deploy-hook';

test('parseMarkdownDocument handles frontmatter, dscript variants, callouts, localization, and XSS safety', () => {
  const md = `---
title: Custom Server Guide
description: Bosses & Economy
badge: Server
order: 5
---

# Ignored Duplicate H1

## Getting Started

Normal text with <span class="parens">(unclosed parenthetical and \`<player.name>\`

Unescaped <player> tag and <script>alert("xss")</script> and [bad](javascript:alert(1)) and <a href="javascript:alert(2)">rawbad</a>.

> [!TIP]
> Use flags instead of global lists!

\`\`\`dscript_green
my_task:
    type: task
    script:
    - narrate "Hello <player.name>!"
\`\`\`

\`\`\`dscript_red
bad_task:
    type: tusk
\`\`\`

See [Meta Run Doc](https://meta.denizenscript.com/Docs/Commands/run).
`;

  const parsed = parseMarkdownDocument(md, 'guides/server/custom.md', DEFAULT_GUIDE_CONFIG);

  assert.equal(parsed.title, 'Custom Server Guide');
  assert.equal(parsed.description, 'Bosses & Economy');
  assert.equal(parsed.frontmatter.badge, 'Server');
  assert.equal(parsed.frontmatter.order, 5);

  // Unclosed parens span is auto-closed
  assert.match(parsed.htmlWithPlaceholders, /<span class="parens">.*<\/span>/);

  // XSS script & javascript: links (both markdown and raw HTML) neutralized
  assert.doesNotMatch(parsed.htmlWithPlaceholders, /<script>/i);
  assert.match(parsed.htmlWithPlaceholders, /&lt;script&gt;alert/);
  assert.doesNotMatch(parsed.htmlWithPlaceholders, /href\s*=\s*["']?\s*javascript:/i);

  // Literal <player> tag outside backticks is escaped cleanly
  assert.match(parsed.htmlWithPlaceholders, /&lt;player&gt;/);

  // Callout rendered
  assert.match(parsed.htmlWithPlaceholders, /guide-callout callout-tip/);
  assert.match(parsed.htmlWithPlaceholders, /Use flags instead of global lists!/);

  // Color-coded dscript blocks rendered with authentic highlighter classes + copy buttons
  assert.match(parsed.htmlWithPlaceholders, /guide-code--green/);
  assert.match(parsed.htmlWithPlaceholders, /guide-code--red/);
  assert.match(parsed.htmlWithPlaceholders, /script_command/);
  assert.match(parsed.htmlWithPlaceholders, /script_tag/);
  assert.match(parsed.htmlWithPlaceholders, /pre-copy-btn/);

  // Meta URL rewritten to DenizenM Meta
  assert.match(parsed.htmlWithPlaceholders, /https:\/\/denizenm-meta\.middlexen\.dev\/Docs\/Commands\/run/);
  assert.doesNotMatch(parsed.htmlWithPlaceholders, /meta\.denizenscript\.com/);

  // Russian locale localizes badges, callouts, and copy labels
  const parsedRu = parseMarkdownDocument(md, 'guides/server/custom.md', DEFAULT_GUIDE_CONFIG, { locale: 'ru' });
  assert.match(parsedRu.htmlWithPlaceholders, /Рабочий скрипт/);
  assert.match(parsedRu.htmlWithPlaceholders, /Плохой пример/);
  assert.match(parsedRu.htmlWithPlaceholders, /Совет/);
  assert.match(parsedRu.htmlWithPlaceholders, /Копировать/);
});

test('slugifyHeading handles Cyrillic, Sphinx apostrophes, punctuation, and deduplication', () => {
  const used = new Set<string>();
  assert.equal(slugifyHeading('Настройка сервера!', used), 'настройка-сервера');
  assert.equal(slugifyHeading('Настройка сервера!', used), 'настройка-сервера-2');
  assert.equal(slugifyHeading('Your First Task Script', used), 'your-first-task-script');
  assert.equal(slugifyHeading("Don't Trust Players", used), 'don-t-trust-players');
  assert.equal(slugifyHeading('What can it be used for?', used), 'what-can-it-be-used-for');
  assert.equal(slugifyHeading('!!!', used), 'section');
});

test('markdown parser blocks multi-tag XSS, control-char URL bypasses, duplicate H5 mismatches, and empty callout paragraphs', () => {
  const xssVectors = [
    '<script>alert(1)</script><a href="https://example.com">link</a>',
    '<p><svg onload="alert(1)"></svg><a href="https://a.com">x</a></p>',
    '<img src=x onerror=alert(1)><a href="https://example.com">link</a>',
    '<a href="https://example.com" onclick="alert(1)">click</a>',
    '<a href="javascript:alert(1)" onmouseover="alert(2)">hover</a>',
    '<a href="//evil.com/phish">proto</a>',
    '[tab](java\tscript:alert(1))',
  ];

  for (const vec of xssVectors) {
    const res = parseMarkdownDocument(vec, 'guides/test/xss.md', DEFAULT_GUIDE_CONFIG);
    const html = res.htmlWithPlaceholders;
    for (const m of html.matchAll(/<[^>]*>/g)) {
      const tag = m[0];
      assert.doesNotMatch(
        tag,
        /^<(?:script|svg|img|iframe|object|embed)\b|\bon[a-z]+\s*=|href\s*=\s*["']?(?:javascript:|\/\/)/i,
        `Dangerous real HTML tag emitted for ${vec}: ${tag}`
      );
    }
  }

  // H5 duplicate heading anchor must match deduplicated heading id
  const h5 = parseMarkdownDocument('## Foo\n\n##### Foo\n', 'guides/test/h5.md', DEFAULT_GUIDE_CONFIG);
  assert.match(h5.htmlWithPlaceholders, /<h5 id="foo-2"[^>]*>Foo<a class="guide-headerlink" href="#foo-2"/);

  // Blank line after callout tag must not produce an empty <p></p>
  const callout = parseMarkdownDocument('> [!WARNING]\n>\n> Important detail.', 'guides/test/c.md', DEFAULT_GUIDE_CONFIG);
  assert.doesNotMatch(callout.htmlWithPlaceholders, /<p><\/p>/);
  assert.match(callout.htmlWithPlaceholders, /Important detail\./);

  // Shell code blocks must not mis-highlight URLs as YAML keys
  const sh = parseMarkdownDocument('```bash\ncurl https://example.com --silent\n```', 'guides/test/sh.md', DEFAULT_GUIDE_CONFIG);
  assert.doesNotMatch(sh.htmlWithPlaceholders, /<span class="script_key">https<\/span>/);
  assert.match(sh.htmlWithPlaceholders, /<span class="script_key"> --silent<\/span>/);
});

test('resolveMarkdownHref and image fallback resolve EN/RU links, images, and reject unsafe schemes', () => {
  const r1 = resolveMarkdownHref('flags', 'guides/basics/if-command.md', DEFAULT_GUIDE_CONFIG);
  assert.deepEqual(r1, { href: '/guides/basics/flags', external: false });

  const r2 = resolveMarkdownHref('/guides/first-steps/index', 'index.md', DEFAULT_GUIDE_CONFIG);
  assert.deepEqual(r2, { href: '/guides/first-steps', external: false });

  const r3 = resolveMarkdownHref('images/thediscord.png', 'guides/first-steps/problem-solving.md', DEFAULT_GUIDE_CONFIG);
  assert.deepEqual(r3, { href: '/guide-assets/guides/first-steps/images/thediscord.png', external: false });

  const r4 = resolveMarkdownHref('javascript:alert(1)', 'index.md', DEFAULT_GUIDE_CONFIG);
  assert.deepEqual(r4, { href: '#', external: false });

  const r5 = resolveMarkdownHref('../../../etc/passwd', 'guides/basics/flags.md', DEFAULT_GUIDE_CONFIG);
  assert.deepEqual(r5, { href: '#', external: false });

  // Russian locale links prefix /ru without double-prefixing
  const ru1 = resolveMarkdownHref('flags', 'guides/basics/if-command.md', DEFAULT_GUIDE_CONFIG, { locale: 'ru' });
  assert.deepEqual(ru1, { href: '/ru/guides/basics/flags', external: false });

  const ru2 = resolveMarkdownHref('/ru/guides/first-steps/index', 'index.md', DEFAULT_GUIDE_CONFIG, { locale: 'ru' });
  assert.deepEqual(ru2, { href: '/ru/guides/first-steps', external: false });

  // Russian image falls back to shared asset unless localized override exists
  const imgFallback = resolveMarkdownImageSrc('images/demo.png', 'guides/first-steps/task-script.md', {
    locale: 'ru',
    assetExists: () => false,
  });
  assert.equal(imgFallback, '/guide-assets/guides/first-steps/images/demo.png');

  const imgLocalized = resolveMarkdownImageSrc('images/demo.png', 'guides/first-steps/task-script.md', {
    locale: 'ru',
    assetExists: (rel) => rel === 'ru/guides/first-steps/images/demo.png',
  });
  assert.equal(imgLocalized, '/guide-assets/ru/guides/first-steps/images/demo.png');

  // Cache-busting ?v=<commit> appends cleanly to both <img> and linked image hrefs (preserving #hash)
  const imgVersioned = resolveMarkdownImageSrc('images/demo.png', 'guides/first-steps/task-script.md', {
    locale: 'ru',
    assetExists: () => false,
    assetVersion: '94744cb',
  });
  assert.equal(imgVersioned, '/guide-assets/guides/first-steps/images/demo.png?v=94744cb');

  const hrefVersioned = resolveMarkdownHref('images/thediscord.png#zoom', 'guides/first-steps/problem-solving.md', DEFAULT_GUIDE_CONFIG, {
    assetVersion: '94744cb',
  });
  assert.deepEqual(hrefVersioned, {
    href: '/guide-assets/guides/first-steps/images/thediscord.png?v=94744cb#zoom',
    external: false,
  });

  // Invalid characters in assetVersion are safely ignored
  const imgUnsafeVer = resolveMarkdownImageSrc('images/demo.png', 'guides/first-steps/task-script.md', {
    assetVersion: 'bad/ver?x=1',
  });
  assert.equal(imgUnsafeVer, '/guide-assets/guides/first-steps/images/demo.png');

  // assetManifest mode resolves localized overrides & EN fallback without touching disk assetsDir (Vercel serverless path)
  const manifestTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'denizenm-guide-manifest-'));
  try {
    fs.mkdirSync(path.join(manifestTmp, 'ru', 'guides'), { recursive: true });
    fs.mkdirSync(path.join(manifestTmp, 'guides'), { recursive: true });
    fs.writeFileSync(path.join(manifestTmp, 'index.md'), '# Home\n\n![img](guides/a.png)\n');
    fs.writeFileSync(path.join(manifestTmp, 'ru', 'index.md'), '# Главная\n\n![img1](guides/a.png)\n![img2](guides/b.png)\n');
    const manifestIndex = loadGuideIndexFromDir(manifestTmp, {
      repo: 'test/repo',
      branch: 'main',
      commit: '94744cb1234567890abcdef1234567890abcdef1',
      assetsDir: null,
      assetManifest: new Set(['guides/a.png', 'guides/b.png', 'ru/guides/b.png']),
    });
    const ruHome = ownGet(manifestIndex.byLocale.ru.pagesBySlug, '');
    assert.ok(ruHome);
    assert.match(ruHome.html, /src="\/guide-assets\/guides\/a\.png\?v=94744cb"/);
    assert.match(ruHome.html, /src="\/guide-assets\/ru\/guides\/b\.png\?v=94744cb"/);
  } finally {
    fs.rmSync(manifestTmp, { recursive: true, force: true });
  }
});

test('i18n and vercel deploy hook helpers handle edge cases cleanly', () => {
  assert.equal(getLocaleFromPathname('/'), 'en');
  assert.equal(getLocaleFromPathname('/guides/basics'), 'en');
  assert.equal(getLocaleFromPathname('/ru'), 'ru');
  assert.equal(getLocaleFromPathname('/ru/guides/basics'), 'ru');
  assert.equal(getLocaleFromPathname('/rules'), 'en');

  assert.deepEqual(stripLocalePrefix('/ru'), { locale: 'ru', restPath: '/' });
  assert.deepEqual(stripLocalePrefix('/ru/guides/basics/flags'), { locale: 'ru', restPath: '/guides/basics/flags' });
  assert.deepEqual(stripLocalePrefix('/guides/basics/flags'), { locale: 'en', restPath: '/guides/basics/flags' });

  assert.equal(localizeHref('/', 'ru'), '/ru');
  assert.equal(localizeHref('/guides/basics', 'ru'), '/ru/guides/basics');
  assert.equal(localizeHref('/ru/guides/basics', 'ru'), '/ru/guides/basics');
  assert.equal(localizeHref('/guides/basics', 'en'), '/guides/basics');

  const ruUi = getUiStrings('ru');
  assert.equal(ruUi.foundMatches(1), 'страница');
  assert.equal(ruUi.foundMatches(2), 'страницы');
  assert.equal(ruUi.foundMatches(5), 'страниц');
  assert.equal(ruUi.foundMatches(11), 'страниц');
  assert.equal(ruUi.foundMatches(21), 'страница');

  assert.equal(isValidHttpsUrl('https://api.vercel.com/v1/integrations/deploy/abc'), true);
  assert.equal(isValidHttpsUrl('http://api.vercel.com/v1/integrations/deploy/abc'), false);
  assert.equal(isValidHttpsUrl('not-a-url'), false);
  assert.equal(buildSourceStateKey('MiddleXen/DenizenM-Guide-Content', 'abcdef1234'), 'MiddleXen/DenizenM-Guide-Content@abcdef1234');
});

test('security helpers guard against path traversal and prototype pollution', () => {
  assert.equal(safeResolveInside('/tmp/safe-root', 'guides/a.md'), '/tmp/safe-root/guides/a.md');
  assert.equal(safeResolveInside('/tmp/safe-root', '../safe-root-evil/a.md'), null);
  assert.equal(safeResolveInside('/tmp/safe-root', '../../etc/passwd'), null);

  const rec: Record<string, number> = { ok: 1 };
  assert.equal(ownGet(rec, 'ok'), 1);
  assert.equal(ownGet(rec, 'constructor'), undefined);
  assert.equal(ownGet(rec, '__proto__'), undefined);
  assert.equal(ownGet(rec, 'toString'), undefined);
});

test('full synced EN + RU guide corpus loads with zero broken links, assets, or prev/next gaps', () => {
  const contentDir = getContentDir();
  const assetsDir = getAssetsDir();
  const assetManifest = readAssetsManifest();
  assert.ok(fs.existsSync(path.join(contentDir, 'index.md')), 'synced index.md must exist');
  assert.ok(fs.existsSync(path.join(contentDir, 'ru', 'index.md')), 'synced ru/index.md must exist');

  const testCommit = '94744cb000000000000000000000000000000000';
  const index = loadGuideIndexFromDir(contentDir, {
    repo: 'MiddleXen/DenizenM-Guide-Content',
    branch: 'main',
    commit: testCommit,
    assetsDir: assetManifest ? null : assetsDir,
    assetManifest,
  });

  assert.deepEqual(index.locales, ['en', 'ru']);
  assert.deepEqual(index.byLocale.ru.orderedSlugs, index.byLocale.en.orderedSlugs, 'EN and RU must have identical ordered slugs');

  for (const slug of index.byLocale.en.orderedSlugs) {
    const enPage = ownGet(index.byLocale.en.pagesBySlug, slug);
    const ruPage = ownGet(index.byLocale.ru.pagesBySlug, slug);
    assert.ok(enPage && ruPage, `Missing EN/RU pair for ${slug}`);
    assert.equal(
      ruPage.headings.length,
      enPage.headings.length,
      `Heading count mismatch on ${slug}: EN=${enPage.headings.length} RU=${ruPage.headings.length}`
    );
    const enImgs = (enPage.html.match(/<img\s/g) || []).length;
    const ruImgs = (ruPage.html.match(/<img\s/g) || []).length;
    assert.equal(ruImgs, enImgs, `Image count mismatch on ${slug}: EN=${enImgs} RU=${ruImgs}`);
    const enCodeBlocks = (enPage.html.match(/class="pre-wrap\b/g) || []).length;
    const ruCodeBlocks = (ruPage.html.match(/class="pre-wrap\b/g) || []).length;
    assert.ok(
      ruCodeBlocks >= enCodeBlocks,
      `Missing code blocks on ${slug}: EN=${enCodeBlocks} RU=${ruCodeBlocks}`
    );
    const enDscriptBlocks = (enPage.html.match(/guide-code--/g) || []).length;
    const ruDscriptBlocks = (ruPage.html.match(/guide-code--/g) || []).length;
    assert.equal(
      ruDscriptBlocks,
      enDscriptBlocks,
      `DenizenScript block count mismatch on ${slug}: EN=${enDscriptBlocks} RU=${ruDscriptBlocks}`
    );
  }

  for (const locale of ['en', 'ru'] as const) {
    const loc = index.byLocale[locale];
    assert.equal(loc.totalPages, 58, `${locale} totalPages must be 58`);
    assert.equal(loc.totalSections, 11, `${locale} totalSections must be 11`);
    assert.equal(loc.navGroups.length, 2, `${locale} navGroups must have 2 groups`);
    assert.equal(loc.navGroups[0].sections.length, 7);
    assert.equal(loc.navGroups[1].sections.length, 4);

    const home = ownGet(loc.pagesBySlug, '');
    assert.ok(home);
    assert.equal(home.prev, null);
    assert.equal(home.next?.slug, 'guides/background');

    for (let i = 0; i < loc.orderedSlugs.length; i++) {
      const slug = loc.orderedSlugs[i];
      const page = ownGet(loc.pagesBySlug, slug);
      assert.ok(page, `Missing ${locale} page for ordered slug: ${slug}`);

      if (i > 0) {
        assert.equal(page.prev?.slug, loc.orderedSlugs[i - 1], `Bad prev pointer on ${locale}:${slug}`);
      } else {
        assert.equal(page.prev, null);
      }
      if (i + 1 < loc.orderedSlugs.length) {
        assert.equal(page.next?.slug, loc.orderedSlugs[i + 1], `Bad next pointer on ${locale}:${slug}`);
      } else {
        assert.equal(page.next, null);
      }

      assert.equal(page.html.includes('<!--TOCTREE:'), false, `Unexpanded toctree on ${locale}:${slug}`);
      assert.equal(page.html.includes('<!--LOCAL_TOC-->'), false, `Unexpanded local TOC on ${locale}:${slug}`);

      const pageIds: Set<string> = new Set(Array.from(page.html.matchAll(/id="([^"]+)"/g), (x) => x[1]));

      for (const m of page.html.matchAll(/href="([^"]+)"/g)) {
        const href = m[1];
        if (href.startsWith('/guide-assets/')) {
          const withoutHash = href.slice('/guide-assets/'.length).split('#')[0];
          const [rawRel, rawQuery] = withoutHash.split('?');
          assert.equal(rawQuery, 'v=94744cb', `Missing asset version query on linked asset ${href} on ${locale}:${slug}`);
          const rel = decodeURIComponent(rawRel);
          assert.ok(fs.existsSync(path.join(assetsDir, rel)), `Missing linked asset ${rel} on ${locale}:${slug}`);
        } else if (href.startsWith('#') && href.length > 1) {
          const hash = decodeURIComponent(href.slice(1));
          assert.ok(pageIds.has(hash), `Broken same-page anchor ${href} on ${locale}:${slug}`);
        } else if (href.startsWith('/') && !href.startsWith('//')) {
          const [pathOnly, rawHash] = href.split('#');
          const { locale: targetLocale, restPath } = stripLocalePrefix(pathOnly);
          const target = normalizeGuideSlug(restPath);
          const targetPage = ownGet(index.byLocale[targetLocale].pagesBySlug, target);
          assert.ok(targetPage, `Broken internal link ${href} on ${locale}:${slug}`);
          if (rawHash) {
            const hash = decodeURIComponent(rawHash);
            const targetIds: Set<string> = new Set(Array.from(targetPage.html.matchAll(/id="([^"]+)"/g), (x) => x[1]));
            assert.ok(targetIds.has(hash), `Broken cross-page anchor ${href} on ${locale}:${slug}`);
          }
        }
      }

      for (const m of page.html.matchAll(/src="([^"]+)"/g)) {
        const src = m[1];
        if (src.startsWith('/guide-assets/')) {
          const [rawRel, rawQuery] = src.slice('/guide-assets/'.length).split('?');
          assert.equal(rawQuery, 'v=94744cb', `Missing asset version query on image ${src} on ${locale}:${slug}`);
          const rel = decodeURIComponent(rawRel);
          assert.ok(fs.existsSync(path.join(assetsDir, rel)), `Missing image ${rel} on ${locale}:${slug}`);
        }
      }
    }
  }
});

test('searchGuides handles English, Russian, bidirectional layout fallback, empty queries, and Cyrillic guides', () => {
  const contentDir = getContentDir();
  const index = loadGuideIndexFromDir(contentDir, {
    repo: 'MiddleXen/DenizenM-Guide-Content',
    branch: 'main',
    commit: null,
    assetsDir: getAssetsDir(),
  });

  // Empty query
  const empty = searchGuides(index, '   ', 25, 'en');
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.results, []);

  // English query
  const taskRes = searchGuides(index, 'task script', 10, 'en');
  assert.ok(taskRes.total > 0);
  assert.equal(taskRes.layoutCorrected, false);
  assert.equal(taskRes.results[0].slug, 'guides/first-steps/task-script');

  // Russian-layout slip in EN ("адфпы" -> "flags")
  const slipRes = searchGuides(index, 'адфпы', 10, 'en');
  assert.ok(slipRes.total > 0);
  assert.equal(slipRes.layoutCorrected, true);
  assert.equal(slipRes.effectiveQuery, 'flags');
  assert.equal(slipRes.results[0].slug, 'guides/basics/flags');

  // Native Russian search against RU locale
  const ruFlags = searchGuides(index, 'флаги', 10, 'ru');
  assert.ok(ruFlags.total > 0);
  assert.equal(ruFlags.layoutCorrected, false);
  assert.equal(ruFlags.results[0].href, '/ru/guides/basics/flags');

  // Latin->Russian layout slip against RU locale ("akfub" -> "флаги")
  const ruSlipBuiltIn = searchGuides(index, 'akfub', 10, 'ru');
  assert.ok(ruSlipBuiltIn.total > 0);
  assert.equal(ruSlipBuiltIn.layoutCorrected, true);
  assert.equal(ruSlipBuiltIn.effectiveQuery, 'флаги');
  assert.equal(ruSlipBuiltIn.results[0].href, '/ru/guides/basics/flags');

  // Real total count must not be clamped to limit, and high limit=100 returns all matches without dead-end truncation
  const limited = searchGuides(index, 'script', 3, 'en');
  assert.equal(limited.results.length, 3);
  assert.ok(limited.total > 3, `Expected total > 3 for 'script', got ${limited.total}`);

  const allEnScripts = searchGuides(index, 'script', 100, 'en');
  assert.equal(allEnScripts.results.length, allEnScripts.total);
  assert.ok(allEnScripts.total > 30, `Expected >30 matches for 'script', got ${allEnScripts.total}`);

  const allRuScripts = searchGuides(index, 'скрипт', 100, 'ru');
  assert.equal(allRuScripts.results.length, allRuScripts.total);
  assert.ok(allRuScripts.total > 30, `Expected >30 matches for 'скрипт', got ${allRuScripts.total}`);

  // Sidebar search selection & keyboard stepping helpers guard against stale results & out-of-bounds activeIndex
  const sampleItems = ['first', 'second', 'third'];
  assert.equal(pickSelectedSearchResult(sampleItems, -1, false), 'first');
  assert.equal(pickSelectedSearchResult(sampleItems, 1, false), 'second');
  assert.equal(pickSelectedSearchResult(sampleItems, 5, false), 'first'); // out-of-bounds after locale switch falls back to top match
  assert.equal(pickSelectedSearchResult(sampleItems, 0, true), null); // stale results never trigger navigation
  assert.equal(pickSelectedSearchResult([], 0, false), null);

  assert.equal(stepSearchHighlight(-1, 'next', 3, false), 0);
  assert.equal(stepSearchHighlight(0, 'next', 3, false), 1);
  assert.equal(stepSearchHighlight(2, 'next', 3, false), 2);
  assert.equal(stepSearchHighlight(2, 'prev', 3, false), 1);
  assert.equal(stepSearchHighlight(0, 'prev', 3, false), -1);
  assert.equal(stepSearchHighlight(-1, 'prev', 3, false), -1);
  assert.equal(stepSearchHighlight(5, 'prev', 2, false), 1); // out-of-bounds clamps cleanly
  assert.equal(stepSearchHighlight(1, 'next', 3, true), -1); // stale results reset highlight
  assert.equal(stepSearchHighlight(0, 'next', 0, false), -1);

  // Auto-discovery + nested subsections + hidden pages + orphan pages + Cyrillic slugs & layout fallback
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'denizenm-guide-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'guides', 'server', 'economy'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'custom'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'index.md'),
      '# Гайд сервера\n\nДобро пожаловать!\n\n``` toctree::\n    guides/server/index\n```\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'index.md'),
      '---\ntitle: Механики сервера\n---\n\nОписание раздела.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'боссы.md'),
      '---\ntitle: Кастомные боссы\norder: 1\n---\n\nКак призвать босса на арене.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'economy', 'index.md'),
      '# Экономика\n\nСистема валюты.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'economy', 'shops.md'),
      '# Магазины\n\nТорговля.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'secret-draft.md'),
      '---\ntitle: Черновик\ndraft: true\n---\n\nСкрытый текст.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'unlisted.md'),
      '---\ntitle: Скрытая страница\nhidden: true\n---\n\n```eval_rst\n.. contents:: Table of Contents\n    :local:\n```\n\n## Раздел 1\n\nПрямой доступ.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'custom', 'rules.md'),
      '# Правила сервера\n\nУважайте игроков.\n'
    );

    const customIndex = loadGuideIndexFromDir(tmpDir, { repo: 'test/repo', branch: 'main', commit: null, assetsDir: tmpDir });
    assert.equal(customIndex.totalPages, 6);
    assert.equal(ownGet(customIndex.pagesBySlug, 'guides/server/secret-draft'), undefined);

    const seenNav = new Set<string>();
    for (const g of customIndex.navGroups) {
      for (const s of g.sections) {
        if (s.href) {
          assert.equal(seenNav.has(s.slug), false, `Duplicate section slug in nav: ${s.slug}`);
          seenNav.add(s.slug);
        }
        for (const it of s.items) {
          assert.equal(seenNav.has(it.slug), false, `Duplicate item slug in nav: ${it.slug}`);
          seenNav.add(it.slug);
        }
      }
    }

    const hiddenPage = ownGet(customIndex.pagesBySlug, 'guides/server/unlisted');
    assert.ok(hiddenPage);
    assert.equal(hiddenPage.html.includes('<!--LOCAL_TOC-->'), false);
    assert.doesNotMatch(hiddenPage.html, /guide-local-toc/);
    assert.equal(hiddenPage.headings.length, 1);
    assert.equal(hiddenPage.headings[0].text, 'Раздел 1');
    assert.equal(hiddenPage.breadcrumbs.length, 3);

    const bossPage = ownGet(customIndex.pagesBySlug, 'guides/server/боссы');
    assert.ok(bossPage);
    assert.equal(bossPage.href, slugToHref('guides/server/боссы'));
    assert.match(bossPage.href, /^\/guides\/server\/%[0-9A-F]{2}/);

    const ruRes = searchGuides(customIndex, 'боссы');
    assert.equal(ruRes.layoutCorrected, false);
    assert.equal(ruRes.total, 1);
    assert.equal(ruRes.results[0].slug, 'guides/server/боссы');

    const ruSlip = searchGuides(customIndex, ',jccs');
    assert.equal(ruSlip.layoutCorrected, true);
    assert.equal(ruSlip.effectiveQuery, 'боссы');
    assert.equal(ruSlip.total, 1);
    assert.equal(ruSlip.results[0].slug, 'guides/server/боссы');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('companion-url resolves and rewrites Meta links between Vercel and MiddleXen domains', () => {
  assert.equal(resolveMetaUrlForHost('denizenm-guide.vercel.app'), META_URL_VERCEL);
  assert.equal(resolveMetaUrlForHost('denizenm-guide-git-main.vercel.app'), META_URL_VERCEL);
  assert.equal(resolveMetaUrlForHost('denizenm-guide.middlexen.dev'), META_URL_MIDDLEXEN);
  assert.equal(resolveMetaUrlForHost('DENIZENM-GUIDE.MIDDLEXEN.DEV:443'), META_URL_MIDDLEXEN);
  assert.equal(resolveMetaUrlForHost('localhost', META_URL_MIDDLEXEN), META_URL_MIDDLEXEN);
  assert.equal(resolveMetaUrlForHost('evil-vercel.app', META_URL_MIDDLEXEN), META_URL_MIDDLEXEN);

  assert.equal(
    rewriteMetaHrefForHost('https://denizenm-meta.middlexen.dev/Docs/Commands/if?a=1#top', 'denizenm-guide.vercel.app'),
    'https://denizenm-meta.vercel.app/Docs/Commands/if?a=1#top'
  );
  assert.equal(
    rewriteMetaHrefForHost('https://denizenm-meta.vercel.app/Docs/Tags', 'denizenm-guide.middlexen.dev'),
    'https://denizenm-meta.middlexen.dev/Docs/Tags'
  );
  assert.equal(
    rewriteMetaHrefForHost('https://meta.denizenscript.com/Docs/Commands/run', 'denizenm-guide.vercel.app'),
    'https://denizenm-meta.vercel.app/Docs/Commands/run'
  );
  assert.equal(rewriteMetaHref('https://github.com/MiddleXen/DenizenM-Guide', META_URL_VERCEL), null);
  assert.equal(rewriteMetaHref('https://denizenm-meta.middlexen.dev.evil.com/Docs', META_URL_VERCEL), null);

  // Build-time env detection
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
  const prevMeta = process.env.NEXT_PUBLIC_META_URL;
  const prevVercel = process.env.VERCEL;
  const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_META_URL;
    process.env.VERCEL = '1';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'denizenm-guide.vercel.app';
    assert.equal(resolveDefaultMetaUrl('https://denizenm-meta.middlexen.dev'), META_URL_VERCEL);

    delete process.env.VERCEL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    process.env.NEXT_PUBLIC_SITE_URL = 'https://denizenm-guide.middlexen.dev';
    assert.equal(resolveDefaultMetaUrl('https://denizenm-meta.vercel.app'), META_URL_MIDDLEXEN);
  } finally {
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSite;
    if (prevMeta === undefined) delete process.env.NEXT_PUBLIC_META_URL;
    else process.env.NEXT_PUBLIC_META_URL = prevMeta;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevVercelProd === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
  }
});

test('toc-scrollspy decodes hashes and picks active heading across scroll positions', () => {
  assert.equal(decodeHashId(''), '');
  assert.equal(decodeHashId('#'), '');
  assert.equal(decodeHashId('#getting-started'), 'getting-started');
  assert.equal(decodeHashId('#%D1%81%D0%B8%D0%BD%D1%82%D0%B0%D0%BA%D1%81%D0%B8%D1%81'), 'синтаксис');
  assert.equal(decodeHashId('#%E0%A4%A'), '%E0%A4%A');

  assert.equal(
    pickActiveHeadingId([], { scrollY: 0, innerHeight: 800, scrollHeight: 2000 }),
    ''
  );

  const headings = [
    { id: 'intro', top: 160 },
    { id: 'operators', top: 520 },
    { id: 'examples', top: 1120 },
  ];

  // Top of page highlights first heading even on short pages where scrollHeight <= innerHeight
  assert.equal(
    pickActiveHeadingId(headings, { scrollY: 0, innerHeight: 900, scrollHeight: 850 }),
    'intro'
  );
  assert.equal(
    pickActiveHeadingId(headings, { scrollY: 8, innerHeight: 800, scrollHeight: 2400 }),
    'intro'
  );

  // Scrolled into middle section: last heading with top <= activationOffsetPx (116)
  assert.equal(
    pickActiveHeadingId(
      [
        { id: 'intro', top: -400 },
        { id: 'operators', top: 96 },
        { id: 'examples', top: 640 },
      ],
      { scrollY: 560, innerHeight: 800, scrollHeight: 2400 }
    ),
    'operators'
  );

  // Scrolled partway before first heading crosses offset: stays on first heading
  assert.equal(
    pickActiveHeadingId(
      [
        { id: 'intro', top: 140 },
        { id: 'operators', top: 500 },
      ],
      { scrollY: 40, innerHeight: 800, scrollHeight: 2400 }
    ),
    'intro'
  );

  // Barely-scrollable short page (15px overflow): tiny 11px scroll must NOT snap to last heading
  assert.equal(
    pickActiveHeadingId(
      [
        { id: 'intro', top: 150 },
        { id: 'operators', top: 380 },
        { id: 'examples', top: 620 },
      ],
      { scrollY: 11, innerHeight: 900, scrollHeight: 915 }
    ),
    'intro'
  );

  // Scrolled to bottom of a scrollable page (within 2px): highlights final heading even if its top > offset
  assert.equal(
    pickActiveHeadingId(
      [
        { id: 'intro', top: -1200 },
        { id: 'operators', top: -300 },
        { id: 'examples', top: 320 },
      ],
      { scrollY: 1599, innerHeight: 800, scrollHeight: 2400 }
    ),
    'examples'
  );

  // Scrolling up off the bottom (6px away) immediately leaves atBottom and tracks active section
  assert.equal(
    pickActiveHeadingId(
      [
        { id: 'intro', top: -1194 },
        { id: 'operators', top: -294 },
        { id: 'examples', top: 326 },
      ],
      { scrollY: 1594, innerHeight: 800, scrollHeight: 2400 }
    ),
    'operators'
  );
});

test('UI components enforce sidebar title wrapping, disabled code ligatures, keyed RightToc, and clean dual-license footer', () => {
  const sidebarNavSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/SidebarNav.tsx'), 'utf8');
  assert.doesNotMatch(sidebarNavSrc, /\btruncate\b/);
  assert.match(sidebarNavSrc, /whitespace-normal/);
  assert.match(sidebarNavSrc, /wrap-anywhere/);
  assert.doesNotMatch(sidebarNavSrc, /break-words\s+\[overflow-wrap:anywhere\]/);
  assert.match(sidebarNavSrc, /homeHref/);
  assert.match(sidebarNavSrc, /isMobile && hasChildren/);
  assert.match(sidebarNavSrc, /ui\.sectionOverview/);
  assert.match(sidebarNavSrc, /highlightParentExact/);
  assert.match(sidebarNavSrc, /scrollIntoView\(\{\s*block:\s*'center',\s*behavior:\s*'auto'\s*\}\)/);
  assert.doesNotMatch(sidebarNavSrc, /behavior:\s*['"]instant['"]/);

  const rightTocSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/RightToc.tsx'), 'utf8');
  assert.match(rightTocSrc, /wrap-anywhere/);
  assert.doesNotMatch(rightTocSrc, /break-words\s+\[overflow-wrap:anywhere\]/);
  assert.match(rightTocSrc, /e\.metaKey\s*\|\|\s*e\.ctrlKey/);
  assert.match(rightTocSrc, /sticky top-\[5\.25rem\]/);
  assert.match(rightTocSrc, /max-h-\[calc\(100vh-6\.75rem\)\]/);

  const pageViewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/GuidePageView.tsx'), 'utf8');
  assert.match(pageViewSrc, /<RightToc[\s\S]*key=/);
  assert.doesNotMatch(pageViewSrc, /<MetaLink\b/);
  assert.match(pageViewSrc, /<HomeOverview\b/);
  assert.match(pageViewSrc, /<SectionOverview\b/);
  assert.doesNotMatch(pageViewSrc, /DesktopSidebarExpandButton/);
  assert.match(pageViewSrc, /lg:sticky lg:top-0 lg:z-30/);
  assert.match(pageViewSrc, /lg:bg-\[var\(--header-bg\)\]/);
  assert.match(pageViewSrc, /lg:backdrop-blur-md/);
  assert.match(pageViewSrc, /guide-topbar-inner/);
  assert.match(pageViewSrc, /lg:flex-nowrap/);
  assert.match(pageViewSrc, /lg:block lg:truncate/);
  assert.match(pageViewSrc, /xl:max-w-none/);
  assert.match(pageViewSrc, /aria-current=/);
  assert.match(pageViewSrc, /guide-page-container/);

  const homeOverviewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/HomeOverview.tsx'), 'utf8');
  assert.doesNotMatch(homeOverviewSrc, /<MetaLink\b/);
  assert.doesNotMatch(homeOverviewSrc, /\/search|searchGuides/);
  assert.match(homeOverviewSrc, /home-about-guide/);
  assert.match(homeOverviewSrc, /computeSpecialSectionSpans/);
  assert.doesNotMatch(homeOverviewSrc, /sm:grid-cols-2 lg:grid-cols-3/);
  assert.match(homeOverviewSrc, /xl:grid-cols-3/);

  const sectionOverviewSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/SectionOverview.tsx'), 'utf8');
  assert.doesNotMatch(sectionOverviewSrc, /<MetaLink\b/);

  // Dedicated search pages and view are intentionally removed (search lives solely in the sidebar)
  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/app/search/page.tsx')), false);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/app/ru/search/page.tsx')), false);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/components/SearchPageView.tsx')), false);

  const notFoundSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/not-found.tsx'), 'utf8');
  assert.doesNotMatch(notFoundSrc, /\/search|searchGuides|DesktopSidebarExpandButton|<MetaLink\b/);
  assert.match(notFoundSrc, /lg:sticky lg:top-0 lg:z-30/);
  assert.match(notFoundSrc, /guide-topbar-inner/);
  assert.match(notFoundSrc, /<LanguageToggle\b/);
  assert.match(notFoundSrc, /<ThemeDropdown\b/);

  const backToTopSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/BackToTop.tsx'), 'utf8');
  assert.match(backToTopSrc, /\bz-20\b/);
  assert.doesNotMatch(backToTopSrc, /\bz-40\b/);

  const nextConfigSrc = fs.readFileSync(path.join(process.cwd(), 'next.config.mjs'), 'utf8');
  assert.doesNotMatch(nextConfigSrc, /search\.html|destination:\s*['"]\/(?:ru\/)?search['"]/);

  const shellSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/GuideShell.tsx'), 'utf8');
  assert.match(shellSrc, /<MetaLink\b/);
  assert.match(shellSrc, /PanelLeftClose/);
  assert.match(shellSrc, /PanelLeftOpen/);
  assert.match(shellSrc, /data-sidebar-collapsed/);
  assert.match(shellSrc, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(shellSrc, /matchMedia\('\(min-width: 1024px\)'\)/);
  assert.match(shellSrc, /typeof mq\.addEventListener === 'function'/);
  assert.match(shellSrc, /mq\.addListener\(/);
  assert.match(shellSrc, /mq\.removeListener\(/);
  assert.match(shellSrc, /inert=\{desktopCollapsed/);
  assert.match(shellSrc, /guide-sidebar-expand-btn fixed top-2 left-0 z-40/);
  assert.doesNotMatch(shellSrc, /guide-sidebar-expand-btn[^"]*hover:bg-\[var\(--accent-soft\)\]/);
  assert.match(shellSrc, /desktopCollapseBtnRef/);
  assert.match(shellSrc, /desktopExpandBtnRef/);
  assert.match(shellSrc, /e\.detail === 0/);
  assert.match(shellSrc, /guide-main-wrap min-w-0 flex flex-col lg:min-h-screen/);
  assert.doesNotMatch(shellSrc, /fab-bottom|scrolledPastTop|DesktopSidebarExpandButton/);
  assert.match(shellSrc, /handleDrawerTouchStart/);
  assert.doesNotMatch(shellSrc, /<Home\b/);
  assert.doesNotMatch(shellSrc, /truncate flex items-center/);
  assert.doesNotMatch(shellSrc, /\/search|isSearchRoute/);

  const sidebarSearchSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/SidebarSearch.tsx'), 'utf8');
  assert.match(sidebarSearchSrc, /\/api\/search\?/);
  assert.match(sidebarSearchSrc, /limit=100/);
  assert.match(sidebarSearchSrc, /pickSelectedSearchResult/);
  assert.match(sidebarSearchSrc, /stepSearchHighlight/);
  assert.match(sidebarSearchSrc, /enterKeyHint="search"/);
  assert.match(sidebarSearchSrc, /max-h-\[42dvh\]/);
  assert.match(sidebarSearchSrc, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);/);
  assert.doesNotMatch(sidebarSearchSrc, /['"]\/(?:ru\/)?search['"]/);

  const layoutSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
  assert.match(layoutSrc, /denizenm_sidebar_collapsed/);
  assert.doesNotMatch(layoutSrc, /#020303|#141619/);
  assert.match(layoutSrc, /color:\s*'#080a0a'/);

  const footerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/GuideFooter.tsx'), 'utf8');
  assert.doesNotMatch(footerSrc, /\/api\/search|footerSearch|footerSearchApi/);
  assert.match(footerSrc, /<MetaLink\b/);
  assert.match(footerSrc, /Denizen-Beginners-Guide\/blob\/master\/LICENSE\.txt/);
  assert.match(footerSrc, /DenizenM-Guide\/blob\/main\/LICENSE/);

  const cssSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
  assert.match(cssSrc, /--default-mono-font-feature-settings:\s*"liga" 0,\s*"calt" 0/);
  assert.match(cssSrc, /font-variant-ligatures:\s*none/);
  assert.match(cssSrc, /"calt"\s*0/);
  assert.match(cssSrc, /data-sidebar-collapsed="true"/);
  assert.match(cssSrc, /guide-page-container/);
  assert.match(cssSrc, /html\[data-sidebar-collapsed="true"\] \.guide-topbar-inner\s*\{\s*padding-left:\s*clamp\(2\.5rem,\s*3\.5rem \+ 660px - 50%,\s*3\.5rem\)/);
  assert.doesNotMatch(cssSrc, /660px\s*-\s*50vw/);
  assert.match(cssSrc, /\.guide-sidebar-expand-btn:hover[\s\S]*?background-image:\s*linear-gradient\(var\(--accent-soft\),\s*var\(--accent-soft\)\)/);
  assert.match(cssSrc, /html\[data-sidebar-collapsed="true"\] \.guide-sidebar-expand-btn/);
  assert.match(cssSrc, /html\.sidebar-animating:not\(\[data-sidebar-collapsed="true"\]\) \.guide-sidebar-expand-btn/);
  assert.doesNotMatch(cssSrc, /\.guide-sidebar-divider/);
  assert.match(cssSrc, /\.guide-prose :not\(pre\) > code[\s\S]*?overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(cssSrc, /\.guide-local-toc/);
  assert.doesNotMatch(cssSrc, /--bg-page:\s*(?:#020303|#141619)/);
  assert.match(
    cssSrc,
    /html\.theme-black,\s*\.theme-black\s*\{[^}]*--bg-page:\s*#080a0a[^}]*--link-color:\s*#10b981[^}]*--card-bg:\s*#101314[^}]*--sidebar-bg:\s*#0c0f10[^}]*--btn-accent-bg:\s*#059669[^}]*--btn-accent-hover:\s*#10b981[^}]*--header-bg:\s*rgba\(8,\s*10,\s*10,\s*0\.92\)/
  );
  assert.match(cssSrc, /\.theme-dot-black\s*\{[^}]*background-color:\s*#0d1011/);
  assert.match(cssSrc, /html\.theme-black::-webkit-scrollbar-thumb,\s*html\.theme-black\s+::-webkit-scrollbar-thumb/);
  assert.match(cssSrc, /:root:not\(\.dark\)::-webkit-scrollbar-thumb,\s*:root:not\(\.dark\)\s+::-webkit-scrollbar-thumb/);
  assert.match(cssSrc, /html\.dark,\s*\.dark\s*\{[^}]*--bg-page:\s*#06090b/);

  assert.equal(getUiStrings('en').themeBlack, 'Dark');
  assert.equal(getUiStrings('ru').themeBlack, 'Тёмная');
  assert.equal(getUiStrings('en').themeDark, 'Emerald');
  assert.equal(getUiStrings('ru').themeDark, 'Изумруд');
  assert.equal(getUiStrings('en').shownOfMatches(100, 121), 'Showing 100 of 121 pages');
  assert.equal(getUiStrings('ru').shownOfMatches(100, 121), 'Показано 100 из 121');
  assert.ok(getUiStrings('en').searchError.length > 0);
  assert.ok(getUiStrings('ru').searchError.length > 0);
});

test('overview builders, introHtml stripping, clean descriptions, and RU pluralization handle edge cases', () => {
  // stripInlineMarkdown preserves Denizen tags and snake_case identifiers while stripping real HTML & Markdown
  assert.equal(
    stripInlineMarkdown('That `<player.name>` part and `<[a.b]>` with `list.filter_tag` and `list.sort_by_number`'),
    'That <player.name> part and <[a.b]> with list.filter_tag and list.sort_by_number'
  );
  assert.equal(
    stripInlineMarkdown('Теги `<^npc>` и `<^player>` <span class="parens">(note)</span> **bold** _italic_'),
    'Теги <^npc> и <^player> (note) bold italic'
  );

  // stripToctreeHtml removes toctree placeholders, preceding toctree-only headings, and standalone TODO paragraphs
  const stripped = stripToctreeHtml(
    '<p>Intro text.</p>\n<p><strong>TODO: Warning placeholder</strong></p>\n<h2 id="notes">Keep Me</h2>\n<p>Body paragraph.</p>\n<h2 id="contents">Contents:</h2>\n<!--TOCTREE:0-->\n<h2 id="special">Special</h2>\n<!--TOCTREE:1-->\n<p>Closing note.</p>'
  );
  assert.match(stripped, /Intro text\./);
  assert.match(stripped, /Keep Me/);
  assert.match(stripped, /Body paragraph\./);
  assert.match(stripped, /Closing note\./);
  assert.doesNotMatch(stripped, /TODO:/);
  assert.doesNotMatch(stripped, /Contents:/);
  assert.doesNotMatch(stripped, /Special/);
  assert.doesNotMatch(stripped, /<!--TOCTREE:/);

  // Description extraction skips headings and TODO notes (including TODO-only pages without falling back to TODO plainText)
  const mdWithHeading = '# Title\n\n### Heading Text\n\nTODO: internal note.\n\nActual clean summary paragraph here.\n';
  const parsed = parseMarkdownDocument(mdWithHeading, 'guides/test/sample.md', DEFAULT_GUIDE_CONFIG);
  assert.equal(parsed.description, 'Actual clean summary paragraph here.');

  const todoOnly = '# Advanced\n\n**TODO: Warning about learning basics.**\n';
  const parsedTodo = parseMarkdownDocument(todoOnly, 'guides/test/todo.md', DEFAULT_GUIDE_CONFIG);
  assert.equal(parsedTodo.description, '');
  assert.equal(stripToctreeHtml(parsedTodo.htmlWithPlaceholders), '');

  // cleanOverviewDescription filters raw TODO boilerplate
  assert.equal(cleanOverviewDescription('TODO: Write-up here'), '');
  assert.equal(cleanOverviewDescription('Real overview summary.'), 'Real overview summary.');
  assert.equal(cleanOverviewDescription(''), '');

  // computeSpecialSectionSpans prevents single-item sections from becoming lopsided squares and avoids orphan slots
  const mkSec = (count: number) => ({ items: Array.from({ length: count }, (_, i) => i) });
  assert.deepEqual(computeSpecialSectionSpans([]), []);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(1)]), [true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2)]), [true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(0), mkSec(2)]), [true, true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(1), mkSec(2)]), [true, true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(1)]), [true, true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(2)]), [false, false]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(2), mkSec(2)]), [false, false, true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(2), mkSec(1), mkSec(3)]), [false, false, true, true]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(1), mkSec(2), mkSec(2)]), [true, true, false, false]);
  assert.deepEqual(computeSpecialSectionSpans([mkSec(2), mkSec(2), mkSec(2), mkSec(2)]), [false, false, false, false]);

  // RU pluralization for new overview counters
  const ruUi = getUiStrings('ru');
  assert.equal(ruUi.lessonsCount(1), '1 гайд');
  assert.equal(ruUi.lessonsCount(2), '2 гайда');
  assert.equal(ruUi.lessonsCount(5), '5 гайдов');
  assert.equal(ruUi.lessonsCount(12), '12 гайдов');
  assert.equal(ruUi.lessonsCount(21), '21 гайд');
  assert.equal(ruUi.sectionsCount(1), '1 раздел');
  assert.equal(ruUi.sectionsCount(4), '4 раздела');
  assert.equal(ruUi.sectionsCount(11), '11 разделов');
  assert.equal(ruUi.pagesCountFull(58), '58 страниц');

  // Full synced EN + RU overviews cover every section and preserve home introHtml cleanly
  const contentDir = getContentDir();
  const assetsDir = getAssetsDir();
  const assetManifest = readAssetsManifest();
  const index = loadGuideIndexFromDir(contentDir, {
    repo: 'MiddleXen/DenizenM-Guide-Content',
    branch: 'main',
    commit: null,
    assetsDir: assetManifest ? null : assetsDir,
    assetManifest,
  });

  for (const locale of ['en', 'ru'] as const) {
    const loc = index.byLocale[locale];
    const home = ownGet(loc.pagesBySlug, '');
    assert.ok(home);
    assert.ok(home.introHtml.length > 0, `${locale} home introHtml should preserve intro paragraphs`);
    assert.doesNotMatch(home.introHtml, /guide-toctree|<!--TOCTREE:/);

    const groups = buildHomeOverviewGroups(loc);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].sections.length, 7);
    assert.equal(groups[1].sections.length, 4);
    assert.deepEqual(computeSpecialSectionSpans(groups[1].sections), [false, false, true, true]);
    assert.equal(groups[1].sections[2].slug, 'guides/non-denizen');
    assert.equal(groups[1].sections[2].items.length, 1);
    assert.equal(groups[0].sections[0].chapterNumber, 1);
    assert.equal(groups[0].sections[6].chapterNumber, 7);
    assert.equal(groups[1].sections[0].chapterNumber, undefined);

    // Every section index builds a valid overview with non-empty items, zero TODO leaks, and zero mangled backticks
    for (const group of groups) {
      for (const sec of group.sections) {
        const secOverview = buildSectionOverview(loc, sec.slug);
        assert.ok(secOverview, `Missing section overview for ${locale}:${sec.slug}`);
        assert.ok(secOverview.items.length > 0, `Empty items for ${locale}:${sec.slug}`);
        assert.doesNotMatch(secOverview.description, /^TODO\b/i);
        assert.doesNotMatch(secOverview.description, /`/);
        const secPage = ownGet(loc.pagesBySlug, sec.slug);
        assert.ok(secPage);
        assert.doesNotMatch(secPage.description, /^TODO\b/i);
        assert.doesNotMatch(secPage.introHtml, /\bTODO\s*:/i);
        for (const item of secOverview.items) {
          assert.doesNotMatch(item.description, /^TODO\b/i);
          assert.doesNotMatch(item.description, /`/);
        }
      }
    }

    // Zero mangled backticks in any heading across all pages
    for (const page of Object.values(loc.pagesBySlug)) {
      for (const h of page.headings) {
        assert.doesNotMatch(h.text, /`/, `Stray backtick in heading on ${locale}:${page.slug}: ${h.text}`);
      }
    }

    // Empty-intro and TODO-only sections have empty introHtml so no blank prose gap or raw TODO renders
    const npcs = ownGet(loc.pagesBySlug, 'guides/npcs');
    assert.ok(npcs);
    assert.equal(npcs.introHtml, '');
    if (locale === 'en') {
      const adv = ownGet(loc.pagesBySlug, 'guides/advanced');
      assert.ok(adv);
      assert.equal(adv.introHtml, '');
      assert.equal(adv.description, '');
    }
  }
});

test('vercel-deploy-hook uses 2-minute cooldown and catches up drifted deployed state', async () => {
  assert.equal(ANY_DEPLOY_COOLDOWN_MS, 2 * 60 * 1000);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'denizenm-guide-hook-'));
  const statePath = path.join(tmpDir, 'vercel-hook-state.json');
  const prevHook = process.env.VERCEL_DEPLOY_HOOK;
  const prevStateFile = process.env.VERCEL_HOOK_STATE_FILE;
  const prevVercel = process.env.VERCEL;
  const origFetch = globalThis.fetch;

  let fetchCalls = 0;
  try {
    delete process.env.VERCEL;
    process.env.VERCEL_DEPLOY_HOOK = 'https://api.vercel.com/v1/integrations/deploy/test/hook';
    process.env.VERCEL_HOOK_STATE_FILE = statePath;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response(JSON.stringify({ job: { id: 'ok' } }), { status: 201 });
    }) as typeof fetch;

    // 1. Fresh state with no previous deploy should NOT fire an unsolicited deploy on retryPendingVercelDeploy
    _resetVercelHookStateForTests();
    const freshRes = await retryPendingVercelDeploy('MiddleXen/DenizenM-Guide-Content@aaaaaaa');
    assert.equal(freshRes, null);
    assert.equal(fetchCalls, 0);

    // 2. Persisted drift (e.g. update.sh synced VDS from commit A -> commit B) triggers catch-up once past 2-min cooldown
    fs.writeFileSync(
      statePath,
      JSON.stringify({
        lastDeployAt: Date.now() - ANY_DEPLOY_COOLDOWN_MS - 5_000,
        lastDeployedState: 'MiddleXen/DenizenM-Guide-Content@aaaaaaa',
        pendingState: null,
      })
    );
    _resetVercelHookStateForTests();
    const driftRes = await retryPendingVercelDeploy('MiddleXen/DenizenM-Guide-Content@bbbbbbb');
    assert.ok(driftRes && driftRes.ok && driftRes.triggered);
    assert.equal(fetchCalls, 1);

    // 3. Same state now matches lastDeployedState -> no-op
    const syncedRes = await retryPendingVercelDeploy('MiddleXen/DenizenM-Guide-Content@bbbbbbb');
    assert.equal(syncedRes, null);
    assert.equal(fetchCalls, 1);

    // 4. Immediate new commit within 2-min cooldown queues pendingState without firing
    const coolRes = await triggerVercelDeployHook('MiddleXen/DenizenM-Guide-Content@ccccccc');
    assert.equal(coolRes.triggered, false);
    assert.equal(coolRes.skippedReason, 'any-deploy-cooldown');
    assert.equal(fetchCalls, 1);
  } finally {
    _resetVercelHookStateForTests();
    globalThis.fetch = origFetch;
    if (prevHook === undefined) delete process.env.VERCEL_DEPLOY_HOOK;
    else process.env.VERCEL_DEPLOY_HOOK = prevHook;
    if (prevStateFile === undefined) delete process.env.VERCEL_HOOK_STATE_FILE;
    else process.env.VERCEL_HOOK_STATE_FILE = prevStateFile;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
