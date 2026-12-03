import type { Compiler } from '../../compiler';
import { ExpCompiler } from '../../exp/exp-compiler';
import { TOP_CONTEXT } from '../../param-names';
import { type IncludeNode, isStringLit } from './syntax';

async function compileInclude(
  { val, loc, withExp, modifier }: IncludeNode,
  compiler: Compiler,
) {
  const expCompiler = new ExpCompiler();
  const path = isStringLit(val)
    ? JSON.stringify(val.value)
    : expCompiler.compile(val, compiler.context);
  const context = withExp
    ? `{...${compiler.context},...${expCompiler.compile(withExp, compiler.context)}}`
    : TOP_CONTEXT;

  if (modifier === 'last' && isStringLit(val)) {
    // Mark every runtime occurrence. The root script resolves these markers
    // after rendering and keeps only the last visible occurrence per path.
    compiler.pushRaw(
      loc,
      '{',
      'const ilm_="\\u0000JLAST"+il_n_+":"+(il_i_++)+"\\u0000";',
      `const ilc_=${context};`,
      `il_.set(ilm_,{path:${JSON.stringify(val.value)},render:async()=>{return (await p[${path}]?.(ilc_))??"";}});`,
      's+=ilm_;',
      '}',
    );

    return;
  }

  const emit = `s+=await p[${path}]?.(${context})??"";`;

  // `once`: render the first occurrence only. The registry lives in the root
  // script's closure, so occurrences spread across different files (the root
  // template and its partials) still deduplicate at runtime.
  if (modifier === 'once') {
    compiler.pushRaw(
      loc,
      `{const inc_p_=${path};if(!inc_.has(inc_p_)){inc_.add(inc_p_);s+=await p[inc_p_]?.(${context})??"";}}`,
    );

    return;
  }

  compiler.pushRaw(loc, emit);
}

export const compilers = {
  INCLUDE: compileInclude,
};
