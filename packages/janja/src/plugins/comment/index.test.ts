import { expect, it } from 'vitest';
import { compile } from '../../../test/__helper';

it('comment', async () => {
  expect(await compile('{{# foo #}}')).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];s+="<!-- foo -->";return s;})();"`,
  );
  expect(await compile('{{# foo\nbar #}}')).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];s+="<!-- foo\\nbar -->";return s;})();"`,
  );
  expect(
    await compile('{{# {{ if x }}id{{ endif }} #}}'),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];s+="<!-- {{ if x }}id{{ endif }} -->";return s;})();"`,
  );
});

it('w/ stripComments', async () => {
  expect(
    await compile('{{# foo #}}', { stripComments: true }),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];return s;})();"`,
  );
  expect(
    await compile('{{# foo\nbar #}}', { stripComments: true }),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];return s;})();"`,
  );
  expect(
    await compile('{{# {{ if x }}id{{ endif }} #}}', { stripComments: true }),
  ).toMatchInlineSnapshot(
    `"return(async()=>{let s="",r_;const u_=(n)=>{throw new Error('Unknown filter "'+n+'"')};let ss_u=0;const ss_=[];return s;})();"`,
  );
});
