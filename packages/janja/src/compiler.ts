import type { LRUCache } from './cache';
import { CompileError } from './compile-error';
import {
  type CompiledTemplate,
  optionsFingerprint,
  templateCacheKey,
} from './compiler-cache';
import { Context } from './context';
import { CONTEXT, TOP_CONTEXT } from './param-names';
import { Parser } from './parser';
import type { BlockNode } from './plugins/block/syntax';
import { pushIncludeLastRuntime } from './plugins/include/runtime';
import { IncludeNode, isStringLit } from './plugins/include/syntax';
import type { StylesheetNode } from './plugins/stylesheet/syntax';
import { resolveSecurityLimits } from './security';
import type { RootNode, SyntaxNode } from './syntax-nodes';
import type {
  CompilerFn,
  CompilerOptions,
  Loc,
  RendererOptions,
} from './types';

export type { CompiledTemplate } from './compiler-cache';
export {
  MAX_INCLUDE_DEPTH,
  optionsFingerprint,
  templateCacheKey,
} from './compiler-cache';

const PRELOAD_LOC: Loc = {
  start: { line: 1, column: 1 },
  end: { line: 1, column: 1 },
};

type IncludeLastState = { active: boolean };

// Directives whose body is still the template's own top-level output
const transparent = new Set(['IF', 'FOR']);

export class Compiler extends Context {
  public template!: string;

  public state!: Record<string, any>;

  private isRoot!: boolean;

  private rootNode!: RootNode;

  private partials!: Map<string, string>;

  private blocks!: Map<string, BlockNode[]>;

  /** Stylesheet bodies keyed by include path (or `\0root` for the root template). */
  private stylesheets!: Map<string, StylesheetNode[]>;

  /** Key used when collecting stylesheets from the template currently compiling. */
  private stylesheetKey!: string;

  private sources!: Map<string, string>;

  private cache?: LRUCache<CompiledTemplate>;

  private compiled?: CompiledTemplate;

  /** True when the template uses a non-literal include path. */
  private hasDynamicInclude = false;

  /**
   * Whether the code being generated may write output to the stream. True
   * only in stream mode, for the template's own top-level output.
   */
  public flushable = false;

  constructor(
    public options: Required<CompilerOptions>,
    cache?: LRUCache<CompiledTemplate>,
    private revalidate = true,
    private stream = false,
    private includeLastState: IncludeLastState = { active: false },
  ) {
    super();
    this.cache = cache;
  }

  async compile(
    template: string,
    root = true,
    partials = new Map<string, string>(),
    blocks = new Map<string, BlockNode[]>(),
    sources = new Map<string, string>(),
    stylesheets = new Map<string, StylesheetNode[]>(),
    stylesheetKey = '\0root',
  ) {
    this.template = template;
    this.isRoot = root;
    this.partials = partials;
    this.blocks = blocks;
    this.stylesheets = stylesheets;
    this.stylesheetKey = stylesheetKey;
    this.sources = sources;
    this.hasDynamicInclude = false;

    // Generate cache key from template and options
    const cacheKey = this.generateCacheKey(template);

    // Check cache first
    if (this.cache && root) {
      const cached = this.cache.get(cacheKey);

      if (cached) {
        if (
          cached.fingerprint === this.fingerprint() &&
          (await this.isFresh(cached))
        ) {
          this.code = cached.code;
          this.mappings = cached.mappings;
          this.compiled = cached;

          return this;
        }

        this.cache.delete(cacheKey);
      }
    }

    this.rootNode = new Parser(this.options).parse(template);
    this.state = {};

    this.start(this.isRoot);

    if (this.isRoot) {
      this.pushResourceLimitCounters();
      this.pushRaw(null, 'let ss_u=0;');
    }

    await this.parseTemplates();

    if (this.isRoot) {
      if (this.includeLastState.active) {
        pushIncludeLastRuntime(this);
      }

      if (this.partials.size || this.hasDynamicInclude) {
        const { maxIncludeDepth } = resolveSecurityLimits(
          (this.options as RendererOptions).security,
        );

        // Alias the render data before partials shadow `c` with their argument.
        // `inc_` tracks `include … once` occurrences across the whole render,
        // root template and partials alike (they share this closure).
        this.pushRaw(
          null,
          `const ${TOP_CONTEXT}=${CONTEXT};`,
          'let d_=0;',
          'const inc_=new Set();',
          'const p={',
        );

        for (const [path, code] of this.partials) {
          this.pushRaw(
            null,
            // Partials take the context they should render with: plain include
            // passes the top-level `tc_`; `include … with` passes a merged scope.
            `${JSON.stringify(path)}:async(c)=>{`,
            `if(d_>=${maxIncludeDepth})throw new Error(${JSON.stringify(`Includes of ${JSON.stringify(path)} are nested too deeply`)});`,
            'd_++;',
            'try{return await(async()=>{',
            code,
            '})();}finally{d_--;}',
            '},',
          );
        }

        this.pushRaw(null, '};');
      }

      if (this.blocks.size) {
        this.pushRaw(null, 'const b={');

        for (const [name, _blocks] of this.blocks) {
          this.pushRaw(null, `${JSON.stringify(name)}:{`, 'u:0,', 's:[');

          this.state.block = name;

          for (const block of _blocks) {
            this.pushRaw(null, 'async()=>{', 'let s="";');
            await this.compileNodes(block.body);
            this.pushRaw(null, 'return s;', '},');
          }

          this.state.block = undefined;

          this.pushRaw(null, '],', '},');
        }

        this.pushRaw(null, '};');
      }

      // Always emit ss_ so `{{ stylesheets }}` can run even when empty.
      this.pushRaw(null, 'const ss_=[');

      for (const [, nodes] of this.stylesheets) {
        this.pushRaw(null, 'async()=>{', 'let s="";');

        for (const node of nodes) {
          await this.compileNodes(node.body);
        }

        this.pushRaw(null, 'return s;', '},');
      }

      this.pushRaw(null, '];');
    }

    // Last includes are resolved after the complete page has rendered, so
    // streaming must buffer the page to avoid flushing unresolved markers.
    this.flushable =
      this.isRoot && this.stream && !this.includeLastState.active;

    await this.compileNode(this.rootNode);

    this.flushable = false;

    if (this.isRoot && this.includeLastState.active) {
      this.pushRaw(null, 's=await il_resolve_(s);');
    }

    this.end();

    // Store in cache
    if (this.cache && root) {
      this.compiled = {
        code: this.code,
        mappings: this.mappings,
        sources: this.sources,
        fingerprint: this.fingerprint(),
      };
      this.cache.set(cacheKey, this.compiled);
    }

    return this;
  }

  get script() {
    if (!this.compiled) {
      return super.script;
    }

    return (this.compiled.script ??= super.script);
  }

  private generateCacheKey(template: string): string {
    return templateCacheKey(template, this.stream);
  }

  private fingerprint() {
    return optionsFingerprint(this.options);
  }

  /**
   * Shared counters for optional security limits. Declared once on the root
   * template so nested includes, macros and loops all see the same budget.
   */
  private pushResourceLimitCounters() {
    const { maxLoopIterations, maxCallDepth } = resolveSecurityLimits(
      (this.options as RendererOptions).security,
    );

    if (maxLoopIterations != null) {
      this.pushRaw(null, 'let li_=0;');
    }

    if (maxCallDepth != null) {
      this.pushRaw(null, 'let cd_=0;');
    }
  }

  private async isFresh({ sources }: CompiledTemplate) {
    if (!this.revalidate) {
      return true;
    }

    try {
      for (const [path, source] of sources) {
        if ((await this.options.loader(path)) !== source) {
          return false;
        }
      }
    } catch {
      return false;
    }

    return true;
  }

  private async parseTemplates() {
    const { partials, blocks, stylesheets } = this.collectPartialsAndBlocks();

    if (this.isRoot) {
      for (const path of this.options.preloadIncludes) {
        if (!partials.has(path)) {
          partials.set(
            path,
            new IncludeNode(
              {
                type: 'LIT',
                value: path,
                loc: PRELOAD_LOC,
              },
              PRELOAD_LOC,
              { before: false, after: false },
            ),
          );
        }
      }
    }

    for (const [path, node] of partials) {
      if (!this.partials.has(path)) {
        let template: string | undefined;

        try {
          template = await this.options.loader(path);
        } catch {
          throw new CompileError(
            `Failed to load template from "${path}"`,
            this.template,
            node.loc,
          );
        }

        this.sources.set(path, template ?? '');

        // Reserved before compiling, so that a template that includes itself,
        // directly or through others, refers to the partial being compiled
        // instead of compiling it again without end
        this.partials.set(path, '');

        if (template) {
          await this.compilePartial(path, node, template);
        }
      }
    }

    for (const block of blocks) {
      const {
        val: { value },
      } = block;

      if (!this.blocks.has(value)) {
        this.blocks.set(value, []);
      }

      this.blocks.get(value)!.push(block);
    }

    // One entry per source file (Shopify: at most one stylesheet tag per file).
    if (stylesheets.length && !this.stylesheets.has(this.stylesheetKey)) {
      this.stylesheets.set(this.stylesheetKey, stylesheets);
    }
  }

  private collectPartialsAndBlocks() {
    const partials = new Map<string, IncludeNode>();
    const blocks: BlockNode[] = [];
    const stylesheets: StylesheetNode[] = [];

    const traverse = (node: SyntaxNode) => {
      if (node.type === 'INCLUDE') {
        const include = node as IncludeNode;

        if (isStringLit(include.val)) {
          if (!partials.has(include.val.value)) {
            partials.set(include.val.value, include);
          }

          if (include.modifier === 'last') {
            this.includeLastState.active = true;
          }
        } else {
          this.hasDynamicInclude = true;
        }
      }

      if (node.type === 'BLOCK') {
        blocks.push(node as BlockNode);
      }

      if (node.type === 'STYLESHEET') {
        stylesheets.push(node as StylesheetNode);
      }

      node.traverse(traverse);
    };

    traverse(this.rootNode);

    return {
      partials,
      blocks,
      stylesheets,
    };
  }

  private async compileNode(node: SyntaxNode) {
    if (node.type === 'TEMPLATE') {
      for (const child of (node as RootNode).body) {
        await this.compileNode(child);

        // Between top-level nodes is always a safe place to write to the
        // stream
        if (this.flushable && child.type !== 'TEXT') {
          this.pushFlush();
        }
      }

      return;
    }

    let compiler = this.options.compilers[node.type];

    if (typeof compiler === 'string') {
      compiler = this.options.compilers[compiler];
    }

    if (!compiler) {
      compiler = this.options.compilers['UNKNOWN'];
    }

    const checkpoint = this.checkpoint();
    const { flushable } = this;

    if (!transparent.has(node.type)) {
      this.flushable = false;
    }

    try {
      await (compiler as CompilerFn)?.(node, this);
    } catch (error: any) {
      this.flushable = flushable;

      if (error?.name === 'CompileError') {
        throw error;
      }

      // The node is not what its compiler expects, typically because its
      // expression failed to parse. Drop whatever was emitted for it so the
      // rest of the template still compiles.
      this.rollback(checkpoint);
      this.options.debug(
        new CompileError(
          `Invalid "${node.type.toLowerCase()}" directive`,
          this.template,
          node.loc,
        ),
      );
    }

    this.flushable = flushable;
  }

  async compileNodes(nodes: SyntaxNode[]) {
    for (const child of nodes) {
      await this.compileNode(child);
    }
  }

  private async compilePartial(
    path: string,
    node: IncludeNode,
    template: string,
  ) {
    try {
      const { code } = await new Compiler(
        this.options,
        undefined,
        true,
        false,
        this.includeLastState,
      ).compile(
        template,
        false,
        this.partials,
        this.blocks,
        this.sources,
        this.stylesheets,
        path,
      );

      this.partials.set(path, code);
    } catch {
      this.options.debug(
        new CompileError('Failed to compile template', this.template, node.loc),
      );
    }
  }
}
