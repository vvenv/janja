import {
  findHtmlTagEnd,
  type HtmlFormatOptions,
  trySkipJanja,
} from './format-html-scan';

export interface HtmlStartTag {
  /** `<tag` up to the end of the tag name. */
  opener: string;
  /** Attribute chunks between the tag name and the closing delimiter. */
  attrs: string[];
  /** `>` or `/>`. */
  close: '>' | '/>';
  /** Content after the closing delimiter on the same line. */
  trailing: string;
  /** Index one past the closing `>` in the line. */
  end: number;
}

/**
 * Parse an opening tag that starts at `from` and ends on the same line.
 * Returns null for closing tags, comments and tags that continue on a later
 * line.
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
    attrs: splitAttributes(inner, options),
    close: selfClosing ? '/>' : '>',
    trailing: line.slice(end),
    end,
  };
}

/** Split tag attributes on whitespace outside quotes and Janja tags. */
function splitAttributes(inner: string, options: HtmlFormatOptions): string[] {
  const attrs: string[] = [];

  let i = 0;

  while (i < inner.length) {
    while (i < inner.length && /\s/.test(inner[i]!)) {
      i += 1;
    }

    if (i >= inner.length) {
      break;
    }

    const start = i;

    let quote: '"' | "'" | null = null;

    while (i < inner.length) {
      const c = inner[i]!;

      if (quote) {
        if (c === quote) {
          quote = null;
        } else {
          const skipped = trySkipJanja(inner, i, options);

          if (skipped !== null) {
            i = skipped;

            continue;
          }
        }

        i += 1;

        continue;
      }

      const skipped = trySkipJanja(inner, i, options);

      if (skipped !== null) {
        i = skipped;

        continue;
      }

      if (c === '"' || c === "'") {
        quote = c;
        i += 1;

        continue;
      }

      if (/\s/.test(c)) {
        break;
      }

      i += 1;
    }

    attrs.push(inner.slice(start, i));
  }

  return attrs;
}
