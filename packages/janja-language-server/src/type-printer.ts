import type ts from 'typescript';
import { readable } from './type-messages.js';

const MAX_MEMBERS = 40;

/** Writes types and their documentation the way a hover shows them. */
export class TypePrinter {
  #ts: typeof ts;

  #program: ts.Program;

  constructor(typescript: typeof ts, program: ts.Program) {
    this.#ts = typescript;
    this.#program = program;
  }

  isBuiltin(type: ts.Type): boolean {
    return (
      !(type.flags & this.#ts.TypeFlags.Object || type.isIntersection()) ||
      !!type
        .getSymbol()
        ?.declarations?.some((declaration) =>
          this.#program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
        )
    );
  }

  documentation(
    parts: ts.SymbolDisplayPart[] | undefined,
    tags: ts.JSDocTagInfo[] | undefined,
  ): string {
    return [
      this.#ts.displayPartsToString(parts),
      ...(tags ?? [])
        .filter(({ name }) => name !== 'param')
        .map(
          ({ name, text }) =>
            `*@${name}* ${this.#ts.displayPartsToString(text)}`,
        ),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  /** `name: Type`, followed by the members of that type when it has any. */
  describe(name: string, type: ts.Type, node: ts.Node): string {
    const checker = this.#program.getTypeChecker();
    const flags = this.#ts.TypeFormatFlags;
    const print = (value: ts.Type) =>
      readable(checker.typeToString(value, node, flags.NoTruncation));

    const unwrap = (value: ts.Type): ts.Type[] => {
      const present = checker.getNonNullableType(value);

      if (present.isUnion()) {
        return present.types.flatMap(unwrap);
      }

      return checker.isArrayType(present)
        ? unwrap(checker.getTypeArguments(present as ts.TypeReference)[0])
        : [present];
    };
    const label = print(type);
    const objects = [...new Set(unwrap(type))].filter(
      (member) => !this.isBuiltin(member) && !member.getCallSignatures().length,
    );
    // Too many to list: what they have in common
    const shown =
      objects.length > 3 ? [checker.getNonNullableType(type)] : objects;
    const bodies = shown.flatMap((member) => {
      const body = this.#members(member, node);
      const typeName = print(member);

      return !body
        ? []
        : /^[\w$.]+$/.test(typeName)
          ? [`interface ${typeName} ${body}`]
          : [body];
    });

    if (!bodies.length) {
      return `${name}: ${label.length > 600 ? `${label.slice(0, 600)}…` : label}`;
    }

    const short = objects.reduce((text, member) => {
      const inline = print(member);

      return inline.startsWith('{')
        ? text.replace(inline, () => '{ … }')
        : text;
    }, label);

    return [
      `${name}: ${short.length > 300 ? `${short.slice(0, 300)}…` : short}`,
      ...bodies,
    ].join('\n\n');
  }

  #members(type: ts.Type, node: ts.Node): string | null {
    const checker = this.#program.getTypeChecker();
    const members = checker
      .getPropertiesOfType(type)
      .filter((symbol) => !symbol.name.startsWith('__'));

    if (!members.length) {
      return null;
    }

    const lines = members.slice(0, MAX_MEMBERS).map((symbol) => {
      const optional = symbol.flags & this.#ts.SymbolFlags.Optional ? '?' : '';
      const value = readable(
        checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol, node)),
      );
      const [comment] = this.#ts
        .displayPartsToString(symbol.getDocumentationComment(checker))
        .split('\n');

      return `  ${symbol.name}${optional}: ${optional ? value.replace(/ \| undefined$/, '') : value};${comment && ` // ${comment}`}`;
    });

    if (members.length > MAX_MEMBERS) {
      lines.push(`  // … ${members.length - MAX_MEMBERS} more`);
    }

    return `{\n${lines.join('\n')}\n}`;
  }
}
