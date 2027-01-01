import { indentCss } from './format-css';
import {
  findHtmlTagEnd,
  type HtmlFormatOptions,
  type Piece,
  scanLine,
  startsMultilineHtmlTag,
} from './format-html-scan';
import {
  directiveOnlyLine,
  layoutOpeningTag,
  parseStartTag,
} from './format-html-tag';
import { indentJs } from './format-js';

export type { HtmlFormatOptions } from './format-html-scan';

/** HTML elements whose bodies are reindented (not left raw). */
const REINDENT_HTML = new Set(['script', 'style']);

interface MultilineTag {
  baseDepth: number;
  openedElement: boolean;
  directiveDepth: number;
}

interface PendingTag {
  baseDepth: number;
  openedElement: boolean;
  firstOnOpener: boolean;
  lines: string[];
}

/** True when a line opens an HTML tag that continues on a later line. */
function opensMultilineTag(
  content: string,
  inComment: boolean,
  wrapped: boolean,
  options: HtmlFormatOptions,
): boolean {
  return !wrapped && !inComment && startsMultilineHtmlTag(content, options);
}

function makePendingTag(
  content: string,
  baseDepth: number,
  openedElement: boolean,
): PendingTag {
  const name = content.match(/^<[A-Za-z][A-Za-z0-9:-]*/);

  return {
    baseDepth,
    openedElement,
    firstOnOpener: name !== null && content.slice(name[0].length).trim() !== '',
    lines: [content],
  };
}

/** Lay out a multiline opening tag collected across source lines. */
function formatBufferedTag(
  pendingTag: PendingTag,
  options: HtmlFormatOptions,
  tabWidth: number,
  printWidth: number,
): { lines: string[]; close: '>' | '/>'; trailing: string } {
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const tag = parseStartTag(pendingTag.lines.join('\n'), options);

  if (!tag) {
    return {
      lines: pendingTag.lines.map((line) =>
        line.length === 0 ? '' : pad.repeat(pendingTag.baseDepth) + line,
      ),
      close: '>',
      trailing: '',
    };
  }

  return {
    lines: layoutOpeningTag(
      tag.opener,
      tag.groups,
      tag.close,
      tag.trailing,
      pendingTag.baseDepth,
      tabWidth,
      printWidth,
      pendingTag.firstOnOpener,
    ).map(
      (tagLine) =>
        pad.repeat(pendingTag.baseDepth + tagLine.offset) + tagLine.text,
    ),
    close: tag.close,
    trailing: tag.trailing,
  };
}

/**
 * Indent one continuation line of a multiline opening tag. Lines that are a
 * single Janja block directive move the indentation depth for the lines under
 * them.
 */
function multilineTagLineDepth(
  multilineTag: MultilineTag,
  content: string,
  delimiterOnly: boolean,
  options: HtmlFormatOptions,
): number {
  const directive = delimiterOnly ? null : directiveOnlyLine(content, options);

  let { directiveDepth } = multilineTag;

  if (directive === 'close' || directive === 'mid') {
    directiveDepth = Math.max(0, directiveDepth - 1);

    if (directive === 'close') {
      multilineTag.directiveDepth = directiveDepth;
    }
  }

  const lineDepth =
    multilineTag.baseDepth + (delimiterOnly ? 0 : 1 + directiveDepth);

  if (directive === 'open') {
    multilineTag.directiveDepth += 1;
  }

  return lineDepth;
}

/**
 * Reindent a template that already had its Janja tags normalised.
 * Existing line breaks and intra-line spacing stay put, except that a
 * line-leading opening tag longer than `printWidth` has its attributes
 * split one per line. Content inside pre/textarea is left alone;
 * `script` / `style` bodies are brace-reindented; `stylesheet` bodies are
 * formatted as an HTML fragment (so nested `<style>` gets CSS indent).
 */
export function indentHtml(source: string, options: HtmlFormatOptions) {
  const tabWidth = options.tabWidth ?? 2;
  const printWidth = options.printWidth ?? 80;
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);

  let depth = 0;
  let sensitive: string | null = null;
  // Attribute lines sit one level under the tag; its closing delimiter aligns
  // with the opener. `openedElement` lets a split self-closing custom tag undo
  // the depth counted when its first line was scanned.
  let multilineTag: MultilineTag | null = null;
  /** Multiline opening tag being collected before laying out its attributes. */
  let pendingTag: PendingTag | null = null;
  /** Raw lines inside a reindented body (`stylesheet` / `script` / `style`). */
  let bodyBuf: string[] | null = null;

  const out: string[] = [];

  /** Open `{{#` comment: inner lines are never scanned for pieces. */
  const state = { inComment: false };

  for (const line of lines) {
    const leading = line.match(/^[ \t]*/)?.[0].length ?? 0;
    const content = line.slice(leading);

    if (pendingTag) {
      pendingTag.lines.push(content);

      if (findHtmlTagEnd(content, options) !== null) {
        const formatted = formatBufferedTag(
          pendingTag,
          options,
          tabWidth,
          printWidth,
        );

        out.push(...formatted.lines);

        if (pendingTag.openedElement && formatted.close === '/>') {
          depth = Math.max(0, depth - 1);
        }

        if (formatted.trailing) {
          applyDepth(scanLine(formatted.trailing, options, state).pieces);
        }

        pendingTag = null;
      }

      continue;
    }

    if (multilineTag) {
      const tagEnd = findHtmlTagEnd(content, options);
      const delimiterOnly = /^(?:\/\s*)?>\s*$/.test(content);
      const lineDepth = multilineTagLineDepth(
        multilineTag,
        content,
        delimiterOnly,
        options,
      );

      out.push(content.length === 0 ? '' : pad.repeat(lineDepth) + content);

      if (tagEnd !== null) {
        if (
          multilineTag.openedElement &&
          /\/\s*>\s*$/.test(content.slice(0, tagEnd))
        ) {
          depth = Math.max(0, depth - 1);
        }

        multilineTag = null;

        // The final attribute line can also contain Janja output and/or an
        // element close (for example `>{{= value }}</p>`). Keep scanning that
        // suffix so it updates depth for the following template lines.
        const trailing = content.slice(tagEnd);

        if (trailing) {
          applyDepth(scanLine(trailing, options, state).pieces);
        }
      }

      continue;
    }

    const wasInComment = state.inComment;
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
    const indent = pad.repeat(lineDepth);
    const continuesSelfClosingTag = /^\/\s*>\s*$/.test(content);
    const tag =
      !wasInComment && !state.inComment && printWidth > 0 && content[0] === '<'
        ? parseStartTag(content, options)
        : null;
    const wrapTag =
      tag &&
      (tag.groups.length >= 2 ||
        tag.groups.some((group) => group.kind === 'block')) &&
      indent.length + tag.end > printWidth
        ? tag
        : null;

    const multilineStart = opensMultilineTag(
      content,
      state.inComment,
      Boolean(wrapTag),
      options,
    );

    if (multilineStart && printWidth > 0) {
      pendingTag = makePendingTag(
        content,
        lineDepth,
        pieces.some((piece) => piece.kind === 'open'),
      );
      applyDepth(pieces);

      continue;
    }

    if (wrapTag) {
      for (const attrLine of layoutOpeningTag(
        wrapTag.opener,
        wrapTag.groups,
        wrapTag.close,
        wrapTag.trailing,
        lineDepth,
        tabWidth,
        printWidth,
        true,
      )) {
        out.push(pad.repeat(lineDepth + attrLine.offset) + attrLine.text);
      }
    } else {
      out.push(content.length === 0 ? '' : indent + content);
    }

    applyDepth(pieces);

    if (multilineStart) {
      multilineTag = {
        baseDepth: lineDepth,
        openedElement: pieces.some((piece) => piece.kind === 'open'),
        directiveDepth: 0,
      };
    }

    // The opening `<tag` was counted on an earlier line. A standalone `/>`
    // closes that element after this continuation line has been indented.
    if (continuesSelfClosingTag) {
      depth = Math.max(0, depth - 1);
    }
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
