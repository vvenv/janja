/* eslint-disable no-template-curly-in-string */
import { filters as builtinFilters } from 'janja';
import { expect, it } from 'vitest';
import { filterDocs } from './filter-docs.js';
import {
  formatDocument,
  getCompletions,
  getDefinition,
  getDiagnostics,
  getHover,
  parseProjectFilterDocs,
  parseProjectFilters,
} from './service.js';

// `^` marks the cursor
const complete = (marked: string) =>
  getCompletions(marked.replace('^', ''), marked.indexOf('^')).map(
    ({ label }) => label,
  );

it('reports errors and warnings with zero-based ranges', async () => {
  expect(await getDiagnostics('ok {{= a | upper }}')).toEqual([]);

  expect(
    await getDiagnostics('line\n  {{ if }}x{{ endif }}\n{{= a | nope }}'),
  ).toEqual([
    {
      severity: 'error',
      message: '"if" requires expression',
      line: 1,
      column: 2,
      length: 8,
    },
    {
      severity: 'error',
      message: 'Unexpected "endif"',
      line: 1,
      column: 11,
      length: 11,
    },
    {
      severity: 'warning',
      message: 'Unknown filter "nope"',
      line: 2,
      column: 8,
      length: 4,
    },
  ]);
});

it('recognizes declared project filters but still flags typos', async () => {
  const names = parseProjectFilters(
    '{"filters":["image_srcset","image_srcset",42,"bad filter"]}',
  );

  expect(names).toEqual(['image_srcset']);
  expect(
    await getDiagnostics('{{= url | image_srcset | image_srcste }}', names),
  ).toEqual([
    expect.objectContaining({ message: 'Unknown filter "image_srcste"' }),
  ]);
  expect(getCompletions('{{= url | ', 10, names)).toContainEqual({
    kind: 'filter',
    label: 'image_srcset',
    detail: 'project filter',
  });
  expect(parseProjectFilters('{')).toEqual([]);
});

it('never fails on unfinished input', async () => {
  for (const text of ['{{', '{{= ', '{{ if', '{{= a |', '{{# x', '}}', '']) {
    expect(Array.isArray(await getDiagnostics(text))).toBe(true);
  }
});

it('completes directives at the start of a tag', () => {
  expect(complete('{{ ^')).toContain('for');
  expect(complete('{{ en^')).toContain('endif');
  expect(complete('a {{= x }} {{- ^')).toContain('include');
  expect(
    getCompletions('{{ ', 3).find(({ label }) => label === 'for')?.snippet,
  ).toBe('for ${1:item} of ${2:items} }}$0{{ endfor');
});

it('completes filters after a pipe', () => {
  expect(complete('{{= name | ^')).toEqual(
    expect.arrayContaining(['upper', 'lower', 'json', 'safe', 'truncate']),
  );
  expect(complete('{{ if a | up^')).toContain('upper');
  expect(complete('{{= name | ^')).not.toContain('for');
});

it('completes keywords inside expressions', () => {
  expect(complete('{{ if a ^')).toEqual(expect.arrayContaining(['and', 'eq']));
  expect(complete('{{= ^')).toContain('not');
  expect(complete('{{= a.^')).toEqual([]);
});

it('offers nothing outside tags or inside comments', () => {
  expect(complete('plain ^')).toEqual([]);
  expect(complete('{{= a }} ^')).toEqual([]);
  expect(complete('{{# note ^')).toEqual([]);
});

it('formats documents', () => {
  expect(formatDocument('<p>{{=a|upper}}</p>')).toBe('<p>{{= a | upper }}</p>');
  expect(formatDocument('<p>\n{{=a|upper}}\n</p>')).toBe(
    '<p>\n  {{= a | upper }}\n</p>',
  );
  expect(formatDocument('<p>\n  {{= a }}\n</p>')).toBeNull();
  expect(formatDocument('{{= a')).toBeNull();
});

it('formats documents with a custom print width', () => {
  const template = '<div class="a" data-x="1">x</div>';

  expect(formatDocument(template, { printWidth: 20 })).toBe(
    '<div class="a"\n  data-x="1"\n  >x</div>',
  );
  expect(formatDocument(template, { printWidth: 0 })).toBeNull();
});

it('returns the include path and span for cmd+click', () => {
  // cursor anywhere inside the string literal
  const text = 'hello\n{{ include "./partials/header.janja" }}\nworld';
  const pathStart = text.indexOf('"');
  const pathEnd = text.lastIndexOf('"') + 1;
  const pathMid = Math.floor((pathStart + pathEnd) / 2);

  expect(getDefinition(text, pathMid)).toEqual({
    path: './partials/header.janja',
    start: pathStart,
    end: pathEnd,
  });

  // cursor on the opening quote
  expect(getDefinition(text, pathStart)).toEqual({
    path: './partials/header.janja',
    start: pathStart,
    end: pathEnd,
  });

  // cursor on the closing quote
  expect(getDefinition(text, pathEnd)).toEqual({
    path: './partials/header.janja',
    start: pathStart,
    end: pathEnd,
  });

  // single-quoted path
  const single = "{{ include './footer' }}";
  const sq = single.indexOf("'");
  const eq = single.lastIndexOf("'") + 1;

  expect(getDefinition(single, sq + 1)).toEqual({
    path: './footer',
    start: sq,
    end: eq,
  });

  // cursor outside the include tag → null
  expect(getDefinition(text, 0)).toBeNull();
  expect(getDefinition(text, text.length - 1)).toBeNull();

  // cursor inside a non-include tag → null
  expect(getDefinition('{{= "hello" }}', 5)).toBeNull();
});

it('shows project filter signatures supplied by janja.json', () => {
  const docs = parseProjectFilterDocs(
    JSON.stringify({
      filter_docs: {
        image_width: {
          signature: '(source: unknown, width: number): unknown',
          description: 'Creates a resized image URL.',
        },
      },
    }),
  );

  const hover = getHover('{{= image | image_width(360) }}', 20, docs);

  expect(hover?.contents).toContain(
    'image_width(source: unknown, width: number): unknown',
  );
  expect(hover?.contents).toContain('Creates a resized image URL.');
});

it('documents directives and built-in filters on hover', () => {
  const text = '{{ for x of list }}{{= x | upper | mine }}{{ endfor }} for';

  expect(getHover(text, 4)).toMatchObject({ start: 3, end: 6 });
  expect(getHover(text, 4)?.contents).toContain('{{ for item of items }}');
  expect(getHover(text, text.indexOf('upper') + 2)).toEqual({
    contents:
      '### `upper` — built-in filter\n\n```ts\nupper(value?: string): string\n```\n\nConverts a string to uppercase.\n\nThe piped value is passed as the first argument.',
    start: text.indexOf('upper'),
    end: text.indexOf('upper') + 5,
  });

  const truncate = getHover('{{= title | truncate(32) }}', 18);

  expect(truncate?.contents).toContain(
    'truncate(value: string, maxLength: number, truncateStr?: string): string',
  );
  expect(truncate?.contents).toContain(
    'Shortens a string to a maximum length.',
  );
  expect(
    Object.keys(builtinFilters).filter((name) => !filterDocs[name]),
  ).toEqual([]);
  // unknown filters, variables and plain text have nothing to show
  expect(getHover(text, text.indexOf('mine') + 1)).toBeNull();
  expect(getHover(text, text.indexOf('list') + 1)).toBeNull();
  expect(getHover(text, text.length - 1)).toBeNull();
});
