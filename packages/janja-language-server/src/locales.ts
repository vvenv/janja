/** Translation files: flattened keys with the position they are written at. */

export interface LocaleEntry {
  value: string;
  /** Zero-based offsets of the key, quotes included */
  start: number;
  end: number;
}

/**
 * Every string in a JSON translation file by its dotted path. Reads as much
 * as it can of a file that is being edited.
 */
export function parseLocaleEntries(json: string): Map<string, LocaleEntry> {
  const entries = new Map<string, LocaleEntry>();
  const token = /"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g;
  const path: string[] = [];

  let key: { name: string; start: number; end: number } | null = null;
  let afterColon = false;
  let arrays = 0;
  let match: RegExpExecArray | null;

  while ((match = token.exec(json))) {
    const [text] = match;

    if (text === '[') {
      arrays++;
    } else if (text === ']') {
      arrays--;
      afterColon = false;
    } else if (arrays) {
      continue;
    } else if (text === '{') {
      if (key) {
        path.push(key.name);
      }

      key = null;
      afterColon = false;
    } else if (text === '}') {
      path.pop();
      key = null;
      afterColon = false;
    } else if (text === ':') {
      afterColon = true;
    } else if (text === ',') {
      key = null;
      afterColon = false;
    } else if (text.startsWith('"')) {
      let value: string;

      try {
        value = JSON.parse(text) as string;
      } catch {
        continue;
      }

      if (!afterColon) {
        key = {
          name: value,
          start: match.index,
          end: match.index + text.length,
        };
      } else if (key) {
        entries.set([...path, key.name].join('.'), {
          value,
          start: key.start,
          end: key.end,
        });
      }
    }
  }

  return entries;
}
