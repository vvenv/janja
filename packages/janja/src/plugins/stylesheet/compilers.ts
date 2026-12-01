import type { Compiler } from '../../compiler';
import type { StylesheetsNode } from './syntax';

/**
 * Stylesheet bodies are collected at compile time (like blocks) and emitted
 * only by `{{ stylesheets }}`. The site of `{{ stylesheet }}` itself writes
 * nothing.
 */
async function compileStylesheet() {
  // no-op: collected into Compiler.stylesheets
}

async function compileStylesheets(
  { loc }: StylesheetsNode,
  compiler: Compiler,
) {
  compiler.pushRaw(
    loc,
    // First `stylesheets` wins; later ones are ignored (same idea as blocks).
    // Bodies are emitted as-is — authors wrap CSS in `<style>` for IDE highlighting.
    'if(!ss_u++){',
    'for(const f_ of ss_)s+=await f_();',
    '}',
  );
}

export const compilers = {
  STYLESHEET: compileStylesheet,
  STYLESHEETS: compileStylesheets,
};
