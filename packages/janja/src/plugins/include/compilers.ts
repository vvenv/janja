import type { Compiler } from '../../compiler';
import { ExpCompiler } from '../../exp/exp-compiler';
import { TOP_CONTEXT } from '../../param-names';
import { type IncludeNode, isStringLit } from './syntax';

async function compileInclude(
  { val, loc, withExp }: IncludeNode,
  compiler: Compiler,
) {
  const expCompiler = new ExpCompiler();
  const path = isStringLit(val)
    ? JSON.stringify(val.value)
    : expCompiler.compile(val, compiler.context);

  if (withExp) {
    const merged = `{...${compiler.context},...${expCompiler.compile(withExp, compiler.context)}}`;

    compiler.pushRaw(loc, `s+=await p[${path}]?.(${merged})??"";`);

    return;
  }

  // Plain include always sees the top-level context, not loop/with scopes.
  compiler.pushRaw(loc, `s+=await p[${path}]?.(${TOP_CONTEXT})??"";`);
}

export const compilers = {
  INCLUDE: compileInclude,
};
