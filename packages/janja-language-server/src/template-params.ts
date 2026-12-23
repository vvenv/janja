/** `@param` declarations in the comments of a template, as in LiquidDoc. */

export interface TemplateParam {
  name: string;
  type: string;
  optional: boolean;
  description: string;
  /** Zero-based offset of the name */
  start: number;
}

/**
 * Read `@param {type} name - description` lines, with `[name]` for optional
 * ones, from the comments a template starts with.
 */
export function parseTemplateParams(text: string): TemplateParam[] {
  const params: TemplateParam[] = [];
  const header = /^(?:\s*\{\{#[^]*?#\}\})+/.exec(text)?.[0] ?? '';
  const tag = /@param\s*\{/g;

  while (tag.exec(header)) {
    const typeStart = tag.lastIndex;

    let depth = 1;
    let index = typeStart;

    for (; index < header.length && depth; index++) {
      if (header[index] === '{') {
        depth++;
      } else if (header[index] === '}') {
        depth--;
      }
    }

    if (depth) {
      break;
    }

    const rest = /^\s*(\[?)([A-Za-z_$][\w$]*)\]?[ \t]*(?:-[ \t]*)?(.*)/.exec(
      header.slice(index),
    );

    if (!rest) {
      continue;
    }

    params.push({
      name: rest[2],
      type: header.slice(typeStart, index - 1).trim(),
      optional: rest[1] === '[',
      description: rest[3].replace(/\s*#\}\}.*$/, '').trim(),
      start: index + rest[0].indexOf(rest[2]),
    });

    tag.lastIndex = index;
  }

  return params;
}
