import { type BinaryExp, type IdExp, parseTemplate, type SeqExp } from 'janja';
import { collectNames } from './assigned-names.js';
import type {
  Scope,
  VirtualCode,
  VirtualCodeOptions,
} from './virtual-code-types.js';
import { IncludeWriter } from './virtual-includes.js';

const NAME = /^[A-Za-z_$][\w$]*$/;

/**
 * Turns a template into TypeScript that reads the same data in the same
 * scopes, with a mapping between the two texts. The code is only ever type
 * checked, never run.
 */
export function generateVirtualCode(
  text: string,
  options: VirtualCodeOptions | null,
): VirtualCode {
  return new Generator(text, options).generate();
}

class Generator extends IncludeWriter {
  private loops = 0;

  generate(): VirtualCode {
    const { root } = parseTemplate(this.text);
    const nodes = root?.body ?? [];
    const scope = { context: '__data', names: new Map(), parent: null } as any;

    scope.root = scope;

    this.push('{\n');
    this.declareNames(collectNames(nodes, true), scope);
    this.nodes(nodes, scope);
    this.push('}\n');

    // The types used by the body are known only now
    const body = this.code;
    const { mappings } = this;

    this.code = '';
    this.mappings = [];
    this.header();

    for (const mapping of mappings) {
      mapping.genStart += this.code.length;
      mapping.genEnd += this.code.length;
    }

    return {
      code: this.code + body,
      mappings: [...this.mappings, ...mappings],
      localeKeys: this.localeKeys,
      includes: this.includes,
      locals: this.locals,
    };
  }

  private header() {
    const { options } = this;

    if (!options) {
      return;
    }

    const { context, filterTypes, typeNames, typesModule } = options;
    const types = [
      context.type,
      ...context.params.map(({ type }) => type),
      ...this.contextTypes.keys(),
      filterTypes,
    ].join('\n');
    const names = [
      ...new Set(types.replace(/(['"]).*?\1/g, '').match(/[A-Za-z_$][\w$]*/g)),
    ].filter((name) => typeNames.has(name));

    this.push(
      `import type { ${names.join(', ')} } from ${JSON.stringify(typesModule)};\n`,
      'type __Data = ',
    );
    this.mapped('config', 0, 0, () => this.contextType(context, true));
    this.push(
      ';\ndeclare const __data: __Data;\n',
      `declare const __project: ${filterTypes ?? 'any'};\n`,
    );

    for (const [type, name] of this.contextTypes) {
      this.push(`type ${name} = ${type};\n`);
    }
  }

  /**
   * `set` writes to the scope it is in, whatever branch it is in. Declared
   * without a type, the variable has whatever was last assigned to it.
   */
  private declareNames(ids: IdExp[], scope: Scope) {
    for (const id of ids) {
      if (scope.names.has(id.value) || !NAME.test(id.value)) {
        continue;
      }

      const outer = this.resolve(id.value, scope);
      const ref = this.unique(id.value);
      const range = this.nameRange(id);

      this.push('let ');

      if (range) {
        this.mapped('declaration', ...range, () => this.push(ref));
      } else {
        this.push(ref);
      }

      this.push(
        `;\n${ref} = ${outer ?? `__outer(${scope.context}, "${id.value}")`};\n`,
      );
      scope.names.set(id.value, ref);
    }
  }

  private nodes(nodes: readonly unknown[] | undefined, scope: Scope) {
    for (const node of nodes ?? []) {
      this.node(node as any, scope);
    }
  }

  private block(nodes: readonly unknown[] | undefined, scope: Scope) {
    this.push('{\n');
    this.nodes(nodes, scope);
    this.push('}\n');
  }

  private node(node: any, scope: Scope) {
    switch (node.type) {
      case 'OUTPUT':
        this.statement(node.val, scope);

        break;
      case 'IF':
        this.push('if (');
        this.exp(node.test, scope);
        this.push(') ');
        this.block(node.body, scope);

        for (const branch of node.alternatives ?? []) {
          this.push('else ');

          if (branch.type === 'ELSE_IF') {
            this.push('if (');
            this.exp(branch.test, scope);
            this.push(') ');
          }

          this.block(branch.body, scope);
        }

        break;
      case 'FOR':
        this.for(node, scope);

        break;
      case 'BREAK':
      case 'CONTINUE':
        if (this.loops) {
          this.push(`${node.type.toLowerCase()};\n`);
        }

        break;
      case 'SET':
        this.set(node.val, scope);

        break;
      case 'CAPTURE':
        this.nodes(node.body, scope);
        this.assign(node.val, scope, () => this.push('__captured'));

        break;
      case 'WITH': {
        const context = this.unique('__with');
        const inner = { context, names: new Map(), parent: null } as any;

        inner.root = scope.root;
        this.push('{\n__scope(');
        this.exp(node.expression, scope);
        this.push(`);\nconst ${context} = (`);
        // An error about it belongs to the check above, not to every name
        this.muted++;
        this.exp(node.expression, scope);
        this.muted--;
        this.push(')!;\n');
        this.declareNames(collectNames(node.body), inner);
        this.nodes(node.body, inner);
        this.push('}\n');

        break;
      }
      case 'MACRO': {
        const inner = this.child(scope);
        const { loops } = this;

        this.assign(node.val, scope, () => this.push('__untyped'));
        this.push('{\n');

        for (const arg of node.val?.args ?? []) {
          const id = arg.type === 'ASSIGN' ? arg.left : arg;

          this.push('let ');
          this.bind(id, inner);
          this.push(': any');

          if (arg.type === 'ASSIGN') {
            this.push(' = ');
            this.exp(arg.right, scope);
          }

          this.push(';\n');
        }

        this.loops = 0;
        this.declareNames(collectNames(node.body), inner);
        this.nodes(node.body, inner);
        this.loops = loops;
        this.push('}\n');

        break;
      }
      case 'CALL':
        this.statement(node.val, scope);
        this.block(node.body, scope);

        break;
      case 'BLOCK': {
        const { loops } = this;

        // Rendered where the layout defines the block, outside of any loop
        this.loops = 0;
        this.block(node.body, scope.root);
        this.loops = loops;

        break;
      }
      case 'INCLUDE':
        this.include(node, scope);

        break;
      default:
        this.nodes(node.body, scope);
    }
  }

  private bind(id: IdExp, scope: Scope) {
    const ref = this.unique(id.value);
    const range = this.nameRange(id);

    if (range) {
      this.mapped('name', ...range, () => this.push(ref));
    } else {
      this.push(ref);
    }

    scope.names.set(id.value, ref);
  }

  private for({ loop, body, alternative }: any, scope: Scope) {
    const inner = this.child(scope);
    const elements = loop?.left?.type === 'SEQ' ? loop.left.elements : null;

    if (!loop) {
      return;
    }

    this.push('for (const ');

    if (elements) {
      this.push('{ ');

      for (const element of elements) {
        const id = element.type === 'ASSIGN' ? element.left : element;

        this.push(`${id.value}: `);
        this.bind(id, inner);

        if (element.type === 'ASSIGN') {
          this.push(' = ');
          this.exp(element.right, scope);
        }

        this.push(', ');
      }

      this.push('}');
    } else {
      this.bind(loop.left, inner);
    }

    this.push(' of __iterate(');
    this.exp(loop.right, scope);
    this.push(')) {\n');

    if (!inner.names.has('loop')) {
      const ref = this.unique('loop');

      this.push(`const ${ref} = __loop;\n`);
      inner.names.set('loop', ref);
    }

    this.loops++;
    this.declareNames(collectNames(body), inner);
    this.nodes(body, inner);
    this.loops--;
    this.push('}\n');

    if (alternative) {
      this.block(alternative.body, scope);
    }
  }

  private assign(id: IdExp | undefined, scope: Scope, value: () => void) {
    const ref = id && this.resolve(id.value, scope);
    const range = id && this.nameRange(id);

    if (!ref) {
      return;
    }

    if (range) {
      this.mapped('name', ...range, () => this.push(ref));
    } else {
      this.push(ref);
    }

    this.push(' = ');
    value();
    this.push(';\n');
  }

  private set(val: BinaryExp<'ASSIGN'> | undefined, scope: Scope) {
    if (val?.type !== 'ASSIGN') {
      return;
    }

    if (val.left.type !== 'SEQ') {
      this.assign(val.left as IdExp, scope, () => this.exp(val.right, scope));

      return;
    }

    const source = this.unique('__set');

    this.push(`const ${source} = `);
    this.exp(val.right, scope);
    this.push(';\n');

    for (const id of (val.left as SeqExp<IdExp>).elements) {
      this.assign(id, scope, () => this.push(`${source}.${id.value}`));
    }
  }
}
