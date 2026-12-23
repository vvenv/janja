import type {
  BinaryExp,
  Exp,
  IdExp,
  IfExp,
  LitExp,
  Loc,
  NotExp,
  SeqExp,
} from 'janja';
import { typedBuiltinFilters } from './type-prelude.js';
import type {
  Mapping,
  Scope,
  StringSpan,
  VirtualCodeOptions,
} from './virtual-code-types.js';

/** The filter that takes translation keys. */
const LOCALE_FILTER = 't';

const operators: Record<string, string> = {
  AND: '&&',
  OR: '||',
  EQ: '===',
  NE: '!==',
  GT: '>',
  LT: '<',
  GE: '>=',
  LE: '<=',
  IN: 'in',
  NI: 'in',
  ADD: '+',
  SUB: '-',
  MUL: '*',
  DIV: '/',
  MOD: '%',
};

/** Writes mapped code, and expressions with their names resolved. */
export class ExpressionWriter {
  protected code = '';

  protected mappings: Mapping[] = [];

  protected localeKeys: StringSpan[] = [];

  protected includes: StringSpan[] = [];

  protected locals = new Map<number, Map<string, string>>();

  protected lines = [0];

  // Generated twice, code is mapped once
  protected muted = 0;

  protected counter = 0;

  constructor(
    protected text: string,
    protected options: VirtualCodeOptions | null,
  ) {
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) {
      this.lines.push(i + 1);
    }
  }

  protected push(...parts: string[]) {
    for (const part of parts) {
      this.code += part;
    }
  }

  protected mapped(
    kind: Mapping['kind'],
    start: number,
    end: number,
    emit: () => void,
    path?: string,
  ) {
    const genStart = this.code.length;

    emit();

    if (!this.muted) {
      this.mappings.push({
        kind,
        genStart,
        genEnd: this.code.length,
        start,
        end,
        path,
      });
    }
  }

  protected offset({ line, column }: Loc['start']) {
    return (this.lines[line - 1] ?? this.text.length) + column - 1;
  }

  /** The template range of a name, or `null` when it is not written there. */
  protected nameRange({ value, loc }: IdExp): [number, number] | null {
    const start = this.offset(loc.start);

    return this.text.startsWith(value, start)
      ? [start, start + value.length]
      : null;
  }

  protected range(exp: Exp): [number, number] | null {
    let start = Infinity;
    let end = -1;

    const visit = (value: any) => {
      if (Array.isArray(value)) {
        value.forEach(visit);
      } else if (value && typeof value === 'object') {
        if (value.loc) {
          start = Math.min(start, this.offset(value.loc.start));
          end = Math.max(end, this.offset(value.loc.end));
        }

        for (const [key, child] of Object.entries(value)) {
          if (key !== 'loc') {
            visit(child);
          }
        }
      }
    };

    visit(exp);

    return end < 0 ? null : [start, Math.max(end, start)];
  }

  protected unique(name: string) {
    return `${name}$${++this.counter}`;
  }

  protected resolve(name: string, scope: Scope): string | null {
    for (let s: Scope | null = scope; s; s = s.parent) {
      const found = s.names.get(name);

      if (found) {
        return found;
      }
    }

    return null;
  }

  protected visible(scope: Scope) {
    const names = new Map<string, string>();

    for (let s: Scope | null = scope; s; s = s.parent) {
      for (const [name, ref] of s.names) {
        if (!names.has(name)) {
          names.set(name, ref);
        }
      }
    }

    return names;
  }

  protected child(scope: Scope): Scope {
    return {
      context: scope.context,
      names: new Map(),
      parent: scope,
      root: scope.root,
    };
  }

  protected statement(exp: Exp | null | undefined, scope: Scope) {
    if (exp) {
      this.push('(');
      this.exp(exp, scope);
      this.push(');\n');
    }
  }

  protected exp(exp: Exp | null | undefined, scope: Scope) {
    if (!exp) {
      this.push('__untyped');

      return;
    }

    const range = this.range(exp);

    if (range) {
      this.mapped('span', ...range, () => this.expCode(exp, scope));
    } else {
      this.expCode(exp, scope);
    }
  }

  protected expCode(exp: Exp, scope: Scope) {
    switch (exp.type) {
      case 'ID':
        this.id(exp as IdExp, scope);

        break;
      case 'LIT': {
        const { value } = exp as LitExp;
        const code = value === undefined ? 'undefined' : JSON.stringify(value);

        this.mapped('name', ...this.range(exp)!, () => this.push(code));

        break;
      }
      case 'NOT':
        this.push('!(');
        this.exp((exp as NotExp).argument, scope);
        this.push(')');

        break;
      case 'IF': {
        const { test, consequent, alternative } = exp as IfExp;

        this.push('((');
        this.exp(test, scope);
        this.push(') ? ');
        this.exp(consequent, scope);
        this.push(' : ');

        if (alternative) {
          this.exp(alternative, scope);
        } else {
          this.push('""');
        }

        this.push(')');

        break;
      }
      case 'SEQ':
        this.push('(');
        (exp as SeqExp).elements.forEach((element, i) => {
          this.push(i ? ', ' : '');
          this.exp(element, scope);
        });
        this.push(')');

        break;
      case 'PIPE':
        this.pipe(exp as BinaryExp<'PIPE', Exp, IdExp>, scope);

        break;
      case 'IS':
        this.push('(typeof ');
        this.exp((exp as BinaryExp).left, scope);
        this.push(' === ');
        this.exp((exp as BinaryExp).right, scope);
        this.push(')');

        break;
      default: {
        const { left, right, type } = exp as BinaryExp;

        this.push(type === 'NI' ? '!(' : '(');
        this.exp(left, scope);
        this.push(` ${operators[type] ?? ','} `);
        this.exp(right, scope);
        this.push(')');
      }
    }
  }

  protected id(id: IdExp, scope: Scope) {
    const ref = this.resolve(id.value, scope);
    const range = this.nameRange(id);
    const emit = () => this.push(ref ?? id.value);

    if (!ref) {
      this.push(`${scope.context}.`);
    }

    if (range) {
      this.locals.set(range[0], this.visible(scope));
      this.mapped('name', ...range, emit);
    } else {
      emit();
    }

    for (const part of id.path ?? []) {
      const partRange = this.nameRange(part);

      this.push('.');

      if (partRange) {
        this.mapped('name', ...partRange, () => this.push(part.value));
      } else {
        this.push(part.value);
      }
    }

    if (id.args) {
      this.push('(');
      this.args(id.args, scope);
      this.push(')');
    }
  }

  protected args(args: Exp[], scope: Scope, first = true) {
    const named: BinaryExp<'ASSIGN'>[] = [];

    let separator = first ? '' : ', ';

    for (const arg of args) {
      if (arg.type === 'ASSIGN') {
        named.push(arg as BinaryExp<'ASSIGN'>);
      } else {
        this.push(separator);
        this.exp(arg, scope);
        separator = ', ';
      }
    }

    if (named.length) {
      this.push(separator, '{ ');

      for (const { left, right } of named) {
        const id = left as IdExp;
        const range = this.nameRange(id);

        if (range) {
          this.mapped('name', ...range, () => this.push(id.value));
        } else {
          this.push(id.value);
        }

        this.push(': ');
        this.exp(right, scope);
        this.push(', ');
      }

      this.push('}');
    }
  }

  protected pipe({ left, right }: BinaryExp<'PIPE', Exp, IdExp>, scope: Scope) {
    const { options } = this;
    const range = this.nameRange(right);

    if (right.value === LOCALE_FILTER && !this.muted) {
      this.collectKeys(left);
    }

    const owner = options?.projectFilters.has(right.value)
      ? '__project'
      : typedBuiltinFilters.has(right.value)
        ? '__builtin'
        : '__untyped';

    this.push(`${owner}.`);

    if (range) {
      this.mapped('name', ...range, () => this.push(right.value));
    } else {
      this.push(right.value);
    }

    this.push('(');
    this.exp(left, scope);
    this.args(right.args ?? [], scope, false);
    this.push(')');
  }

  protected collectKeys(exp: Exp | null | undefined) {
    const value = exp && stringValue(exp);

    if (typeof value === 'string') {
      const [start, end] = this.range(exp!)!;

      this.localeKeys.push({ value, start, end });
    } else if (exp?.type === 'IF') {
      this.collectKeys((exp as IfExp).consequent);
      this.collectKeys((exp as IfExp).alternative);
    } else if (exp?.type === 'SEQ') {
      (exp as SeqExp).elements.forEach((element) => this.collectKeys(element));
    }
  }
}

export function stringValue(exp: Exp): string | null {
  return exp.type === 'LIT' && typeof (exp as LitExp).value === 'string'
    ? ((exp as LitExp).value as string)
    : null;
}
