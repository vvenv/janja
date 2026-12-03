import type { Compiler } from '../../compiler';

/**
 * Add the page-wide `include … last` registry and resolver to the root script.
 * The runtime walks rendered markers in reverse document order, so nested
 * partials and repeated includes inside loops are handled in render order.
 */
export function pushIncludeLastRuntime(compiler: Compiler) {
  compiler.pushRaw(
    null,
    'const il_=new Map();',
    'let il_i_=0;',
    'const il_n_=Math.random().toString(36).slice(2);',
    'const il_re_=/\\u0000JLAST[a-z0-9]+:\\d+\\u0000/g;',
    'const il_resolve_=async(v_,seen_=new Set())=>{',
    'const matches_=[...v_.matchAll(il_re_)];',
    'let cursor_=v_.length;',
    'const parts_=[];',
    'for(let i_=matches_.length-1;i_>=0;i_--){',
    'const match_=matches_[i_],marker_=match_[0],start_=match_.index,item_=il_.get(marker_);',
    'parts_.push(v_.slice(start_+marker_.length,cursor_));',
    'if(item_&&!seen_.has(item_.path)){',
    'const output_=await il_resolve_(await item_.render(),seen_);',
    'if(!seen_.has(item_.path)){seen_.add(item_.path);parts_.push(output_);}',
    '}',
    'cursor_=start_;',
    '}',
    'parts_.push(v_.slice(0,cursor_));',
    'return parts_.reverse().join("");',
    '};',
  );
}
