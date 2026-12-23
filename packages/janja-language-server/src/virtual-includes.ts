import type { BinaryExp, Exp } from 'janja';
import type { Scope, TemplateContext } from './virtual-code-types.js';
import { ExpressionWriter, stringValue } from './virtual-expressions.js';

/** Writes the checks of what included templates are given. */
export class IncludeWriter extends ExpressionWriter {
  protected contextTypes = new Map<string, string>();

  protected contextType({ type, params }: TemplateContext, map = false) {
    if (!params.length) {
      this.push(type ?? 'Record<string, any>');

      return;
    }

    this.push(type ? `__Override<${type}, {` : '{');

    for (const {
      name,
      type: paramType,
      optional,
      description,
      start,
    } of params) {
      this.push(
        description ? `\n/** ${description.replaceAll('*/', '*\\/')} */` : '',
        '\n',
      );

      if (map) {
        this.mapped('declaration', start, start + name.length, () =>
          this.push(name),
        );
      } else {
        this.push(name);
      }

      this.push(optional ? '?: ' : ': ');

      if (map) {
        this.mapped('config', start, start + name.length, () =>
          this.push(paramType || 'any'),
        );
      } else {
        this.push(paramType || 'any');
      }

      this.push(';');
    }

    this.push(type ? '\n}>' : '\n}');
  }

  // Included templates often expect the same thing
  protected contextTypeName(context: TemplateContext): string | null {
    if (!context.type && !context.params.length) {
      return null;
    }

    const { code } = this;

    this.code = '';
    // What is not a parameter is there whatever the include passes on
    this.contextType(
      context.params.length ? { ...context, type: null } : context,
    );

    const type = this.code;

    this.code = code;

    let name = this.contextTypes.get(type);

    if (!name) {
      name = `__Data${this.contextTypes.size + 1}`;
      this.contextTypes.set(type, name);
    }

    return name;
  }

  /** The data an included template receives, as an object literal. */
  protected provided(scope: Scope, withExp: Exp | null) {
    // Without `with`, only the data of the template itself is passed on
    const from = withExp ? scope : scope.root;

    this.push(`{ ...${from.context}`);

    for (const [name, ref] of this.visible(from)) {
      this.push(`, ${name}: ${ref}`);
    }

    if (withExp) {
      this.push(', ...__spread(');
      this.muted++;
      this.exp(withExp, scope);
      this.muted--;
      this.push(')');
    }

    this.push(' }');
  }

  protected provide(
    path: string,
    context: TemplateContext | null | undefined,
    [start, end]: [number, number],
    scope: Scope,
    withExp: Exp | null,
    /** What the path was compared with, for a dynamic one */
    value: Exp | null = null,
  ) {
    const type = context && this.contextTypeName(context);

    if (!type) {
      return;
    }

    const data = this.unique('__include');

    this.push(`const ${data} = `);
    this.provided(scope, withExp);
    this.push(';\n__provide<');

    if (value) {
      // Comparing narrows a union only, so an impossible value gets here too
      this.push('__When<typeof ');
      this.muted++;
      this.exp(value, scope);
      this.muted--;
      this.push(`, ${type}>`);
    } else {
      this.push(type);
    }

    this.push('>(');
    this.mapped('data', start, end, () => this.push(data), path);
    this.push(');\n');
  }

  protected include(
    { val, withExp }: { val?: Exp; withExp: Exp | null },
    scope: Scope,
  ) {
    if (!val) {
      return;
    }

    const range = this.range(val) ?? [0, 0];
    const literal = stringValue(val);

    if (literal !== null) {
      this.includes.push({ value: literal, start: range[0], end: range[1] });
    } else {
      this.statement(val, scope);
    }

    if (withExp) {
      this.statement(withExp, scope);
    }

    if (literal !== null) {
      this.push('{\n');
      this.provide(
        literal,
        this.options?.resolveInclude(literal),
        range,
        scope,
        withExp,
      );
      this.push('}\n');

      return;
    }

    const { left, right } = val as BinaryExp;
    const prefix = val.type === 'ADD' ? stringValue(left) : null;

    // `include "sections/" + section.type`: one check per template it can be
    if (!prefix || right.type !== 'ID' || right.args) {
      return;
    }

    for (const path of this.options?.listIncludes(prefix) ?? []) {
      this.muted++;
      this.push('if (');
      this.exp(right, scope);
      this.push(` === ${JSON.stringify(path.slice(prefix.length))}) {\n`);
      this.muted--;
      this.provide(
        path,
        this.options?.resolveInclude(path),
        range,
        scope,
        withExp,
        right,
      );
      this.push('} else ');
    }

    this.push('{\n');

    const unhandled = this.unique('__unhandled');

    this.push('const ');
    this.mapped('unhandled', ...range, () => this.push(unhandled), prefix);
    this.push(': __Unhandled<typeof ');
    this.muted++;
    this.exp(right, scope);
    this.push('> = ');
    this.exp(right, scope);
    this.muted--;
    this.push(';\n}\n');
  }
}
