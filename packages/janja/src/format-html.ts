import { indentCss } from './format-css';
import {
  findHtmlTagEnd,
  type HtmlFormatOptions,
  type Piece,
  scanLine,
  startsMultilineHtmlTag,
} from './format-html-scan';
import { indentJs } from './format-js';

export type { HtmlFormatOptions } from './format-html-scan';

/** HTML elements whose bodies are reindented (not left raw). */
const REINDENT_HTML = new Set(['script', 'style']);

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
  // Attribute lines sit one level under the tag; its closing delimiter aligns
  // with the opener. `openedElement` lets a split self-closing custom tag undo
  // the depth counted when its first line was scanned.
  let multilineTag: { baseDepth: number; openedElement: boolean } | null = null;
  /** Raw lines inside a reindented body (`stylesheet` / `script` / `style`). */
  let bodyBuf: string[] | null = null;

  const out: string[] = [];

  /** Open `{{#` comment: inner lines are never scanned for pieces. */
  const state = { inComment: false };

  for (const line of lines) {
    const leading = line.match(/^[ \t]*/)?.[0].length ?? 0;
    const content = line.slice(leading);

    if (multilineTag) {
      const tagEnd = findHtmlTagEnd(content, options);
      const delimiterOnly = /^(?:\/\s*)?>\s*$/.test(content);
      const lineDepth = multilineTag.baseDepth + (delimiterOnly ? 0 : 1);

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
    const continuesSelfClosingTag = /^\/\s*>\s*$/.test(content);

    out.push(content.length === 0 ? '' : pad.repeat(lineDepth) + content);
    applyDepth(pieces);

    if (!state.inComment && startsMultilineHtmlTag(content, options)) {
      multilineTag = {
        baseDepth: lineDepth,
        openedElement: pieces.some((piece) => piece.kind === 'open'),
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
