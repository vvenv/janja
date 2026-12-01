import { indentCss } from './format-css';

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

/** Preserve inner whitespace exactly (like Prettier raw nodes). */
const SENSITIVE = new Set(['pre', 'textarea', 'script', 'style']);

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
 * intra-line spacing stay put. Content inside pre/textarea/script/style
 * is left alone; the closing tag of those elements is still reindented.
 * `stylesheet` bodies are reindented as CSS (brace depth), not as HTML.
 */
export function indentHtml(source: string, options: HtmlFormatOptions) {
  const tabWidth = options.tabWidth ?? 2;
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);

  let depth = 0;
  let sensitive: string | null = null;
  /** Raw lines accumulated inside `{{ stylesheet }}` … `{{ endstylesheet }}`. */
  let stylesheetBuf: string[] | null = null;

  const out: string[] = [];

  for (const line of lines) {
    const leading = line.match(/^[ \t]*/)?.[0].length ?? 0;
    const content = line.slice(leading);
    const { pieces, prefixClosers } = scanLine(content, options);
    const activeSensitive = sensitive;
    const closesSensitive =
      activeSensitive !== null &&
      pieces.some(
        (piece) =>
          piece.kind === 'close' && piece.sensitive === activeSensitive,
      );

    if (sensitive === 'stylesheet' && !closesSensitive) {
      (stylesheetBuf ??= []).push(line);
      applyDepth(pieces);

      continue;
    }

    if (stylesheetBuf && closesSensitive && activeSensitive === 'stylesheet') {
      // CSS sits at the same column as `{{ stylesheet }}`, not one level in.
      const baseDepth = Math.max(0, depth - 1);
      const formatted = indentCss(stylesheetBuf.join(eol), tabWidth);

      for (const cssLine of formatted.split(/\r?\n/)) {
        out.push(cssLine.length === 0 ? '' : pad.repeat(baseDepth) + cssLine);
      }

      stylesheetBuf = null;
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
): { pieces: Piece[]; prefixClosers: number } {
  const pieces: Piece[] = [];

  let prefixClosers = 0;
  let atPrefix = true;
  let i = 0;

  while (i < line.length) {
    if (/\s/.test(line[i]!)) {
      i += 1;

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
  const { commentOpen, directiveOpen, outputOpen } = options;

  if (line.startsWith(commentOpen, i)) {
    return {
      end: endOfDelimited(line, i + commentOpen.length, options.commentClose),
    };
  }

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
