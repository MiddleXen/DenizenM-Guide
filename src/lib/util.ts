import path from 'node:path';

/** Own-property lookup that never resolves Object.prototype keys like `constructor` or `__proto__`. */
export function ownGet<T>(record: Record<string, T> | null | undefined, key: string): T | undefined {
  if (!record || !Object.prototype.hasOwnProperty.call(record, key)) return undefined;
  return record[key];
}

export function escapeForHTML(text: string): string {
  if (!text) return '';
  return text
    .replace(/\0/g, ' ')
    .replace(/\t/g, '    ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlAttr(text: string): string {
  return escapeForHTML(text)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Deterministic heading slugger matching Sphinx/docutils IDs (`Don't` -> `don-t`)
 * while supporting Latin, Cyrillic, and other Unicode letters/numbers.
 */
export function slugifyHeading(text: string, used?: Set<string>): string {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const base = cleaned || 'section';
  if (!used) return base;

  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${n}`;
    n++;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Safely decodes each slash-separated URL path segment without throwing on malformed percent-encoding.
 */
export function decodePathSegments(rawPath: string): string {
  return rawPath
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');
}

/**
 * Normalizes a guide path/slug to canonical decoded form:
 * - "index", "index.md", "index.html", "/" -> ""
 * - "/guides/first-steps/index.md" -> "guides/first-steps"
 * - "/guides/first-steps/task-script.html" -> "guides/first-steps/task-script"
 */
export function normalizeGuideSlug(raw: string): string {
  let s = raw.trim().replace(/\\/g, '/');
  // Drop query & hash if caller didn't split them
  const hashIdx = s.indexOf('#');
  if (hashIdx !== -1) s = s.slice(0, hashIdx);
  const queryIdx = s.indexOf('?');
  if (queryIdx !== -1) s = s.slice(0, queryIdx);

  s = decodePathSegments(s);
  s = s.replace(/^\/+|\/+$/g, '');
  s = s.replace(/\.(md|html)$/i, '');
  if (s === 'index') return '';
  if (s.endsWith('/index')) s = s.slice(0, -'/index'.length);
  return s.replace(/^\/+|\/+$/g, '');
}

export function slugToHref(slug: string): string {
  const norm = normalizeGuideSlug(slug);
  if (!norm) return '/';
  const encoded = norm
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `/${encoded}`;
}

/**
 * Resolves a relative path safely inside a base directory, returning null if it escapes rootDir.
 */
export function safeResolveInside(rootDir: string, relPath: string): string | null {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, relPath);
  if (resolvedTarget === resolvedRoot) return resolvedTarget;
  if (resolvedTarget.startsWith(resolvedRoot + path.sep)) return resolvedTarget;
  return null;
}

/** Strips basic Markdown inline formatting for clean plain-text excerpts and headings, preserving Denizen `<tag>` syntax and snake_case identifiers. */
export function stripInlineMarkdown(md: string): string {
  const codeSpans: string[] = [];
  const withCodePlaceholders = md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/`([^`]+)`/g, (_match, inner: string) => {
      const idx = codeSpans.length;
      codeSpans.push(inner);
      return `\u0000CODE${idx}\u0000`;
    });

  const stripped = withCodePlaceholders
    // Strip real HTML tags only — preserve Denizen tags like <player.name>, <[def]>, <^npc>
    .replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '$1')
    .replace(/(?<![\p{L}\p{N}])_(?!\s)(.+?)(?<!\s)_(?![\p{L}\p{N}])/gu, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1');

  return stripped
    .replace(/\u0000CODE(\d+)\u0000/g, (_match, idx: string) => codeSpans[Number(idx)] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}
