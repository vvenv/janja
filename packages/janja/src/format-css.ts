/**
 * Brace-depth reindent for co-located CSS. Only leading whitespace changes;
 * braces inside strings/comments are ignored.
 */
export function indentCss(source: string, tabWidth: number) {
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);

  let depth = 0;

  const out: string[] = [];

  for (const line of lines) {
    const content = line.trim();

    if (content.length === 0) {
      out.push('');

      continue;
    }

    const { opens, closes } = countCssBraces(content);
    const lineDepth =
      closes > opens ? Math.max(0, depth - (closes - opens)) : depth;

    out.push(pad.repeat(lineDepth) + content);
    depth = Math.max(0, depth + opens - closes);
  }

  return out.join(eol);
}

function countCssBraces(line: string): { opens: number; closes: number } {
  let opens = 0;
  let closes = 0;
  let quote: '"' | "'" | null = null;
  let i = 0;

  while (i < line.length) {
    const c = line[i]!;

    if (quote) {
      if (c === '\\') {
        i += 2;

        continue;
      }

      if (c === quote) {
        quote = null;
      }

      i += 1;

      continue;
    }

    if (c === '"' || c === "'") {
      quote = c;
      i += 1;

      continue;
    }

    if (c === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);

      i = end === -1 ? line.length : end + 2;

      continue;
    }

    if (c === '/' && line[i + 1] === '/') {
      break;
    }

    if (c === '{') {
      opens += 1;
    } else if (c === '}') {
      closes += 1;
    }

    i += 1;
  }

  return { opens, closes };
}
