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

  // Emit the partial call, against the top context for a plain include or a
  // merged scope for `include … with`.
  const emit = withExp
    ? `s+=await p[${path}]?.({...${compiler.context},...${expCompiler.compile(withExp, compiler.context)}})??"";`
    : `s+=await p[${path}]?.(${TOP_CONTEXT})??"";`;

  // `once`: render the first occurrence only. The registry lives in the root
  // script's closure, so occurrences spread across different files (a root
  // template and its partials) still deduplicate at runtime.
  if (modifier === 'once') {
    compiler.pushRaw(loc, `if(!inc_[${path}]){inc_[${path}]=1;${emit}}`);

    return;
  }

  // `last`: emit only at the final occurrence within the template file,
  // determined at compile time from the counts collected alongside partials.
  // Static string paths only — a dynamic path has no stable identity to count.
  if (modifier === 'last' && isStringLit(val)) {
    const counts: Map<string, { total: number; emitted: number }> =
      compiler.state.includeLast;
    const entry = counts?.get(val.value);

    if (entry) {
      entry.emitted += 1;

      if (entry.emitted < entry.total) {
        // Not the last occurrence — emit nothing.
        return;
      }
    }
  }

  compiler.pushRaw(loc, emit);
}

export const compilers = {
  INCLUDE: compileInclude,
};
