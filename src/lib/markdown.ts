import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { load as yamlLoad, JSON_SCHEMA } from 'js-yaml';
import { rewriteMetaHref } from './companion-url';
import type { GuideConfig, GuideHeading, GuidePage, ToctreeBlock } from './guide-types';
import {
  highlightDenizenInner,
  highlightJavaInner,
  highlightJsonInner,
  highlightShellInner,
  highlightYamlInner,
} from './highlighter';
import { getUiStrings, localizeHref, type GuideLocale } from './i18n';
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

export interface MarkdownResolveOptions {
  locale?: GuideLocale;
  assetExists?: (relPath: string) => boolean;
  assetVersion?: string | null;
}

const DSCRIPT_TONES: Record<string, 'green' | 'blue' | 'yellow' | 'red' | 'default'> = {
  dscript_green: 'green',
  dscript_blue: 'blue',
  dscript_yellow: 'yellow',
  dscript_red: 'red',
  dscript: 'default',
  dsc: 'default',
  denizen: 'default',
};

const CALLOUT_CLASSES: Record<'NOTE' | 'TIP' | 'IMPORTANT' | 'WARNING' | 'CAUTION', string> = {
  NOTE: 'callout-note',
  TIP: 'callout-tip',
  IMPORTANT: 'callout-important',
  WARNING: 'callout-warning',
  CAUTION: 'callout-caution',
};

const SAFE_URL_PROTOCOLS = /^(https?:|mailto:|#)/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|avif|ico)(\?[^#]*)?(#.*)?$/i;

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

function extractTopHeading(body: string): { heading: string | null; rest: string } {
  const lines = body.split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  if (i >= lines.length) return { heading: null, rest: body };

  const first = lines[i];
  const atx = /^#\s+(.+?)\s*#*\s*$/.exec(first);
  if (atx) {
    return {
      heading: stripInlineMarkdown(atx[1]),
      rest: lines.slice(i + 1).join('\n').replace(/^\n+/, ''),
    };
  }
  if (i + 1 < lines.length && first.trim().length > 0 && /^[-=]{3,}\s*$/.test(lines[i + 1])) {
    return {
      heading: stripInlineMarkdown(first),
      rest: lines.slice(i + 2).join('\n').replace(/^\n+/, ''),
    };
  }

  return { heading: null, rest: body };
}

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

function resolveAssetPathWithFallback(
  resolvedPosix: string,
  locale: GuideLocale,
  assetExists?: (relPath: string) => boolean
): string {
  if (locale !== 'en') {
    const cleanRel = resolvedPosix.startsWith(`${locale}/`)
      ? resolvedPosix.slice(locale.length + 1)
      : resolvedPosix;
    const localizedPath = `${locale}/${cleanRel}`;
    if (assetExists && assetExists(localizedPath)) {
      return localizedPath;
    }
    return cleanRel;
  }
  return resolvedPosix;
}

function normalizeAssetVersion(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return /^[A-Za-z0-9._-]+$/.test(trimmed) ? trimmed.slice(0, 16) : null;
}

function encodeAssetUrl(relPath: string, assetVersion?: string | null): string {
  const base =
    '/guide-assets/' +
    relPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
  const ver = normalizeAssetVersion(assetVersion);
  return ver ? `${base}?v=${encodeURIComponent(ver)}` : base;
}

/**
 * Resolves a relative link or asset path from a Markdown file at `sourcePath` (relative to locale root).
 */
export function resolveMarkdownHref(
  rawHref: string,
  sourcePath: string,
  config: GuideConfig,
  options?: MarkdownResolveOptions
): { href: string; external: boolean } {
  const locale: GuideLocale = options?.locale ?? 'en';
  const trimmed = (rawHref || '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return { href: '#', external: false };

  if (trimmed.startsWith('#')) {
    return { href: normalizeInternalHash(trimmed) || '#', external: false };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    let finalUrl = trimmed;
    if (config.rewriteMetaLinks && config.metaUrl) {
      finalUrl = rewriteMetaHref(finalUrl, config.metaUrl) ?? finalUrl;
    }
    return { href: finalUrl, external: true };
  }
  if (/^mailto:/i.test(trimmed)) {
    return { href: trimmed, external: true };
  }

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return { href: '#', external: false };
  }

  const hashIdx = trimmed.indexOf('#');
  const rawHash = hashIdx !== -1 ? trimmed.slice(hashIdx) : '';
  const hash = normalizeInternalHash(rawHash);
  const withoutHash = hashIdx !== -1 ? trimmed.slice(0, hashIdx) : trimmed;
  const queryIdx = withoutHash.indexOf('?');
  const pathPart = queryIdx !== -1 ? withoutHash.slice(0, queryIdx) : withoutHash;

  const sourceDir = path.posix.dirname(sourcePath.replace(/\\/g, '/'));
  let resolvedPosix = pathPart.startsWith('/')
    ? path.posix.normalize(pathPart).replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, pathPart)).replace(/^\/+/, '');

  if (resolvedPosix.startsWith('..')) {
    return { href: '#', external: false };
  }

  if (IMAGE_EXT_RE.test(resolvedPosix)) {
    const assetRel = resolveAssetPathWithFallback(resolvedPosix, locale, options?.assetExists);
    return { href: `${encodeAssetUrl(assetRel, options?.assetVersion)}${rawHash}`, external: false };
  }

  // Avoid double `/ru/ru/...` if a Russian doc explicitly linked `/ru/guides/...`
  if (locale === 'ru' && (resolvedPosix === 'ru' || resolvedPosix.startsWith('ru/'))) {
    resolvedPosix = resolvedPosix === 'ru' ? '' : resolvedPosix.slice(3);
  }

  const targetSlug = normalizeGuideSlug(resolvedPosix);
  const baseHref = localizeHref(slugToHref(targetSlug), locale);
  return { href: `${baseHref}${hash}`, external: false };
}

export function resolveMarkdownImageSrc(
  rawSrc: string,
  sourcePath: string,
  options?: MarkdownResolveOptions
): string {
  const locale: GuideLocale = options?.locale ?? 'en';
  const trimmed = (rawSrc || '').replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return '';

  const sourceDir = path.posix.dirname(sourcePath.replace(/\\/g, '/'));
  const resolvedPosix = trimmed.startsWith('/')
    ? path.posix.normalize(trimmed).replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(sourceDir === '.' ? '' : sourceDir, trimmed)).replace(/^\/+/, '');

  if (resolvedPosix.startsWith('..')) return '';

  const assetRel = resolveAssetPathWithFallback(resolvedPosix, locale, options?.assetExists);
  return encodeAssetUrl(assetRel, options?.assetVersion);
}

const ALLOWED_HTML_TOKEN_RE =
  /<!--[\s\S]*?-->|<br\s*\/?>|<hr\s*\/?>|<span\s+class="parens"\s*>|<\/span\s*>|<\/?(?:kbd|sub|sup|details|summary)>|<a\s+href="([^"]+)"\s*>|<\/a\s*>/gi;

function sanitizeRawHtml(
  raw: string,
  sourcePath: string,
  config: GuideConfig,
  isBlock: boolean,
  options?: MarkdownResolveOptions
): string {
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
        const resolved = resolveMarkdownHref(rawUrl, sourcePath, config, options);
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

function renderCodeBlock(code: string, rawInfo: string, locale: GuideLocale): string {
  const ui = getUiStrings(locale);
  const info = (rawInfo || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  const cleanedCode = code.replace(/\r\n/g, '\n').replace(/\n$/, '');
  const copyBtn = `<button type="button" class="pre-copy-btn" data-copy-label="${escapeHtmlAttr(ui.copyLabel)}" data-copied-label="${escapeHtmlAttr(ui.copiedLabel)}" aria-label="${escapeHtmlAttr(ui.copyLabel)}">${escapeForHTML(ui.copyLabel)}</button>`;

  const tone = ownGet(DSCRIPT_TONES, info);
  if (tone) {
    const highlighted = highlightDenizenInner(cleanedCode);
    const label = ui.dscriptLabels[tone];
    return (
      `<div class="pre-wrap pre-wrap--multi guide-code guide-code--${tone}" data-lang="${escapeHtmlAttr(info)}">` +
      `<div class="pre-header">` +
      `<span class="guide-code-badge guide-code-badge--${tone}">` +
      `<span class="guide-code-dot" aria-hidden="true"></span>` +
      `${escapeForHTML(label)}` +
      `</span>` +
      copyBtn +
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
      `<div class="pre-actions">${copyBtn}</div>` +
      `</div>\n`
    );
  }

  return (
    `<div class="pre-wrap pre-wrap--multi">` +
    `<div class="pre-header">` +
    `<span class="pre-lang">${escapeForHTML(displayLang)}</span>` +
    copyBtn +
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
  config: GuideConfig,
  options?: MarkdownResolveOptions
): ParsedMarkdownDocument {
  const locale: GuideLocale = options?.locale ?? 'en';
  const ui = getUiStrings(locale);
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

  md.enable(['table', 'strikethrough']);

  const defaultHeadingClose =
    md.renderer.rules.heading_close ||
    ((tokens, idx, mdOptions, _env, self) => self.renderToken(tokens, idx, mdOptions));

  md.renderer.rules.heading_open = (tokens, idx) => {
    const token = tokens[idx];
    const inlineToken = tokens[idx + 1];
    const rawLevel = Number.parseInt(token.tag.slice(1), 10) || 2;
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

  md.renderer.rules.heading_close = (tokens, idx, mdOptions, env, self) => {
    const openToken = tokens[idx - 2];
    const inlineToken = tokens[idx - 1];
    const tag = openToken?.tag || tokens[idx].tag;
    const text = inlineToken ? stripInlineMarkdown(inlineToken.content) : '';
    const metaId = (openToken?.meta as { headingId?: string } | null)?.headingId;
    const id = metaId || slugifyHeading(text);
    const anchor = `<a class="guide-headerlink" href="#${escapeHtmlAttr(id)}" aria-label="Link to ${escapeHtmlAttr(text)}" title="Permalink">#</a>`;
    return `${anchor}${defaultHeadingClose(tokens, idx, mdOptions, env, self).replace(/<\/h\d>/, `</${tag}>`)}`;
  };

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
      // Inline table-of-contents directives (`.. contents::`) are omitted because
      // the sticky right-hand outline sidebar provides navigation on every page.
      return '';
    }

    return renderCodeBlock(token.content, info, locale);
  };

  md.renderer.rules.code_block = (tokens, idx) => {
    return renderCodeBlock(tokens[idx].content, '', locale);
  };

  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, mdOptions, _env, self) => self.renderToken(tokens, idx, mdOptions));

  md.renderer.rules.link_open = (tokens, idx, mdOptions, env, self) => {
    const token = tokens[idx];
    const hrefIndex = token.attrIndex('href');
    if (hrefIndex >= 0 && token.attrs) {
      const rawHref = token.attrs[hrefIndex][1];
      const resolved = resolveMarkdownHref(rawHref, sourcePath, config, options);
      token.attrs[hrefIndex][1] = resolved.href;
      if (resolved.external) {
        token.attrSet('target', '_blank');
        token.attrSet('rel', 'noopener noreferrer');
        token.attrJoin('class', 'guide-external-link');
      }
    }
    return defaultLinkOpen(tokens, idx, mdOptions, env, self);
  };

  md.renderer.rules.image = (tokens, idx) => {
    const token = tokens[idx];
    const rawSrc = token.attrGet('src') || '';
    const alt = token.content || token.attrGet('alt') || '';
    const titleAttr = token.attrGet('title') || '';
    const src = resolveMarkdownImageSrc(rawSrc, sourcePath, options);
    if (!src) return '';
    return (
      `<span class="guide-img-frame">` +
      `<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt)}"${
        titleAttr ? ` title="${escapeHtmlAttr(titleAttr)}"` : ''
      } loading="lazy" decoding="async" class="guide-img" />` +
      `</span>`
    );
  };

  md.renderer.rules.html_inline = (tokens, idx) =>
    sanitizeRawHtml(tokens[idx].content, sourcePath, config, false, options);
  md.renderer.rules.html_block = (tokens, idx) =>
    sanitizeRawHtml(tokens[idx].content, sourcePath, config, true, options);

  md.renderer.rules.table_open = () => '<div class="guide-table-wrap"><table class="guide-table">';
  md.renderer.rules.table_close = () => '</table></div>';

  const tokens = md.parse(processedBody, {});

  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'blockquote_open') continue;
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

    const kind = calloutMatch[1].toUpperCase() as keyof typeof CALLOUT_CLASSES;
    const cls = ownGet(CALLOUT_CLASSES, kind);
    if (!cls) continue;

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
      tokens[i].attrSet('class', `guide-callout ${cls}`);
      tokens[i].meta = { calloutLabel: ui.callouts[kind] };
      tokens[closeIdx].tag = 'div';

      const hasRemainingInline =
        inlineToken.content.trim().length > 0 ||
        Boolean(
          inlineToken.children &&
            inlineToken.children.some((ch) => ch.type !== 'text' || ch.content.trim().length > 0)
        );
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
    ((toks, idx, mdOptions, _env, self) => self.renderToken(toks, idx, mdOptions));

  md.renderer.rules.blockquote_open = (toks, idx, mdOptions, env, self) => {
    const meta = toks[idx].meta as { calloutLabel?: string } | null;
    if (meta?.calloutLabel) {
      return `${defaultBlockquoteOpen(toks, idx, mdOptions, env, self)}<div class="guide-callout-title">${escapeForHTML(meta.calloutLabel)}</div><div class="guide-callout-body">`;
    }
    return defaultBlockquoteOpen(toks, idx, mdOptions, env, self);
  };

  const defaultBlockquoteClose =
    md.renderer.rules.blockquote_close ||
    ((toks, idx, mdOptions, _env, self) => self.renderToken(toks, idx, mdOptions));

  md.renderer.rules.blockquote_close = (toks, idx, mdOptions, env, self) => {
    if (toks[idx].tag === 'div') {
      return `</div></div>\n`;
    }
    return defaultBlockquoteClose(toks, idx, mdOptions, env, self);
  };

  const paragraphChunks: string[] = [];
  let inParagraph = false;
  let listDepth = 0;

  for (const tok of tokens) {
    if (tok.type === 'bullet_list_open' || tok.type === 'ordered_list_open') {
      listDepth++;
    } else if (tok.type === 'bullet_list_close' || tok.type === 'ordered_list_close') {
      listDepth = Math.max(0, listDepth - 1);
    } else if (tok.type === 'paragraph_open') {
      inParagraph = true;
    } else if (tok.type === 'paragraph_close') {
      inParagraph = false;
    } else if (tok.type === 'inline' && tok.content) {
      const stripped = stripInlineMarkdown(tok.content);
      plainChunks.push(stripped);
      if (
        inParagraph &&
        listDepth === 0 &&
        stripped &&
        !/^!\[[^\]]*\]\([^)]*\)$/.test(tok.content.trim()) &&
        !/^TODO\b/i.test(stripped)
      ) {
        paragraphChunks.push(stripped);
      }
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
  const fallbackPlain = /^TODO\b/i.test(plainText) ? '' : plainText;
  const descriptionSource =
    paragraphChunks.length > 0 ? paragraphChunks.slice(0, 2).join(' ') : fallbackPlain;
  const description = frontmatter.description || extractDescriptionFromPlain(descriptionSource);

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

export function stripToctreeHtml(htmlWithPlaceholders: string): string {
  let html = htmlWithPlaceholders;
  if (html.includes('<!--LOCAL_TOC-->')) {
    html = html.replace(/<!--LOCAL_TOC-->/g, '');
  }
  // Drop only a single heading element that immediately precedes a toctree block
  html = html.replace(
    /<h([2-6])\b[^>]*>(?:(?!<\/?h[2-6]\b)[\s\S])*?<\/h\1>\s*(?=<!--TOCTREE:\d+-->)/gi,
    ''
  );
  html = html.replace(/<!--TOCTREE:\d+-->/g, '');
  // Drop standalone internal author TODO placeholder paragraphs from overview headers
  html = html.replace(
    /<p>\s*(?:<(?:strong|em|b|i)>\s*)*TODO\b[\s\S]*?<\/p>/gi,
    ''
  );
  return html.trim();
}

export function hydrateGuideHtml(
  htmlWithPlaceholders: string,
  page: {
    headings: GuideHeading[];
    toctrees: ToctreeBlock[];
    isIndex: boolean;
  },
  pagesBySlug: Record<string, GuidePage>,
  _locale: GuideLocale = 'en'
): string {
  let html = htmlWithPlaceholders;

  if (html.includes('<!--LOCAL_TOC-->')) {
    html = html.replace(/<!--LOCAL_TOC-->/g, '');
  }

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
