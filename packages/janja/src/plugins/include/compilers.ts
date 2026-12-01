import type { Compiler } from '../../compiler';
import { ExpCompiler } from '../../exp/exp-compiler';
import { TOP_CONTEXT } from '../../param-names';
import type { IncludeNode } from './syntax';

async function compileInclude(
  { val: { value }, loc, withExp }: IncludeNode,
  compiler: Compiler,
) {
  const path = JSON.stringify(value);

  if (withExp) {
    const expCompiler = new ExpCompiler();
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
