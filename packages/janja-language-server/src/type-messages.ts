import type ts from 'typescript';
import type { TypedTemplate } from './template-service-types.js';
import type { Mapping } from './virtual-code-types.js';

/** What an error of the generated code means for the template. */
export function describeProblem(
  typescript: typeof ts,
  { code, start = 0, messageText }: ts.Diagnostic,
  { kind, path }: Mapping,
  typed: TypedTemplate,
): string {
  const text = typescript.flattenDiagnosticMessageText(messageText, '\n');

  if (kind === 'data') {
    return `Data for "${path}" does not match: ${dataProblem(messageText)}`;
  }

  if (kind === 'unhandled') {
    const values = /^Type '(.*)' is not assignable/.exec(text)?.[1] ?? '';

    return `No template in "${path}" for ${values.replaceAll('"', '')}`;
  }

  if (
    (code === 2339 || code === 2551) &&
    typed.code.slice(0, start).endsWith('__data.')
  ) {
    const name = /'([^']*)'/.exec(text)?.[1];
    const similar = /Did you mean '([^']*)'/.exec(text)?.[1];

    return `Unknown variable "${name}". ${
      similar
        ? `Did you mean "${similar}"?`
        : 'If the including template provides it, declare it with @param.'
    }`;
  }

  return readable(text);
}

/** Leave out what only exists in the generated code. */
export function readable(text: string): string {
  return text
    .replace(/\b([A-Za-z_][\w$]*?)\$\d+\b/g, '$1')
    .replace(/import\("[^"]*"\)\./g, '')
    .replace(/__data\./g, '');
}

/** The innermost reason data is not assignable, with the path to it. */
function dataProblem(message: string | ts.DiagnosticMessageChain): string {
  const path: string[] = [];

  let current = message;

  while (typeof current !== 'string') {
    const property = /^(?:Types of property|The types of) '([^']+)'/.exec(
      current.messageText,
    )?.[1];

    if (property) {
      path.push(property);
    }

    if (!current.next?.length) {
      break;
    }

    [current] = current.next;
  }

  const text = readable(
    typeof current === 'string' ? current : current.messageText,
  );
  const where = path.length ? `"${path.join('.')}": ` : '';
  const missing =
    /^Property '([^']+)' is missing/.exec(text)?.[1] ??
    /missing the following properties from type .*: ([\w$, ]+)/.exec(text)?.[1];

  return `${where}${missing ? `missing ${missing}` : text}`;
}
