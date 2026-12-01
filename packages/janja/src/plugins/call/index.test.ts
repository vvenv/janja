import { expect, it } from 'vitest';
import { compile } from '../../../test/__helper';

it('error', async () => {
  try {
    await compile('{{ call }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(
      `[CompileError: "call" requires expression]`,
    );
    expect(error.details).toMatchInlineSnapshot(`
      ""call" requires expression

      1│ {{ call }}
       │ ^        ^
      "
    `);
  }

  try {
    await compile('{{ call m }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(`[CompileError: Unclosed "call"]`);
    expect(error.details).toMatchInlineSnapshot(`
      "Unclosed "call"

      1│ {{ call m }}
       │ ^          ^


      Suggestions:
        1. The call marker is not closed properly.
           Fix: Add the closing marker for call.
           Example: {{ ... }}"
    `);
  }

  try {
    await compile('{{ endcall }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(`[CompileError: Unexpected "endcall"]`);
    expect(error.details).toMatchInlineSnapshot(`
      "Unexpected "endcall"

      1│ {{ endcall }}
       │ ^           ^


      Suggestions:
        1. An unexpected token was found in the template.
           Fix: Check your template syntax and ensure all markers are properly formatted."
    `);
  }
});

it('call', async () => {
  expect(await compile('{{ call m() }}{{ endcall }}')).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];s+=await c.m()(async()=>{let s="";return s;})??"";return s;})();"`,
  );
  expect(
    await compile('{{ call m(1, "2") }}3{{ endcall }}'),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];s+=await c.m(1,"2")(async()=>{let s="";s+="3";return s;})??"";return s;})();"`,
  );
});

it('macro and call', async () => {
  expect(
    await compile(
      "{{ macro m(x, y) }}{{= x }}{{ caller }}{{= y }}{{ endmacro }}{{ call m('f', 1) }}2{{ endcall }}",
    ),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];c.m=(...a_)=>async(_c)=>{let s="";const c_0={...c,x:a_[0],y:a_[1],};s+=e(c_0.x);s+=await _c?.()??"";s+=e(c_0.y);return s;};s+=await c.m("f",1)(async()=>{let s="";s+="2";return s;})??"";return s;})();"`,
  );
  expect(
    await compile(
      "{{ macro m(x='f', y=1) }}{{= x }}{{ caller }}{{= y }}{{ endmacro }}{{ call m() }}2{{ endcall }}",
    ),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];c.m=(...a_)=>async(_c)=>{let s="";const c_0={...c,x:a_[0]===undefined?"f":a_[0],y:a_[1]===undefined?1:a_[1],};s+=e(c_0.x);s+=await _c?.()??"";s+=e(c_0.y);return s;};s+=await c.m()(async()=>{let s="";s+="2";return s;})??"";return s;})();"`,
  );
});
