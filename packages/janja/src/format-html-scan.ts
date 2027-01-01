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
  /** Wrap opening tag attributes past this width (default 80, 0 disables). */
  printWidth?: number;
  commentOpen: string;
  commentClose: string;
  directiveOpen: string;
  directiveClose: string;
  outputOpen: string;
  outputClose: string;
};

export type Piece =
  | { kind: 'open'; sensitive?: string }
  | { kind: 'close'; sensitive?: string }
  | { kind: 'mid' }
  | { kind: 'other' };

/** Find the closing `>` of a tag on a line, excluding Janja tags and quotes. */
export function findHtmlTagEnd(
  line: string,
  options: HtmlFormatOptions,
  from = 0,
): number | null {
  const end = endOfHtmlTag(`${line} `, from, options);

  return end <= line.length ? end : null;
}

/** True when a line starts an HTML opening tag that continues on later lines. */
export function startsMultilineHtmlTag(
  line: string,
  options: HtmlFormatOptions,
): boolean {
  const start = line.match(/^\s*<[A-Za-z][A-Za-z0-9:-]*/);

  return Boolean(
    start && findHtmlTagEnd(line, options, start[0].length) === null,
  );
}

/** Scan one line for HTML and Janja constructs that affect indentation. */
export function scanLine(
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

export function trySkipJanja(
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
