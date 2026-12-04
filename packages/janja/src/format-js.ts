/**
 * Brace-depth reindent for `<script>` bodies. Only leading whitespace changes;
 * braces inside strings, comments, template literals, and Janja tags are ignored.
 */
export function indentJs(source: string, tabWidth: number) {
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

    const { opens, closes } = countJsBraces(content);
    const leadingClosers = countLeadingClosingBraces(content);
    const lineDepth = Math.max(0, depth - leadingClosers);

    out.push(pad.repeat(lineDepth) + content);
    depth = Math.max(0, depth + opens - closes);
  }

  return out.join(eol);
}

function countLeadingClosingBraces(line: string) {
  let count = 0;

  while (line[count] === '}') {
    count += 1;
  }

  return count;
}

function countJsBraces(line: string): { opens: number; closes: number } {
  let opens = 0;
  let closes = 0;
  let quote: '"' | "'" | '`' | null = null;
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

    if (c === '{' && line[i + 1] === '{') {
      i = endOfJanja(line, i);

      continue;
    }

    if (c === '"' || c === "'" || c === '`') {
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

/** Skip a Janja tag starting at `i` (`{{`, `{{=`, `{{#` …). */
function endOfJanja(line: string, i: number): number {
  if (line.startsWith('{{#', i)) {
    const end = line.indexOf('#}}', i + 3);

    return end === -1 ? line.length : end + 3;
  }

  const end = line.indexOf('}}', i + 2);

  return end === -1 ? line.length : end + 2;
}
