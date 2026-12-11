/**
 * Bracket-depth reindent for `<script>` bodies. Only leading whitespace changes;
 * brackets inside strings, comments, and Janja tags are ignored.
 *
 * A line that leaves brackets open adds one indent level, however many
 * `(`, `[` or `{` it opens. The level is released when the first of those
 * brackets closes, so `f(a, () => {` nests its body once, and `});` closes it.
 */
export function indentJs(source: string, tabWidth: number) {
  const pad = ' '.repeat(Math.max(0, tabWidth));
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);

  let depth = 0;

  /** Brackets still open; `owner` marks the one that carries the indent level. */
  const open: { owner: boolean; line: number }[] = [];

  const out: string[] = [];

  lines.forEach((line, lineNo) => {
    const content = line.trim();

    if (content.length === 0) {
      out.push('');

      return;
    }

    const brackets = scanJsBrackets(content);
    const leadingClosers = countLeadingClosers(brackets);

    let lineDepth = leadingClosers === 0 ? depth : -1;

    brackets.forEach((bracket, index) => {
      if (OPENERS.has(bracket)) {
        const owner = !open.some(
          (entry) => entry.line === lineNo && entry.owner,
        );

        open.push({ owner, line: lineNo });

        if (owner) {
          depth += 1;
        }
      } else if (open.length > 0) {
        const entry = open.pop()!;

        if (entry.owner) {
          depth -= 1;
        }
      }

      // Leading closers dedent this line itself
      if (index + 1 === leadingClosers) {
        lineDepth = depth;
      }
    });

    out.push(pad.repeat(Math.max(0, lineDepth)) + content);
  });

  return out.join(eol);
}

const CLOSERS = new Set([')', ']', '}']);
const OPENERS = new Set(['(', '[', '{']);

/** Number of closing brackets at the very start of a line. */
function countLeadingClosers(brackets: string[]) {
  let count = 0;

  while (count < brackets.length && CLOSERS.has(brackets[count]!)) {
    count += 1;
  }

  return count;
}

/** The `()`, `[]` and `{}` characters of a line, in order, outside strings and comments. */
function scanJsBrackets(line: string): string[] {
  const brackets: string[] = [];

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

    if (OPENERS.has(c) || CLOSERS.has(c)) {
      brackets.push(c);
    }

    i += 1;
  }

  return brackets;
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
