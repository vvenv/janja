import {
  findHtmlTagEnd,
  type HtmlFormatOptions,
  trySkipJanja,
} from './format-html-scan';

const DIRECTIVE_OPEN = new Set([
  'if',
  'for',
  'macro',
  'block',
  'call',
  'capture',
  'with',
  'stylesheet',
]);
const DIRECTIVE_MID = new Set(['else', 'elif', 'elseif', 'elsif']);
const DIRECTIVE_CLOSE = new Set([
  'endif',
  'endfor',
  'endmacro',
  'endblock',
  'endcall',
  'endcapture',
  'endwith',
  'endstylesheet',
]);

type DirectiveRole = 'open' | 'mid' | 'close' | 'other';

export type HtmlAttrGroup =
  | { kind: 'attr'; text: string }
  | { kind: 'other'; text: string }
  | {
      kind: 'block';
      branches: { head: string; children: HtmlAttrGroup[] }[];
      close: string | null;
      raw: string;
    };

export interface HtmlStartTag {
  /** `<tag` up to the end of the tag name. */
  opener: string;
  /** Attribute groups between the tag name and the closing delimiter. */
  groups: HtmlAttrGroup[];
  /** `>` or `/>`. */
  close: '>' | '/>';
  /** Content after the closing delimiter on the same line. */
  trailing: string;
  /** Index one past the closing `>` in the line. */
  end: number;
}

export interface HtmlAttrLine {
  /** Indent levels under the opening tag. */
  offset: number;
  text: string;
}

type TagItem =
  | { kind: 'attr'; start: number; end: number }
  | {
      kind: 'janja';
      start: number;
      end: number;
      role: DirectiveRole;
    };

/**
 * Parse an opening tag starting at `from`. The input may span lines; the
 * trailing text is whatever follows the closing `>` on that same line.
 * Returns null for closing tags and comments.
 */
export function parseStartTag(
  line: string,
  options: HtmlFormatOptions,
  from = 0,
): HtmlStartTag | null {
  const name =
    line[from] === '<'
      ? line.slice(from).match(/^<([A-Za-z][A-Za-z0-9:-]*)/)
      : null;

  if (!name) {
    return null;
  }

  const nameEnd = from + name[0].length;
  const end = findHtmlTagEnd(line, options, nameEnd);

  if (end === null) {
    return null;
  }

  let inner = line.slice(nameEnd, end - 1);

  const selfClosing = /\/\s*$/.test(inner);

  if (selfClosing) {
    inner = inner.replace(/\/\s*$/, '');
  }

  return {
    opener: line.slice(from, nameEnd),
    groups: groupAttributes(inner, options),
    close: selfClosing ? '/>' : '>',
    trailing: line.slice(end),
    end,
  };
}

/**
 * Lay out attribute groups under an opening tag. A Janja block stays on one
 * line when it fits; otherwise its branches and children are put on their own
 * lines by nesting depth.
 */
export function layoutOpeningTag(
  opener: string,
  groups: HtmlAttrGroup[],
  close: '>' | '/>',
  trailing: string,
  lineDepth: number,
  tabWidth: number,
  printWidth: number,
  keepFirstHint: boolean,
): HtmlAttrLine[] {
  const [firstGroup] = groups;
  const keepFirstAttr =
    keepFirstHint &&
    firstGroup?.kind === 'attr' &&
    lineDepth * tabWidth + opener.length + 1 + firstGroup.text.length <=
      printWidth;
  const lines: HtmlAttrLine[] = [
    {
      offset: 0,
      text: keepFirstAttr ? `${opener} ${firstGroup.text}` : opener,
    },
    ...layoutAttrGroups(
      keepFirstAttr ? groups.slice(1) : groups,
      lineDepth,
      tabWidth,
      printWidth,
    ),
    {
      offset: trailing.trim() === '' ? 0 : 1,
      text: close + trailing,
    },
  ];

  return lines;
}

export function layoutAttrGroups(
  groups: HtmlAttrGroup[],
  lineDepth: number,
  tabWidth: number,
  printWidth: number,
): HtmlAttrLine[] {
  const lines: HtmlAttrLine[] = [];

  const visit = (nodes: HtmlAttrGroup[], offset: number) => {
    for (const node of nodes) {
      if (node.kind !== 'block') {
        lines.push({ offset, text: node.text });

        continue;
      }

      if ((lineDepth + offset) * tabWidth + node.raw.length <= printWidth) {
        lines.push({ offset, text: node.raw });

        continue;
      }

      for (const branch of node.branches) {
        lines.push({ offset, text: branch.head });
        visit(branch.children, offset + 1);
      }

      if (node.close !== null) {
        lines.push({ offset, text: node.close });
      }
    }
  };

  visit(groups, 1);

  return lines;
}

/**
 * The role of a line that consists of a single Janja tag, or null when the
 * line has other content as well.
 */
export function directiveOnlyLine(
  content: string,
  options: HtmlFormatOptions,
): DirectiveRole | null {
  const end = trySkipJanja(content, 0, options);

  if (end === null || content.slice(end).trim() !== '') {
    return null;
  }

  return directiveRole(content.slice(0, end), options);
}

/** True when a Janja tag starts at `i`. */
function startsJanja(
  text: string,
  i: number,
  options: HtmlFormatOptions,
): boolean {
  return (
    text.startsWith(options.commentOpen, i) ||
    text.startsWith(options.outputOpen, i) ||
    text.startsWith(options.directiveOpen, i)
  );
}

function directiveRole(
  text: string,
  options: HtmlFormatOptions,
): DirectiveRole {
  if (
    text.startsWith(options.commentOpen) ||
    text.startsWith(options.outputOpen)
  ) {
    return 'other';
  }

  if (!text.startsWith(options.directiveOpen)) {
    return 'other';
  }

  const body = text.endsWith(options.directiveClose)
    ? text.slice(
        options.directiveOpen.length,
        text.length - options.directiveClose.length,
      )
    : text.slice(options.directiveOpen.length);
  const name = body
    .replace(/^\s*-?\s*/, '')
    .match(/^([A-Za-z_]\w*)/)?.[1]
    ?.toLowerCase();

  if (!name) {
    return 'other';
  }

  if (DIRECTIVE_OPEN.has(name)) {
    return 'open';
  }

  if (DIRECTIVE_MID.has(name)) {
    return 'mid';
  }

  if (DIRECTIVE_CLOSE.has(name)) {
    return 'close';
  }

  return 'other';
}

/**
 * Scan tag attributes and standalone Janja tags (outside quotes). Whitespace
 * inside quotes and Janja tags stays part of the token.
 */
function scanTagItems(inner: string, options: HtmlFormatOptions): TagItem[] {
  const items: TagItem[] = [];

  let i = 0;

  while (i < inner.length) {
    while (i < inner.length && /\s/.test(inner[i]!)) {
      i += 1;
    }

    if (i >= inner.length) {
      break;
    }

    const janjaEnd = trySkipJanja(inner, i, options);

    if (janjaEnd !== null) {
      items.push({
        kind: 'janja',
        start: i,
        end: janjaEnd,
        role: directiveRole(inner.slice(i, janjaEnd), options),
      });
      i = janjaEnd;

      continue;
    }

    const start = i;

    // Attribute name: up to whitespace, `=` or a Janja tag glued after a
    // boolean attribute.
    while (
      i < inner.length &&
      !/\s/.test(inner[i]!) &&
      inner[i] !== '=' &&
      !startsJanja(inner, i, options)
    ) {
      i += 1;
    }

    if (i < inner.length && inner[i] === '=') {
      i += 1;

      while (i < inner.length && /\s/.test(inner[i]!)) {
        i += 1;
      }

      const quote = inner[i];

      if (quote === '"' || quote === "'") {
        i += 1;

        while (i < inner.length) {
          if (inner[i] === quote) {
            i += 1;

            break;
          }

          const skipped = trySkipJanja(inner, i, options);

          if (skipped !== null) {
            i = skipped;

            continue;
          }

          i += 1;
        }
      } else {
        while (i < inner.length) {
          const skipped = trySkipJanja(inner, i, options);

          if (skipped !== null) {
            i = skipped;

            continue;
          }

          if (/\s/.test(inner[i]!)) {
            break;
          }

          i += 1;
        }
      }
    }

    items.push({ kind: 'attr', start, end: i });
  }

  return items;
}

/**
 * Group attributes into a tree so a Janja block wrapping attributes (for
 * example `{{ if a }} hidden{{ endif }}`) stays together and can be broken by
 * directive nesting when it is too long.
 */
function groupAttributes(
  inner: string,
  options: HtmlFormatOptions,
): HtmlAttrGroup[] {
  const items = scanTagItems(inner, options);

  let index = 0;

  const parseNodes = (
    stopAtTerminator: boolean,
  ): {
    nodes: HtmlAttrGroup[];
    terminator?: { role: 'mid' | 'close'; text: string; end: number };
    end: number;
  } => {
    const nodes: HtmlAttrGroup[] = [];

    let end = 0;

    while (index < items.length) {
      const item = items[index]!;

      if (item.kind === 'attr') {
        nodes.push({ kind: 'attr', text: inner.slice(item.start, item.end) });
        ({ end } = item);
        index += 1;

        continue;
      }

      const raw = inner.slice(item.start, item.end);

      if (stopAtTerminator && (item.role === 'mid' || item.role === 'close')) {
        index += 1;

        return {
          nodes,
          terminator: { role: item.role, text: raw.trim(), end: item.end },
          end: item.end,
        };
      }

      if (item.role === 'open') {
        const { start } = item;

        let lastEnd = item.end;
        let head = raw.trim();

        const branches: { head: string; children: HtmlAttrGroup[] }[] = [];

        let close: string | null = null;

        index += 1;

        while (true) {
          const parsed = parseNodes(true);

          branches.push({ head, children: parsed.nodes });
          lastEnd = Math.max(lastEnd, parsed.end);

          if (!parsed.terminator) {
            break;
          }

          if (parsed.terminator.role === 'close') {
            close = parsed.terminator.text;

            break;
          }

          head = parsed.terminator.text;
        }

        const blockRaw = inner.slice(start, lastEnd).trim();

        nodes.push({
          kind: 'block',
          branches,
          close,
          raw: blockRaw.includes('\n')
            ? blockRaw.replace(/\s+/g, ' ')
            : blockRaw,
        });
        end = lastEnd;

        continue;
      }

      nodes.push({ kind: 'other', text: raw.trim() });
      ({ end } = item);
      index += 1;
    }

    return { nodes, end };
  };

  return parseNodes(false).nodes;
}
