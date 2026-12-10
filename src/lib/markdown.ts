import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { load as yamlLoad, JSON_SCHEMA } from 'js-yaml';
import type { GuideConfig, GuideHeading, GuidePage, ToctreeBlock } from './guide-types';
import {
  highlightDenizenInner,
  highlightJavaInner,
  highlightJsonInner,
  highlightShellInner,
  highlightYamlInner,
} from './highlighter';
import {
  escapeForHTML,
  escapeHtmlAttr,
  normalizeGuideSlug,
  ownGet,
  slugToHref,
  slugifyHeading,
  stripInlineMarkdown,
} from './util';

export interface ParsedFrontmatter {
  title?: string;
  description?: string;
  badge?: string;
  order?: number;
  draft?: boolean;
  hidden?: boolean;
  toc?: boolean;
}

export interface ParsedMarkdownDocument {
  frontmatter: ParsedFrontmatter;
  title: string;
  description: string;
  headings: GuideHeading[];
  htmlWithPlaceholders: string;
  plainText: string;
  wordCount: number;
  readingTimeMinutes: number;
  toctrees: ToctreeBlock[];
}

const DSCRIPT_VARIANTS: Record<
  string,
  { variant: string; label: string; tone: 'green' | 'blue' | 'yellow' | 'red' | 'default' }
> = {
  dscript_green: { variant: 'dscript-green', label: 'Good Script', tone: 'green' },
  dscript_blue: { variant: 'dscript-blue', label: 'Needs Changes', tone: 'blue' },
  dscript_yellow: { variant: 'dscript-yellow', label: 'Imperfect Example', tone: 'yellow' },
  dscript_red: { variant: 'dscript-red', label: 'Bad Example — Do Not Use', tone: 'red' },
  dscript: { variant: 'dscript-default', label: 'Denizen Script', tone: 'default' },
  dsc: { variant: 'dscript-default', label: 'Denizen Script', tone: 'default' },
  denizen: { variant: 'dscript-default', label: 'Denizen Script', tone: 'default' },
};

const CALLOUT_META: Record<string, { label: string; cls: string }> = {
  NOTE: { label: 'Note', cls: 'callout-note' },
  TIP: { label: 'Tip', cls: 'callout-tip' },
  IMPORTANT: { label: 'Important', cls: 'callout-important' },
  WARNING: { label: 'Warning', cls: 'callout-warning' },
  CAUTION: { label: 'Caution', cls: 'callout-caution' },
};

const SAFE_URL_PROTOCOLS = /^(https?:|mailto:|#)/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|avif|ico)(\?[^#]*)?(#.*)?$/i;

/**
 * Parses optional YAML frontmatter (`--- ... ---`) at the top of a Markdown file.
 */
function splitFrontmatter(raw: string): { frontmatter: ParsedFrontmatter; body: string } {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { frontmatter: {}, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { frontmatter: {}, body: normalized };
  }
  const afterClose = normalized.slice(endIdx + 4);
  if (afterClose.length > 0 && afterClose[0] !== '\n') {
    return { frontmatter: {}, body: normalized };
  }
  const yamlText = normalized.slice(4, endIdx);
  let parsed: unknown = null;
  try {
    parsed = yamlLoad(yamlText, { schema: JSON_SCHEMA });
  } catch {
    return { frontmatter: {}, body: normalized };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { frontmatter: {}, body: afterClose.replace(/^\n/, '') };
  }
  const obj = parsed as Record<string, unknown>;
  const frontmatter: ParsedFrontmatter = {
    title: typeof obj.title === 'string' ? obj.title.trim() : undefined,
    description: typeof obj.description === 'string' ? obj.description.trim() : undefined,
    badge: typeof obj.badge === 'string' ? obj.badge.trim() : undefined,
    order: typeof obj.order === 'number' && Number.isFinite(obj.order) ? obj.order : undefined,
    draft: typeof obj.draft === 'boolean' ? obj.draft : undefined,
    hidden: typeof obj.hidden === 'boolean' ? obj.hidden : undefined,
    toc: typeof obj.toc === 'boolean' ? obj.toc : undefined,
  };
  return { frontmatter, body: afterClose.replace(/^\n/, '') };
}

/**
 * Extracts the top document heading (either ATX `# Title` or Sphinx/recommonmark setext `Title\n---` / `Title\n===`)
 * from the start of the Markdown body so it renders cleanly as the single page `<h1>` without duplication.
 */
function extractTopHeading(body: string): { heading: string | null; rest: string } {
  const lines = body.split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  if (i >= lines.length) return { heading: null, rest: body };

  const first = lines[i];
  // ATX H1
  const atx = /^#\s+(.+?)\s*#*\s*$/.exec(first);
  if (atx) {
    return {
      heading: stripInlineMarkdown(atx[1]),
      rest: lines.slice(i + 1).join('\n').replace(/^\n+/, ''),
    };
  }
  // Setext heading (`Title\n---` or `Title\n===`)
  if (i + 1 < lines.length && first.trim().length > 0 && /^[-=]{3,}\s*$/.test(lines[i + 1])) {
    return {
      heading: stripInlineMarkdown(first),
      rest: lines.slice(i + 2).join('\n').replace(/^\n+/, ''),
    };
  }

  return { heading: null, rest: body };
}

/**
 * Fixes unclosed `<span class="parens">` lines outside fenced code blocks
 * (known upstream typo in two official Denizen guide pages) and normalizes line endings.
 */
function preprocessMarkdown(body: string): string {
  const lines = body.split('\n');
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && /^\s*(`{3,}|~{3,})\s*$/.test(line)) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    // Auto-close unclosed <span class="parens"> on the same line so formatting never leaks across blocks
    const opens = (line.match(/<span\s+class="parens"\s*>/gi) || []).length;
    const closes = (line.match(/<\/span\s*>/gi) || []).length;
    if (opens > closes) {
      lines[i] = line + '</span>'.repeat(opens - closes);
    }
  }

  return lines.join('\n');
}

function normalizeInternalHash(rawHash: string): string {
  if (!rawHash || rawHash === '#') return '';
  let decoded = rawHash.slice(1);
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // keep raw fragment if malformed percent-encoding
  }
  const slug = slugifyHeading(decoded);
  return slug ? `#${slug}` : '';
}

/**
 * Resolves a relative link or asset path from a Markdown file at `sourcePath` (e.g. "guides/first-steps/task-script.md").
 */
export function resolveMarkdownHref(
  rawHref: string,
  sourcePath: string,
  config: GuideConfig
): { href: string; external: boolean } {
  const trimmed = (rawHref || '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return { href: '#', external: false };

  // Pure fragment link (normalize to match deterministic heading IDs, e.g. `#what-can-it-be-used-for?` -> `#what-can-it-be-used-for`)
  if (trimmed.startsWith('#')) {
    return { href: normalizeInternalHash(trimmed) || '#', external: false };
  }

  // External HTTP(S) or mailto links
  if (/^https?:\/\//i.test(trimmed)) {
    let finalUrl = trimmed;
    if (config.rewriteMetaLinks && config.metaUrl) {
      const metaBase = config.metaUrl.replace(/\/+$/, '');
      finalUrl = finalUrl.replace(/^https?:\/\/meta\.denizenscript\.com(?=\/|$)/i, metaBase);
    }
    return { href: finalUrl, external: true };
  }
  if (/^mailto:/i.test(trimmed)) {
    return { href: trimmed, external: true };
  }

  // Reject unsafe protocols like javascript:, vbscript:, data:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return { href: '#', external: false };
  }

  // Split query/hash
  const hashIdx = trimmed.indexOf('#');
  const rawHash = hashIdx !== -1 ? trimmed.slice(hashIdx) : '';
  const hash = normalizeInternalHash(rawHash);
  const withoutHash = hashIdx !== -1 ? trimmed.slice(0, hashIdx) : trimmed;
  const queryIdx = withoutHash.indexOf('?');
  const pathPart = queryIdx !== -1 ? withoutHash.slice(0, queryIdx) : withoutHash;

  const sourceDir = path.posix.dirname(sourcePath.replace(/\\/g, '/'));
  const resolvedPosix = pathPart.startsWith('/')
    ? path.posix.normalize(pathPart).replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, pathPart)).replace(/^\/+/, '');

  // Prevent escaping root
  if (resolvedPosix.startsWith('..')) {
    return { href: '#', external: false };
  }

  // If link targets an image/media asset (e.g. [link](images/thediscord.png)), serve from /guide-assets/
  if (IMAGE_EXT_RE.test(resolvedPosix)) {
    const encoded = resolvedPosix
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return { href: `/guide-assets/${encoded}${rawHash}`, external: false };
  }

  const targetSlug = normalizeGuideSlug(resolvedPosix);
  return { href: `${slugToHref(targetSlug)}${hash}`, external: false };
}

export function resolveMarkdownImageSrc(rawSrc: string, sourcePath: string): string {
  const trimmed = (rawSrc || '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return '';

  const sourceDir = path.posix.dirname(sourcePath.replace(/\\/g, '/'));
  const resolvedPosix = trimmed.startsWith('/')
    ? path.posix.normalize(trimmed).replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, trimmed)).replace(/^\/+/, '');

  if (resolvedPosix.startsWith('..')) return '';

  const encoded = resolvedPosix
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `/guide-assets/${encoded}`;
}

const ALLOWED_HTML_TOKEN_RE =
  /<!--[\s\S]*?-->|<br\s*\/?>|<hr\s*\/?>|<span\s+class="parens"\s*>|<\/span\s*>|<\/?(?:kbd|sub|sup|details|summary)>|<a\s+href="([^"]+)"\s*>|<\/a\s*>/gi;

/**
 * Strict allowlist sanitizer for inline/block raw HTML tokens in Markdown.
 * Preserves ONLY exact allowlisted tags (<span class="parens">, <br>, <hr>, <kbd>, <details>, safe <a href>)
 * and HTML-escapes every character outside those tags so XSS is impossible even in multi-tag html_block tokens.
 */
function sanitizeRawHtml(raw: string, sourcePath: string, config: GuideConfig, isBlock: boolean): string {
  if (!raw.trim()) return '';

  let out = '';
  let lastIndex = 0;
  let openAnchorsInToken = 0;

  ALLOWED_HTML_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ALLOWED_HTML_TOKEN_RE.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      out += escapeForHTML(raw.slice(lastIndex, match.index));
    }
    lastIndex = match.index + match[0].length;
    const tag = match[0];

    if (tag.startsWith('<!--')) {
      continue;
    }
    if (/^<br\s*\/?>$/i.test(tag)) {
      out += '<br />';
    } else if (/^<hr\s*\/?>$/i.test(tag)) {
      out += '<hr />';
    } else if (/^<span\s+class="parens"\s*>$/i.test(tag)) {
      out += '<span class="parens">';
    } else if (/^<\/span\s*>$/i.test(tag)) {
      out += '</span>';
    } else if (/^<\/?(?:kbd|sub|sup|details|summary)>$/i.test(tag)) {
      out += tag.toLowerCase();
    } else if (match[1] !== undefined) {
      const rawUrl = match[1].replace(/[\u0000-\u001f\u007f]+/g, '').trim();
      if (SAFE_URL_PROTOCOLS.test(rawUrl) || (rawUrl.startsWith('/') && !rawUrl.startsWith('//'))) {
        const resolved = resolveMarkdownHref(rawUrl, sourcePath, config);
        const targetAttr = resolved.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        out += `<a href="${escapeHtmlAttr(resolved.href)}"${targetAttr}>`;
        openAnchorsInToken++;
      }
    } else if (/^<\/a\s*>$/i.test(tag)) {
      if (!isBlock || openAnchorsInToken > 0) {
        out += '</a>';
        if (openAnchorsInToken > 0) openAnchorsInToken--;
      } else {
        out += escapeForHTML(tag);
      }
    }
  }

  if (lastIndex < raw.length) {
    out += escapeForHTML(raw.slice(lastIndex));
  }
  return out;
}

function parseToctreeContent(content: string, sourcePath: string): ToctreeBlock {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let maxdepth = 1;
  let titlesonly = false;
  let caption: string | undefined;
  const entries: string[] = [];

  const sourceDir = path.posix.dirname(sourcePath.replace(/\\/g, '/'));

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const optMatch = /^:([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (optMatch) {
      const key = optMatch[1].toLowerCase();
      const val = optMatch[2].trim();
      if (key === 'maxdepth') {
        const n = Number.parseInt(val, 10);
        if (Number.isFinite(n) && n > 0) maxdepth = n;
      } else if (key === 'titlesonly') {
        titlesonly = true;
      } else if (key === 'caption' && val) {
        caption = val;
      }
      continue;
    }

    // Entry can be `local-test-server`, `guides/background/index`, or `Custom Label <path>`
    const angleMatch = /^.+<([^>]+)>$/.exec(line);
    const targetRaw = angleMatch ? angleMatch[1].trim() : line;
    const resolvedPosix = targetRaw.startsWith('/')
      ? path.posix.normalize(targetRaw).replace(/^\/+/, '')
      : path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, targetRaw)).replace(/^\/+/, '');
    if (!resolvedPosix.startsWith('..')) {
      entries.push(normalizeGuideSlug(resolvedPosix));
    }
  }

  return { maxdepth, titlesonly, caption, entries };
}

function renderCodeBlock(code: string, rawInfo: string): string {
  const info = (rawInfo || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  const cleanedCode = code.replace(/\r\n/g, '\n').replace(/\n$/, '');

  const dscriptSpec = ownGet(DSCRIPT_VARIANTS, info);
  if (dscriptSpec) {
    const highlighted = highlightDenizenInner(cleanedCode);
    return (
      `<div class="pre-wrap pre-wrap--multi guide-code guide-code--${dscriptSpec.tone}" data-lang="${escapeHtmlAttr(info)}">` +
      `<div class="pre-header">` +
      `<span class="guide-code-badge guide-code-badge--${dscriptSpec.tone}">` +
      `<span class="guide-code-dot" aria-hidden="true"></span>` +
      `${escapeForHTML(dscriptSpec.label)}` +
      `</span>` +
      `<button type="button" class="pre-copy-btn" aria-label="Copy code">Copy</button>` +
      `</div>` +
      `<pre><code>${highlighted}</code></pre>` +
      `</div>\n`
    );
  }

  let highlighted = escapeForHTML(cleanedCode);
  let displayLang = info || 'text';
  if (info === 'json') {
    highlighted = highlightJsonInner(cleanedCode);
    displayLang = 'JSON';
  } else if (info === 'java') {
    highlighted = highlightJavaInner(cleanedCode);
    displayLang = 'Java';
  } else if (info === 'yaml' || info === 'yml') {
    highlighted = highlightYamlInner(cleanedCode);
    displayLang = 'YAML';
  } else if (info === 'bash' || info === 'sh' || info === 'shell') {
    highlighted = highlightShellInner(cleanedCode);
    displayLang = 'Shell';
  } else if (info === 'text' || info === 'txt' || !info) {
    displayLang = 'Text';
  } else {
    displayLang = info.toUpperCase();
  }

  const lineCount = cleanedCode.split('\n').length;
  if (lineCount === 1 && !info) {
    return (
      `<div class="pre-wrap pre-wrap--single">` +
      `<pre><code>${highlighted}</code></pre>` +
      `<div class="pre-actions"><button type="button" class="pre-copy-btn" aria-label="Copy code">Copy</button></div>` +
      `</div>\n`
    );
  }

  return (
    `<div class="pre-wrap pre-wrap--multi">` +
    `<div class="pre-header">` +
    `<span class="pre-lang">${escapeForHTML(displayLang)}</span>` +
    `<button type="button" class="pre-copy-btn" aria-label="Copy code">Copy</button>` +
    `</div>` +
    `<pre><code>${highlighted}</code></pre>` +
    `</div>\n`
  );
}

function extractDescriptionFromPlain(plainText: string): string {
  const cleaned = plainText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= 185) return cleaned;
  const cut = cleaned.slice(0, 185);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 100 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:!?-]+$/, '') + '...';
}

export function parseMarkdownDocument(
  rawMarkdown: string,
  sourcePath: string,
  config: GuideConfig
): ParsedMarkdownDocument {
  const { frontmatter, body: bodyWithoutFm } = splitFrontmatter(rawMarkdown);
  const { heading: extractedTitle, rest: bodyWithoutTitle } = extractTopHeading(bodyWithoutFm);
  const processedBody = preprocessMarkdown(bodyWithoutTitle);

  const fallbackTitle = path.posix.basename(sourcePath, '.md').replace(/[-_]+/g, ' ');
  const title = frontmatter.title || extractedTitle || fallbackTitle;

  const headings: GuideHeading[] = [];
  const usedHeadingIds = new Set<string>();
  const toctrees: ToctreeBlock[] = [];
  const plainChunks: string[] = [];

  const md = new MarkdownIt({
    html: true,
    linkify: false,
    typographer: false,
    breaks: false,
  });

  // Enable GFM tables & strikethrough cleanly (built-in to markdown-it)
  md.enable(['table', 'strikethrough']);

  // Custom heading renderer: deterministic ID + clickable anchor icon + collect TOC headings
  const defaultHeadingClose =
    md.renderer.rules.heading_close ||
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.heading_open = (tokens, idx) => {
    const token = tokens[idx];
    const inlineToken = tokens[idx + 1];
    const rawLevel = Number.parseInt(token.tag.slice(1), 10) || 2;
    // Normalize official Sphinx guide where sections start at ### (h3) -> keep semantic h2..h4
    const level = Math.min(Math.max(rawLevel, 2), 6);
    const headingText = inlineToken ? stripInlineMarkdown(inlineToken.content) : '';
    const id = slugifyHeading(headingText, usedHeadingIds);

    if (headingText && level <= 4) {
      headings.push({ level, text: headingText, id });
    }
    token.tag = `h${level}`;
    token.meta = { headingId: id };
    if (tokens[idx + 2]) tokens[idx + 2].tag = `h${level}`;

    return `<h${level} id="${escapeHtmlAttr(id)}" class="guide-heading guide-h${level}">`;
  };

  md.renderer.rules.heading_close = (tokens, idx, options, env, self) => {
    const openToken = tokens[idx - 2];
    const inlineToken = tokens[idx - 1];
    const tag = openToken?.tag || tokens[idx].tag;
    const text = inlineToken ? stripInlineMarkdown(inlineToken.content) : '';
    const metaId = (openToken?.meta as { headingId?: string } | null)?.headingId;
    const id = metaId || slugifyHeading(text);
    const anchor = `<a class="guide-headerlink" href="#${escapeHtmlAttr(id)}" aria-label="Link to ${escapeHtmlAttr(text)}" title="Permalink to this section">#</a>`;
    return `${anchor}${defaultHeadingClose(tokens, idx, options, env, self).replace(/<\/h\d>/, `</${tag}>`)}`;
  };

  // Custom fence renderer: handles toctree::, eval_rst, dscript_*, and standard code blocks
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = (token.info || '').trim();
    const infoLower = info.toLowerCase();

    if (infoLower.startsWith('toctree::') || infoLower === 'toctree') {
      const tocIdx = toctrees.length;
      toctrees.push(parseToctreeContent(token.content, sourcePath));
      return `\n<!--TOCTREE:${tocIdx}-->\n`;
    }

    if (infoLower === 'eval_rst') {
      if (token.content.includes('.. contents::')) {
        return '\n<!--LOCAL_TOC-->\n';
      }
      return '';
    }

    return renderCodeBlock(token.content, info);
  };

  // Indented code blocks also use our clean .pre-wrap container
  md.renderer.rules.code_block = (tokens, idx) => {
    return renderCodeBlock(tokens[idx].content, '');
  };

  // Links: resolve relative guide links, rewrite meta.denizenscript.com, add target=_blank for external
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const hrefIndex = token.attrIndex('href');
    if (hrefIndex >= 0 && token.attrs) {
      const rawHref = token.attrs[hrefIndex][1];
      const resolved = resolveMarkdownHref(rawHref, sourcePath, config);
      token.attrs[hrefIndex][1] = resolved.href;
      if (resolved.external) {
        token.attrSet('target', '_blank');
        token.attrSet('rel', 'noopener noreferrer');
        token.attrJoin('class', 'guide-external-link');
      }
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  // Images: resolve relative images/... to /guide-assets/... and wrap with clean zoomable figure
  md.renderer.rules.image = (tokens, idx) => {
    const token = tokens[idx];
    const rawSrc = token.attrGet('src') || '';
    const alt = token.content || token.attrGet('alt') || '';
    const titleAttr = token.attrGet('title') || '';
    const src = resolveMarkdownImageSrc(rawSrc, sourcePath);
    if (!src) return '';
    return (
      `<span class="guide-img-frame">` +
      `<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt)}"${
        titleAttr ? ` title="${escapeHtmlAttr(titleAttr)}"` : ''
      } loading="lazy" decoding="async" class="guide-img" />` +
      `</span>`
    );
  };

  // Safe raw HTML filtering
  md.renderer.rules.html_inline = (tokens, idx) => sanitizeRawHtml(tokens[idx].content, sourcePath, config, false);
  md.renderer.rules.html_block = (tokens, idx) => sanitizeRawHtml(tokens[idx].content, sourcePath, config, true);

  // Tables wrapped in horizontal scroll container so wide tables never break mobile layout
  md.renderer.rules.table_open = () => '<div class="guide-table-wrap"><table class="guide-table">';
  md.renderer.rules.table_close = () => '</table></div>';

  // Parse tokens so we can transform GitHub-style callouts (> [!NOTE], > [!WARNING], etc.) & extract plain text
  const tokens = md.parse(processedBody, {});

  // Transform GitHub callouts inside blockquotes
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'blockquote_open') continue;
    // Find first inline token inside this blockquote
    let firstInlineIdx = -1;
    for (let j = i + 1; j < tokens.length; j++) {
      if (tokens[j].type === 'blockquote_close') break;
      if (tokens[j].type === 'inline') {
        firstInlineIdx = j;
        break;
      }
    }
    if (firstInlineIdx === -1) continue;
    const inlineToken = tokens[firstInlineIdx];
    const calloutMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*\n|\s+|$)/i.exec(
      inlineToken.content
    );
    if (!calloutMatch) continue;

    const kind = calloutMatch[1].toUpperCase();
    const spec = ownGet(CALLOUT_META, kind);
    if (!spec) continue;

    // Strip the `[!TYPE]` marker from both inline content and its leading child token(s)
    inlineToken.content = inlineToken.content.slice(calloutMatch[0].length);
    if (inlineToken.children && inlineToken.children.length > 0) {
      let toStrip = calloutMatch[0].length;
      while (inlineToken.children.length > 0 && toStrip > 0) {
        const ch = inlineToken.children[0];
        if (ch.type === 'softbreak' || ch.type === 'hardbreak') {
          inlineToken.children.shift();
          toStrip = Math.max(0, toStrip - 1);
          break;
        }
        if (ch.content.length <= toStrip) {
          toStrip -= ch.content.length;
          inlineToken.children.shift();
        } else {
          ch.content = ch.content.slice(toStrip);
          toStrip = 0;
        }
      }
    }

    // Find matching blockquote_close
    let depth = 0;
    let closeIdx = -1;
    for (let j = i; j < tokens.length; j++) {
      if (tokens[j].type === 'blockquote_open') depth++;
      else if (tokens[j].type === 'blockquote_close') {
        depth--;
        if (depth === 0) {
          closeIdx = j;
          break;
        }
      }
    }
    if (closeIdx !== -1) {
      tokens[i].tag = 'div';
      tokens[i].attrSet('class', `guide-callout ${spec.cls}`);
      tokens[i].meta = { calloutLabel: spec.label };
      tokens[closeIdx].tag = 'div';

      // Remove empty leading `<p></p>` left when `[!TYPE]` stood on its own paragraph before a blank line
      const hasRemainingInline =
        inlineToken.content.trim().length > 0 ||
        Boolean(inlineToken.children && inlineToken.children.some((ch) => ch.type !== 'text' || ch.content.trim().length > 0));
      if (
        !hasRemainingInline &&
        firstInlineIdx > i + 1 &&
        tokens[firstInlineIdx - 1]?.type === 'paragraph_open' &&
        tokens[firstInlineIdx + 1]?.type === 'paragraph_close'
      ) {
        tokens.splice(firstInlineIdx - 1, 3);
      }
    }
  }

  const defaultBlockquoteOpen =
    md.renderer.rules.blockquote_open ||
    ((toks, idx, options, _env, self) => self.renderToken(toks, idx, options));

  md.renderer.rules.blockquote_open = (toks, idx, options, env, self) => {
    const meta = toks[idx].meta as { calloutLabel?: string } | null;
    if (meta?.calloutLabel) {
      return `${defaultBlockquoteOpen(toks, idx, options, env, self)}<div class="guide-callout-title">${escapeForHTML(meta.calloutLabel)}</div><div class="guide-callout-body">`;
    }
    return defaultBlockquoteOpen(toks, idx, options, env, self);
  };

  const defaultBlockquoteClose =
    md.renderer.rules.blockquote_close ||
    ((toks, idx, options, _env, self) => self.renderToken(toks, idx, options));

  md.renderer.rules.blockquote_close = (toks, idx, options, env, self) => {
    if (toks[idx].tag === 'div') {
      return `</div></div>\n`;
    }
    return defaultBlockquoteClose(toks, idx, options, env, self);
  };

  // Extract clean plain text from tokens (excluding toctree/eval_rst directives)
  for (const tok of tokens) {
    if (tok.type === 'inline' && tok.content) {
      plainChunks.push(stripInlineMarkdown(tok.content));
    } else if (tok.type === 'fence') {
      const infoLower = (tok.info || '').trim().toLowerCase();
      if (!infoLower.startsWith('toctree') && infoLower !== 'eval_rst') {
        plainChunks.push(tok.content.replace(/\s+/g, ' ').trim());
      }
    }
  }

  const htmlWithPlaceholders = md.renderer.render(tokens, md.options, {});
  const plainText = plainChunks.join(' ').replace(/\s+/g, ' ').trim();
  const words = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const readingTimeMinutes = Math.max(1, Math.round(words / 210));
  const description = frontmatter.description || extractDescriptionFromPlain(plainText);

  return {
    frontmatter,
    title,
    description,
    headings,
    htmlWithPlaceholders,
    plainText,
    wordCount: words,
    readingTimeMinutes,
    toctrees,
  };
}

/**
 * Hydrates `<!--LOCAL_TOC-->` and `<!--TOCTREE:N-->` placeholders once the full page index is built.
 */
export function hydrateGuideHtml(
  htmlWithPlaceholders: string,
  page: {
    headings: GuideHeading[];
    toctrees: ToctreeBlock[];
    isIndex: boolean;
  },
  pagesBySlug: Record<string, GuidePage>
): string {
  let html = htmlWithPlaceholders;

  // 1. Inline Table of Contents (replaces Sphinx `.. contents:: Table of Contents`)
  if (html.includes('<!--LOCAL_TOC-->')) {
    let tocHtml = '';
    if (page.headings.length > 0) {
      const minLevel = Math.min(...page.headings.map((h) => h.level));
      const items = page.headings
        .map((h) => {
          const indent = Math.max(0, h.level - minLevel);
          return `<li class="guide-local-toc-item guide-local-toc-depth-${Math.min(indent, 2)}"><a href="#${escapeHtmlAttr(h.id)}">${escapeForHTML(h.text)}</a></li>`;
        })
        .join('');
      tocHtml =
        `<nav class="guide-local-toc" aria-label="Table of Contents">` +
        `<div class="guide-local-toc-title">Table of Contents</div>` +
        `<ul class="guide-local-toc-list">${items}</ul>` +
        `</nav>`;
    }
    html = html.replace(/<!--LOCAL_TOC-->/g, tocHtml);
  }

  // 2. Toctree cards/lists (replaces Sphinx ```` ``` toctree:: ```` blocks)
  html = html.replace(/<!--TOCTREE:(\d+)-->/g, (_match, rawIdx: string) => {
    const idx = Number.parseInt(rawIdx, 10);
    const block = page.toctrees[idx];
    if (!block || block.entries.length === 0) return '';

    const cards: string[] = [];
    for (const entrySlug of block.entries) {
      const target = ownGet(pagesBySlug, entrySlug);
      if (!target || target.hidden) continue;

      let subListHtml = '';
      if (block.maxdepth >= 2 && target.toctrees.length > 0) {
        const subItems: string[] = [];
        for (const subTree of target.toctrees) {
          for (const subSlug of subTree.entries) {
            const subPage = ownGet(pagesBySlug, subSlug);
            if (!subPage || subPage.hidden) continue;
            subItems.push(
              `<li><a href="${escapeHtmlAttr(subPage.href)}">${escapeForHTML(subPage.title)}</a></li>`
            );
          }
        }
        if (subItems.length > 0) {
          subListHtml = `<ul class="guide-toc-sublist">${subItems.join('')}</ul>`;
        }
      }

      const descHtml =
        !subListHtml && target.description
          ? `<p class="guide-toc-card-desc">${escapeForHTML(target.description)}</p>`
          : '';
      const badgeHtml = target.badge
        ? `<span class="guide-toc-card-badge">${escapeForHTML(target.badge)}</span>`
        : '';

      cards.push(
        `<div class="guide-toc-card">` +
          `<div class="guide-toc-card-head">` +
          `<a class="guide-toc-card-title" href="${escapeHtmlAttr(target.href)}">${escapeForHTML(target.title)}</a>` +
          `${badgeHtml}` +
          `</div>` +
          `${descHtml}` +
          `${subListHtml}` +
          `</div>`
      );
    }

    if (cards.length === 0) return '';
    const captionHtml = block.caption
      ? `<div class="guide-toctree-caption">${escapeForHTML(block.caption)}</div>`
      : '';
    return `<div class="guide-toctree">${captionHtml}<div class="guide-toctree-grid">${cards.join('')}</div></div>`;
  });

  return html;
}
