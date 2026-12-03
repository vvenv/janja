import { indentCss } from './format-css';
import { indentJs } from './format-js';

/** HTML void elements — never take children, so they do not change indent. */
const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/**
 * Mark open/close so the body can be buffered. `pre` / `textarea` keep
 * whitespace; `script` / `style` are reindented (see body buffer below).
 */
const SENSITIVE = new Set(['pre', 'textarea', 'script', 'style']);

/** HTML elements whose bodies are reindented (not left raw). */
const REINDENT_HTML = new Set(['script', 'style']);

const DIR_OPEN = new Set([
  'if',
  'for',
  'macro',
  'block',
  'call',
  'capture',
  'with',
  'stylesheet',
]);

/** Directives whose bodies keep leading whitespace (like `<style>`). */
const DIR_SENSITIVE = new Set(['stylesheet']);

const DIR_MID = new Set(['else', 'elif', 'elseif', 'elsif']);

const DIR_CLOSE = new Set([
  'endif',
  'endfor',
  'endmacro',
  'endblock',
  'endcall',
  'endcapture',
  'endwith',
  'endstylesheet',
]);

export type HtmlFormatOptions = {
  tabWidth?: number;
  commentOpen: string;
  commentClose: string;
  directiveOpen: string;
  directiveClose: string;
  outputOpen: string;
  outputClose: string;
};

type Piece =
  | { kind: 'open'; sensitive?: string }
  | { kind: 'close'; sensitive?: string }
  | { kind: 'mid' }
  | { kind: 'other' };

/**
 * Reindent a template that already had its Janja tags normalised.
 * Only leading whitespace on each line changes; line breaks and
 * intra-line spacing stay put. Content inside pre/textarea is left alone;
 * `script` / `style` bodies are brace-reindented; `stylesheet` bodies are
 * formatted as an HTML fragment (so nested `<style>` gets CSS indent).
 */
export function indentHtml(source: string, options: HtmlFormatOptions) {
  const tabWidth = options.tabWidth ?? 2;
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);

  let depth = 0;
  let sensitive: string | null = null;
  /** Raw lines inside a reindented body (`stylesheet` / `script` / `style`). */
  let bodyBuf: string[] | null = null;

  const out: string[] = [];

  /** Open `{{#` comment: inner lines are never scanned for pieces. */
  const state = { inComment: false };

  for (const line of lines) {
    const leading = line.match(/^[ \t]*/)?.[0].length ?? 0;
    const content = line.slice(leading);
    const { pieces, prefixClosers } = scanLine(content, options, state);
    const activeSensitive = sensitive;
    const closesSensitive =
      activeSensitive !== null &&
      pieces.some(
        (piece) =>
          piece.kind === 'close' && piece.sensitive === activeSensitive,
      );
    const reindentBody =
      activeSensitive === 'stylesheet' ||
      (activeSensitive !== null && REINDENT_HTML.has(activeSensitive));

    if (reindentBody && !closesSensitive) {
      // Do not applyDepth: bodies may contain nested Janja if/for tags.
      (bodyBuf ??= []).push(line);

      continue;
    }

    if (bodyBuf && closesSensitive && reindentBody) {
      // stylesheet: same column as the tags; script/style: one level inside.
      const baseDepth =
        activeSensitive === 'stylesheet' ? Math.max(0, depth - 1) : depth;
      const raw = bodyBuf.join(eol);
      const formatted =
        activeSensitive === 'stylesheet'
          ? indentHtml(raw, options)
          : activeSensitive === 'style'
            ? indentCss(raw, tabWidth)
            : indentJs(raw, tabWidth);

      for (const bodyLine of formatted.split(/\r?\n/)) {
        out.push(bodyLine.length === 0 ? '' : pad.repeat(baseDepth) + bodyLine);
      }

      bodyBuf = null;
    } else if (sensitive && !closesSensitive) {
      out.push(line);
      applyDepth(pieces);

      continue;
    }

    const lineDepth = Math.max(0, depth - prefixClosers);

    out.push(content.length === 0 ? '' : pad.repeat(lineDepth) + content);
    applyDepth(pieces);
  }

  // split() keeps a final empty string when the source already ends in a
  // newline, so join() alone preserves that trailing newline — do not add
  // another one or each format grows an extra blank line.
  return out.join(eol);

  function applyDepth(pieces: Piece[]) {
    for (const piece of pieces) {
      if (piece.kind === 'open') {
        depth += 1;

        if (piece.sensitive && !sensitive) {
          ({ sensitive } = piece);
        }
      } else if (piece.kind === 'close') {
        depth = Math.max(0, depth - 1);

        if (piece.sensitive && sensitive === piece.sensitive) {
          sensitive = null;
        }
      } else if (piece.kind === 'mid') {
        // net zero: close one branch, open the next
      }
    }
  }
}

function scanLine(
  line: string,
  options: HtmlFormatOptions,
  state: { inComment: boolean },
): { pieces: Piece[]; prefixClosers: number } {
  const pieces: Piece[] = [];

  let prefixClosers = 0;
  let atPrefix = true;
  let i = 0;

  if (state.inComment) {
    const close = line.indexOf(options.commentClose);

    if (close === -1) {
      return { pieces, prefixClosers };
    }

    state.inComment = false;
    i = close + options.commentClose.length;
  }

  while (i < line.length) {
    if (/\s/.test(line[i]!)) {
      i += 1;

      continue;
    }

    if (line.startsWith(options.commentOpen, i)) {
      const close = line.indexOf(
        options.commentClose,
        i + options.commentOpen.length,
      );

      // Comment runs past this line; the rest is comment text
      if (close === -1) {
        state.inComment = true;

        return { pieces, prefixClosers };
      }

      atPrefix = false;
      i = close + options.commentClose.length;

      continue;
    }

    const next = readAt(line, i, options);

    if (!next) {
      // Plain text ends the leading-closer prefix
      atPrefix = false;
      i += 1;

      continue;
    }

    if (next.piece) {
      pieces.push(next.piece);

      if (
        atPrefix &&
        (next.piece.kind === 'close' || next.piece.kind === 'mid')
      ) {
        prefixClosers += 1;
      } else {
        atPrefix = false;
      }
    } else {
      // Comment / output / unknown directive sitting in the prefix
      atPrefix = false;
    }

    i = next.end;
  }

  return { pieces, prefixClosers };
}

function readAt(
  line: string,
  i: number,
  options: HtmlFormatOptions,
): { end: number; piece?: Piece } | null {
  const { directiveOpen, outputOpen } = options;

  if (line.startsWith(outputOpen, i)) {
    return {
      end: endOfDelimited(line, i + outputOpen.length, options.outputClose),
    };
  }

  if (line.startsWith(directiveOpen, i)) {
    return readDirective(line, i, options);
  }

  if (line.startsWith('<!--', i)) {
    const close = line.indexOf('-->', i + 4);

    return { end: close === -1 ? line.length : close + 3 };
  }

  if (line[i] === '<') {
    return readHtmlTag(line, i, options);
  }

  return null;
}

function readDirective(
  line: string,
  start: number,
  options: HtmlFormatOptions,
): { end: number; piece?: Piece } {
  const { directiveOpen, directiveClose } = options;
  const end = endOfDelimited(
    line,
    start + directiveOpen.length,
    directiveClose,
  );
  const inner = line.slice(
    start + directiveOpen.length,
    end - directiveClose.length,
  );
  const name = inner
    .replace(/^\s*-?\s*/, '')
    .match(/^([A-Za-z_]\w*)/)?.[1]
    ?.toLowerCase();

  if (!name) {
    return { end };
  }

  if (DIR_CLOSE.has(name)) {
    const base = name.startsWith('end') ? name.slice(3) : name;

    return {
      end,
      piece: {
        kind: 'close',
        sensitive: DIR_SENSITIVE.has(base) ? base : undefined,
      },
    };
  }

  if (DIR_MID.has(name)) {
    return { end, piece: { kind: 'mid' } };
  }

  if (DIR_OPEN.has(name)) {
    return {
      end,
      piece: {
        kind: 'open',
        sensitive: DIR_SENSITIVE.has(name) ? name : undefined,
      },
    };
  }

  return { end };
}

function readHtmlTag(
  line: string,
  start: number,
  options: HtmlFormatOptions,
): { end: number; piece?: Piece } {
  if (line.startsWith('</', start)) {
    let i = start + 2;

    while (i < line.length && /\s/.test(line[i]!)) {
      i += 1;
    }

    const nameStart = i;

    while (i < line.length && /[A-Za-z0-9:-]/.test(line[i]!)) {
      i += 1;
    }

    const name = line.slice(nameStart, i).toLowerCase();
    const end = endOfHtmlTag(line, i, options);

    if (!name || VOID.has(name)) {
      return { end };
    }

    return {
      end,
      piece: {
        kind: 'close',
        sensitive: SENSITIVE.has(name) ? name : undefined,
      },
    };
  }

  if (line.startsWith('<!', start) || line.startsWith('<?', start)) {
    return { end: endOfHtmlTag(line, start + 2, options) };
  }

  let i = start + 1;

  while (i < line.length && /\s/.test(line[i]!)) {
    i += 1;
  }

  const nameStart = i;

  while (i < line.length && /[A-Za-z0-9:-]/.test(line[i]!)) {
    i += 1;
  }

  const name = line.slice(nameStart, i).toLowerCase();
  const end = endOfHtmlTag(line, i, options);
  const raw = line.slice(start, end);
  const selfClosing = /\/\s*>$/.test(raw) || VOID.has(name);

  if (!name || selfClosing) {
    return { end };
  }

  return {
    end,
    piece: {
      kind: 'open',
      sensitive: SENSITIVE.has(name) ? name : undefined,
    },
  };
}

/**
 * Find the `>` that ends an HTML tag, skipping quotes and Janja tags
 * (so `class="{{ if a > b }}x{{ endif }}"` does not end early).
 */
function endOfHtmlTag(
  line: string,
  from: number,
  options: HtmlFormatOptions,
): number {
  let i = from;
  let quote: '"' | "'" | null = null;

  while (i < line.length) {
    const c = line[i]!;

    if (quote) {
      if (c === quote) {
        quote = null;
      } else {
        const skipped = trySkipJanja(line, i, options);

        if (skipped !== null) {
          i = skipped;

          continue;
        }
      }

      i += 1;

      continue;
    }

    const skipped = trySkipJanja(line, i, options);

    if (skipped !== null) {
      i = skipped;

      continue;
    }

    if (c === '"' || c === "'") {
      quote = c;
      i += 1;

      continue;
    }

    if (c === '>') {
      return i + 1;
    }

    i += 1;
  }

  return line.length;
}

function trySkipJanja(
  line: string,
  i: number,
  options: HtmlFormatOptions,
): number | null {
  const {
    commentOpen,
    commentClose,
    outputOpen,
    outputClose,
    directiveOpen,
    directiveClose,
  } = options;

  if (line.startsWith(commentOpen, i)) {
    return endOfDelimited(line, i + commentOpen.length, commentClose);
  }

  if (line.startsWith(outputOpen, i)) {
    return endOfDelimited(line, i + outputOpen.length, outputClose);
  }

  if (line.startsWith(directiveOpen, i)) {
    return endOfDelimited(line, i + directiveOpen.length, directiveClose);
  }

  return null;
}

function endOfDelimited(line: string, from: number, close: string): number {
  const idx = line.indexOf(close, from);

  return idx === -1 ? line.length : idx + close.length;
}
