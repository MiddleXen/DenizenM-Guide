import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_GUIDE_CONFIG, loadGuideIndexFromDir } from '../src/lib/guide-loader';
import { getAssetsDir, getContentDir } from '../src/lib/guide-store';
import { parseMarkdownDocument, resolveMarkdownHref } from '../src/lib/markdown';
import { searchGuides } from '../src/lib/search';
import { normalizeGuideSlug, ownGet, safeResolveInside, slugifyHeading } from '../src/lib/util';

test('parseMarkdownDocument handles frontmatter, dscript variants, callouts, and XSS safety', () => {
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
});

test('slugifyHeading handles Cyrillic, punctuation, and duplicate deduplication', () => {
  const used = new Set<string>();
  assert.equal(slugifyHeading('Настройка сервера!', used), 'настройка-сервера');
  assert.equal(slugifyHeading('Настройка сервера!', used), 'настройка-сервера-2');
  assert.equal(slugifyHeading('Your First Task Script', used), 'your-first-task-script');
  assert.equal(slugifyHeading('!!!', used), 'section');
});

test('resolveMarkdownHref resolves relative links, images, and rejects unsafe schemes', () => {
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

test('full synced official Denizen guide corpus loads with zero broken links, assets, or prev/next gaps', () => {
  const contentDir = getContentDir();
  const assetsDir = getAssetsDir();
  assert.ok(fs.existsSync(path.join(contentDir, 'index.md')), 'synced index.md must exist');

  const index = loadGuideIndexFromDir(contentDir, {
    repo: 'MiddleXen/DenizenM-Guide-Content',
    branch: 'main',
    commit: null,
  });

  assert.equal(index.totalPages, 58);
  assert.equal(index.totalSections, 11);
  assert.equal(index.navGroups.length, 2);
  assert.equal(index.navGroups[0].sections.length, 7);
  assert.equal(index.navGroups[1].sections.length, 4);

  // Verify Prev/Next doubly-linked reading sequence
  const home = ownGet(index.pagesBySlug, '');
  assert.ok(home);
  assert.equal(home.prev, null);
  assert.equal(home.next?.slug, 'guides/background');

  for (let i = 0; i < index.orderedSlugs.length; i++) {
    const slug = index.orderedSlugs[i];
    const page = ownGet(index.pagesBySlug, slug);
    assert.ok(page, `Missing page for ordered slug: ${slug}`);

    if (i > 0) {
      assert.equal(page.prev?.slug, index.orderedSlugs[i - 1], `Bad prev pointer on ${slug}`);
    } else {
      assert.equal(page.prev, null);
    }
    if (i + 1 < index.orderedSlugs.length) {
      assert.equal(page.next?.slug, index.orderedSlugs[i + 1], `Bad next pointer on ${slug}`);
    } else {
      assert.equal(page.next, null);
    }

    assert.equal(page.html.includes('<!--TOCTREE:'), false, `Unexpanded toctree on ${slug}`);
    assert.equal(page.html.includes('<!--LOCAL_TOC-->'), false, `Unexpanded local TOC on ${slug}`);

    for (const m of page.html.matchAll(/href="([^"]+)"/g)) {
      const href = m[1];
      if (href.startsWith('/guide-assets/')) {
        const rel = decodeURIComponent(href.slice('/guide-assets/'.length).split('#')[0]);
        assert.ok(fs.existsSync(path.join(assetsDir, rel)), `Missing linked asset ${rel} on ${slug}`);
      } else if (href.startsWith('/') && !href.startsWith('//')) {
        const target = normalizeGuideSlug(href);
        assert.ok(ownGet(index.pagesBySlug, target), `Broken internal link ${href} on ${slug}`);
      }
    }

    for (const m of page.html.matchAll(/src="([^"]+)"/g)) {
      const src = m[1];
      if (src.startsWith('/guide-assets/')) {
        const rel = decodeURIComponent(src.slice('/guide-assets/'.length));
        assert.ok(fs.existsSync(path.join(assetsDir, rel)), `Missing image ${rel} on ${slug}`);
      }
    }
  }
});

test('searchGuides handles English, Russian-layout fallback, empty queries, and Cyrillic guides', () => {
  const contentDir = getContentDir();
  const index = loadGuideIndexFromDir(contentDir, {
    repo: 'MiddleXen/DenizenM-Guide-Content',
    branch: 'main',
    commit: null,
  });

  // Empty query
  const empty = searchGuides(index, '   ');
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.results, []);

  // English query
  const taskRes = searchGuides(index, 'task script', 10);
  assert.ok(taskRes.total > 0);
  assert.equal(taskRes.layoutCorrected, false);
  assert.equal(taskRes.results[0].slug, 'guides/first-steps/task-script');

  // Russian-layout slip ("адфпы" -> "flags")
  const slipRes = searchGuides(index, 'адфпы', 10);
  assert.ok(slipRes.total > 0);
  assert.equal(slipRes.layoutCorrected, true);
  assert.equal(slipRes.effectiveQuery, 'flags');
  assert.equal(slipRes.results[0].slug, 'guides/basics/flags');

  // Auto-discovery + native Cyrillic guide + draft exclusion
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'denizenm-guide-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'guides', 'server'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'index.md'),
      '# Гайд сервера\n\nДобро пожаловать!\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'index.md'),
      '---\ntitle: Механики сервера\n---\n\nОписание раздела.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'bosses.md'),
      '---\ntitle: Кастомные боссы\norder: 1\n---\n\nКак призвать босса на арене.\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'guides', 'server', 'secret-draft.md'),
      '---\ntitle: Черновик\ndraft: true\n---\n\nСкрытый текст.\n'
    );

    const customIndex = loadGuideIndexFromDir(tmpDir, { repo: 'test/repo', branch: 'main', commit: null });
    assert.equal(customIndex.totalPages, 3); // home + section index + bosses (draft excluded!)
    assert.equal(ownGet(customIndex.pagesBySlug, 'guides/server/secret-draft'), undefined);

    const ruRes = searchGuides(customIndex, 'боссы');
    assert.equal(ruRes.layoutCorrected, false);
    assert.equal(ruRes.total, 1);
    assert.equal(ruRes.results[0].slug, 'guides/server/bosses');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
