import { escapeForHTML } from './util';

const CHAR_TAG_START = '\u0001';
const CHAR_TAG_END = '\u0002';

const CommentHeaderChars = new Set(['|', '+', '=', '#', '_', '@', '/']);
const DefiniteNotScriptKeys = new Set([
  'interact scripts',
  'default constants',
  'data',
  'constants',
  'text',
  'lore',
  'aliases',
  'slots',
  'enchantments',
  'input',
]);

const IfOperators = new Set([
  CHAR_TAG_START,
  CHAR_TAG_END,
  CHAR_TAG_START + '=',
  CHAR_TAG_END + '=',
  '==',
  '!=',
  '||',
  '&amp;&amp;',
  '(',
  ')',
  'or',
  'and',
  'not',
  'in',
  'contains',
  '!in',
  '!contains',
  'matches',
  '!matches',
]);

const IfCommandLabels = new Set(['cmd:if', 'cmd:else', 'cmd:while', 'cmd:waituntil']);
const DeffableCommandLabels = new Set(['cmd:run', 'cmd:runlater', 'cmd:clickable', 'cmd:bungeerun']);
const VALID_TAG_FIRST_CHAR = /^[a-zA-Z0-9&_\[]$/;

const EMPTY_SCRIPT_SPAN_RE = /<span class="script_[^"]+"><\/span>/g;
const ADJACENT_SCRIPT_SPAN_RE = /<span class="(script_[^"]+)">([^<]*)<\/span><span class="\1">([^<]*)<\/span>/g;

export function compactHighlightedHtml(html: string): string {
  if (!html) return html;
  let res = html.replace(EMPTY_SCRIPT_SPAN_RE, '');
  let prev: string;
  do {
    prev = res;
    res = res.replace(ADJACENT_SCRIPT_SPAN_RE, '<span class="$1">$2$3</span>');
  } while (res !== prev);
  return res;
}

/**
 * Highlights DenizenScript code returning inner HTML safe to place inside <code>...</code>.
 * Exact token classes match DenizenM-Meta's 4-theme palette (.script_key, .script_command, .script_tag, etc.).
 */
export function highlightDenizenInner(text: string): string {
  if (!text) return '';
  const cleaned = text.replace(/^\r?\n+|\r?\n+$/g, '');
  const escaped = escapeForHTML(cleaned);
  return compactHighlightedHtml(colorScript(escaped));
}

export function colorScript(text: string): string {
  const lines: (string | null)[] = text.split('\n');
  let lastKey = '';

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line === null) continue;

    const trimmedStart = line.trimStart();
    const trimmed = trimmedStart.trimEnd();

    if (trimmed.endsWith(':') && !trimmed.startsWith('-')) {
      lastKey = trimmed.slice(0, -1).toLowerCase();
    }

    if (trimmed.startsWith('-') && !trimmed.endsWith(':')) {
      const spaces = line.length - trimmedStart.length;
      while (i + 1 < lines.length) {
        const line2 = lines[i + 1];
        if (line2 === null) break;
        const trimmedStart2 = line2.trimStart();
        const spaces2 = line2.length - trimmedStart2.length;
        const trimmed2 = trimmedStart2.trimEnd();
        if (spaces2 > spaces && !trimmedStart2.startsWith('- ')) {
          line += '\n' + line2;
          lines[i] = null;
          i++;
          if (trimmed2.endsWith(':')) {
            break;
          }
        } else {
          break;
        }
      }
    }
    lines[i] = colorLine(line, lastKey);
  }

  return lines.filter((l): l is string => l !== null).join('\n');
}

function colorLine(line: string, lastKey: string): string {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const trimmedEnd = line.trimEnd();
  if (trimmedEnd.length !== line.length) {
    return colorLine(trimmedEnd, lastKey) + `<span class="script_bad_space">${line.slice(trimmedEnd.length)}</span>`;
  }
  const preSpaces = line.length - trimmed.length;

  if (trimmed.startsWith('#')) {
    const afterComment = trimmed.slice(1).trim();
    if (afterComment.length > 0) {
      if (CommentHeaderChars.has(afterComment[0])) {
        return `<span class="script_comment_header">${line}</span>`;
      }
      if (afterComment.toLowerCase().startsWith('todo')) {
        return `<span class="script_comment_todo">${line}</span>`;
      }
      if (afterComment[0] === '-') {
        return `<span class="script_comment_code">${line}</span>`;
      }
    }
    return `<span class="script_comment_normal">${line}</span>`;
  }

  if (trimmed.startsWith('-')) {
    let result = `<span class="script_normal">${line.slice(0, preSpaces + 1)}</span>`;
    if (DefiniteNotScriptKeys.has(lastKey)) {
      result += colorArgument(line.slice(preSpaces + 1), false, 'non-script');
      return result;
    }
    const appendColon = trimmed.endsWith(':');
    const workingTrimmed = appendColon ? trimmed.slice(0, -1) : trimmed;
    const afterDash = workingTrimmed.slice(1);
    if (afterDash.length !== 0) {
      const spaceIdx = afterDash.indexOf(' ', 1);
      const nlIdx = afterDash.indexOf('\n', 1);
      const commandEnd =
        spaceIdx === -1 ? nlIdx : nlIdx === -1 ? spaceIdx : Math.min(spaceIdx, nlIdx);
      const commandText = commandEnd === -1 ? afterDash : afterDash.slice(0, commandEnd);
      if (!afterDash.startsWith(' ')) {
        result += `<span class="script_bad_space">${commandText}</span>`;
        if (commandEnd !== -1) {
          result += colorArgument(
            afterDash.slice(commandEnd),
            false,
            'cmd:' + commandText.trim().replace(/^~/, '').toLowerCase()
          );
        }
      } else {
        if (commandText.includes("'") || commandText.includes('"') || commandText.includes('[')) {
          result += colorArgument(afterDash, false, 'non-cmd');
        } else {
          result += `<span class="script_command">${commandText}</span>`;
          if (commandEnd > 0) {
            result += colorArgument(
              afterDash.slice(commandEnd),
              true,
              'cmd:' + commandText.trim().replace(/^~/, '').toLowerCase()
            );
          }
        }
      }
    }
    if (appendColon) {
      result += '<span class="script_colon">:</span>';
    }
    return result;
  }

  if (line.endsWith(':')) {
    return `<span class="script_key">${line.slice(0, -1)}</span><span class="script_colon">:</span>`;
  }

  const colonIndex = line.indexOf(':');
  if (colonIndex !== -1) {
    const key = line.slice(0, colonIndex);
    return `<span class="script_key">${key}</span><span class="script_colon">:</span>${colorArgument(line.slice(colonIndex + 1), false, 'key:' + key)}`;
  }

  return `<span class="script_bad_space">${line}</span>`;
}

function hasClosingTagEnd(
  arg: string,
  startIndex: number,
  initialQuoted: boolean,
  initialQuoteMode: string,
  canQuote: boolean
): boolean {
  let paramCount = 0;
  let tagDepth = 0;

  for (let i = startIndex; i < arg.length; i++) {
    const c = arg[i];
    if (c === CHAR_TAG_START) {
      tagDepth++;
    } else if (c === CHAR_TAG_END) {
      if (tagDepth <= 1) return true;
      tagDepth--;
    } else if (c === '[') {
      paramCount++;
    } else if (c === ']' && paramCount > 0) {
      paramCount--;
    } else if (paramCount === 0) {
      if (canQuote && initialQuoted && c === initialQuoteMode) {
        return false;
      }
      if (c === ' ' || c === '\n') {
        return false;
      }
    }
  }
  return false;
}

function colorTag(tag: string): string {
  let output = '';
  let inTagCounter = 0;
  let tagStart = 0;
  let inTagParamCounter = 0;
  let defaultColor = 'tag';
  let lastColor = 0;

  for (let i = 0; i < tag.length; i++) {
    const c = tag[i];
    if (c === CHAR_TAG_START) {
      inTagCounter++;
      if (inTagCounter === 1) {
        output += `<span class="script_${defaultColor}">${tag.slice(lastColor, i)}</span>`;
        output += `<span class="script_tag">${CHAR_TAG_START}</span>`;
        lastColor = i + 1;
        defaultColor = 'tag';
        tagStart = i;
      }
    } else if (c === CHAR_TAG_END && inTagCounter > 0) {
      inTagCounter--;
      if (inTagCounter === 0) {
        output += colorTag(tag.slice(tagStart + 1, i));
        output += `<span class="script_tag">${tag.slice(i, i + 1)}</span>`;
        defaultColor = inTagParamCounter > 0 ? 'tag_param' : 'tag';
        lastColor = i + 1;
      }
    } else if (c === '[' && inTagCounter === 0) {
      inTagParamCounter++;
      if (inTagParamCounter === 1) {
        output += `<span class="script_${defaultColor}">${tag.slice(lastColor, i)}</span><span class="script_tag_param_bracket">[</span>`;
        lastColor = i + 1;
        defaultColor = i === 0 ? 'def_name' : 'tag_param';
      }
    } else if (c === ']' && inTagCounter === 0 && inTagParamCounter > 0) {
      inTagParamCounter--;
      if (inTagParamCounter === 0) {
        output += `<span class="script_${defaultColor}">${tag.slice(lastColor, i)}</span><span class="script_tag_param_bracket">]</span>`;
        defaultColor = 'tag';
        lastColor = i + 1;
      }
    } else if ((c === '.' || c === '|') && inTagCounter === 0 && inTagParamCounter === 0) {
      output += `<span class="script_${defaultColor}">${tag.slice(lastColor, i)}</span>`;
      lastColor = i + 1;
      output += `<span class="script_tag_dot">${tag.slice(i, i + 1)}</span>`;
    }
  }

  if (lastColor < tag.length) {
    output += `<span class="script_${defaultColor}">${tag.slice(lastColor)}</span>`;
  }
  return output;
}

function colorArgument(arg: string, canQuote: boolean, contextualLabel: string): string {
  arg = arg.replace(/&lt;/g, CHAR_TAG_START).replace(/&gt;/g, CHAR_TAG_END);
  let output = '';
  let quoted = false;
  let quoteMode = 'x';
  let inTagCounter = 0;
  let tagStart = 0;
  const referenceDefault = contextualLabel === 'key:definitions' ? 'def_name' : 'normal';
  let defaultColor = referenceDefault;
  let lastColor = 0;
  let spaces = 0;

  for (let i = 0; i < arg.length; i++) {
    const c = arg[i];
    if (canQuote && inTagCounter === 0 && (c === '"' || c === "'")) {
      if (quoted && c === quoteMode) {
        output += `<span class="script_${defaultColor}">${arg.slice(lastColor, i + 1)}</span>`;
        lastColor = i + 1;
        defaultColor = referenceDefault;
        quoted = false;
      } else if (!quoted) {
        output += `<span class="script_${defaultColor}">${arg.slice(lastColor, i)}</span>`;
        lastColor = i;
        quoted = true;
        defaultColor = c === '"' ? 'quote_double' : 'quote_single';
        quoteMode = c;
      }
    } else if (
      c === CHAR_TAG_START &&
      i + 1 < arg.length &&
      VALID_TAG_FIRST_CHAR.test(arg[i + 1]) &&
      (inTagCounter > 0 || hasClosingTagEnd(arg, i, quoted, quoteMode, canQuote))
    ) {
      inTagCounter++;
      if (inTagCounter === 1) {
        output += `<span class="script_${defaultColor}">${arg.slice(lastColor, i)}</span>`;
        output += `<span class="script_tag">${CHAR_TAG_START}</span>`;
        lastColor = i + 1;
        tagStart = i;
        defaultColor = 'tag';
      }
    } else if (c === CHAR_TAG_END && inTagCounter > 0) {
      inTagCounter--;
      if (inTagCounter === 0) {
        output += colorTag(arg.slice(tagStart + 1, i));
        output += `<span class="script_tag">${arg.slice(i, i + 1)}</span>`;
        defaultColor = quoted ? (quoteMode === '"' ? 'quote_double' : 'quote_single') : referenceDefault;
        lastColor = i + 1;
      }
    } else if (inTagCounter === 0 && c === '|' && contextualLabel === 'key:definitions') {
      output += `<span class="script_${defaultColor}">${arg.slice(lastColor, i)}</span><span class="script_normal">|</span>`;
      lastColor = i + 1;
    } else if (inTagCounter === 0 && c === ':' && DeffableCommandLabels.has(contextualLabel)) {
      const part = arg.slice(lastColor, i);
      if (part.startsWith('def.') && !part.includes(CHAR_TAG_START) && !part.includes(' ')) {
        output += `<span class="script_${defaultColor}">def.</span><span class="script_def_name">${arg.slice(lastColor + 'def.'.length, i)}</span>`;
        lastColor = i;
      }
    } else if ((c === ' ' || c === '\n') && !quoted && canQuote && inTagCounter === 0) {
      output += `<span class="script_${defaultColor}">${arg.slice(lastColor, i)}</span>${c}`;
      lastColor = i + 1;
      if (!quoted) {
        inTagCounter = 0;
        defaultColor = referenceDefault;
        if (arg.slice(i + 1).length > 0 && arg[i + 1] !== ' ' && arg[i + 1] !== '\n') {
          spaces++;
        }
      }
      const nextSp = arg.indexOf(' ', i + 1);
      const nextNl = arg.indexOf('\n', i + 1);
      const nextSpace = nextSp === -1 ? nextNl : nextNl === -1 ? nextSp : Math.min(nextSp, nextNl);
      const nextArg = nextSpace === -1 ? arg.slice(i + 1) : arg.slice(i + 1, nextSpace);
      if (!quoted && canQuote && nextArg.length > 0) {
        if (IfOperators.has(nextArg) && IfCommandLabels.has(contextualLabel)) {
          output += `<span class="script_colon">${arg.slice(i + 1, i + 1 + nextArg.length)}</span>`;
          i += nextArg.length;
          lastColor = i + 1;
        } else if (
          nextArg.startsWith('as:') &&
          !nextArg.includes(CHAR_TAG_START) &&
          (contextualLabel === 'cmd:foreach' || contextualLabel === 'cmd:repeat')
        ) {
          output += `<span class="script_normal">as:</span><span class="script_def_name">${arg.slice(i + 1 + 'as:'.length, i + 1 + nextArg.length)}</span>`;
          i += nextArg.length;
          lastColor = i + 1;
        } else if (
          nextArg.startsWith('key:') &&
          !nextArg.includes(CHAR_TAG_START) &&
          contextualLabel === 'cmd:foreach'
        ) {
          output += `<span class="script_normal">key:</span><span class="script_def_name">${arg.slice(i + 1 + 'key:'.length, i + 1 + nextArg.length)}</span>`;
          i += nextArg.length;
          lastColor = i + 1;
        } else if (spaces === 1 && (contextualLabel === 'cmd:define' || contextualLabel === 'cmd:definemap')) {
          let colonIndex = nextArg.indexOf(':');
          if (colonIndex === -1) colonIndex = nextArg.length;
          const tagMark = nextArg.indexOf(CHAR_TAG_START);
          if (tagMark === -1 || tagMark > colonIndex) {
            const defSlice = arg.slice(i + 1, i + 1 + colonIndex);
            output += `<span class="script_def_name">${defSlice}</span>`;
            i += colonIndex;
            lastColor = i + 1;
            const argStart = defSlice[0];
            if (!quoted && canQuote && (argStart === '"' || argStart === "'")) {
              const quoteClosedInSlice = defSlice.length > 1 && defSlice.indexOf(argStart, 1) !== -1;
              if (!quoteClosedInSlice) {
                quoted = true;
                defaultColor = argStart === '"' ? 'quote_double' : 'quote_single';
                quoteMode = argStart;
              }
            }
          }
        }
      }
    }
  }

  if (lastColor < arg.length) {
    output += `<span class="script_${defaultColor}">${arg.slice(lastColor)}</span>`;
  }
  return output.replace(new RegExp(CHAR_TAG_START, 'g'), '&lt;').replace(new RegExp(CHAR_TAG_END, 'g'), '&gt;');
}

/** Lightweight syntax highlighter for JSON blocks using the same Meta theme variables. */
export function highlightJsonInner(raw: string): string {
  const escaped = escapeForHTML(raw.replace(/^\r?\n+|\r?\n+$/g, ''));
  return escaped.replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    (match, str, colon, boolVal, numVal) => {
      if (str) {
        if (colon) {
          return `<span class="script_key">${str}</span><span class="script_colon">${colon}</span>`;
        }
        return `<span class="script_quote_double">${str}</span>`;
      }
      if (boolVal) return `<span class="script_command">${boolVal}</span>`;
      if (numVal) return `<span class="script_tag">${numVal}</span>`;
      return match;
    }
  );
}

const JAVA_KEYWORDS = new Set([
  'public', 'private', 'protected', 'class', 'interface', 'enum', 'extends', 'implements',
  'static', 'final', 'void', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case',
  'default', 'break', 'continue', 'new', 'this', 'super', 'try', 'catch', 'finally', 'throw',
  'throws', 'import', 'package', 'boolean', 'int', 'long', 'double', 'float', 'byte', 'short',
  'char', 'var', 'true', 'false', 'null', 'instanceof', 'synchronized', 'abstract', 'override',
]);

/** Lightweight single-pass syntax highlighter for Java snippets (safe on already-escaped text). */
export function highlightJavaInner(raw: string): string {
  const escaped = escapeForHTML(raw.replace(/^\r?\n+|\r?\n+$/g, ''));
  return escaped.replace(
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[A-Za-z_][A-Za-z0-9_]*)|\b([A-Za-z_][A-Za-z0-9_]*)\b|\b(\d+(?:\.\d+)?[lLfFdD]?)\b/g,
    (match, comment, str, annot, ident, num) => {
      if (comment) return `<span class="script_comment_normal">${comment}</span>`;
      if (str) return `<span class="script_quote_double">${str}</span>`;
      if (annot) return `<span class="script_tag_param">${annot}</span>`;
      if (ident) {
        if (JAVA_KEYWORDS.has(ident)) return `<span class="script_command">${ident}</span>`;
        if (/^[A-Z][A-Za-z0-9_]*$/.test(ident)) return `<span class="script_key">${ident}</span>`;
        return ident;
      }
      if (num) return `<span class="script_tag">${num}</span>`;
      return match;
    }
  );
}

/** Lightweight highlighter for YAML blocks. */
export function highlightYamlInner(raw: string): string {
  const escaped = escapeForHTML(raw.replace(/^\r?\n+|\r?\n+$/g, ''));
  return escaped
    .split('\n')
    .map((line) => {
      if (/^\s*#/.test(line)) return `<span class="script_comment_normal">${line}</span>`;
      const m = /^(\s*-?\s*)([A-Za-z0-9_.-]+)(\s*:)(.*)$/.exec(line);
      if (m) {
        return `${m[1]}<span class="script_key">${m[2]}</span><span class="script_colon">${m[3]}</span>${m[4]}`;
      }
      return line;
    })
    .join('\n');
}

/** Lightweight single-pass highlighter for shell/bash snippets (safe on already-escaped text). */
export function highlightShellInner(raw: string): string {
  const escaped = escapeForHTML(raw.replace(/^\r?\n+|\r?\n+$/g, ''));
  return escaped
    .split('\n')
    .map((line) => {
      if (/^\s*#/.test(line)) return `<span class="script_comment_normal">${line}</span>`;
      return line.replace(
        /("(?:\\.|[^"\\])*"|'(?:[^'\\]|\\.)*')|(\$\{?[A-Za-z_][A-Za-z0-9_]*\}?)|((?:^|\s)--?[A-Za-z0-9][A-Za-z0-9_-]*)/g,
        (match, str, envVar, flag) => {
          if (str) return `<span class="script_quote_double">${str}</span>`;
          if (envVar) return `<span class="script_tag">${envVar}</span>`;
          if (flag) return `<span class="script_key">${flag}</span>`;
          return match;
        }
      );
    })
    .join('\n');
}
