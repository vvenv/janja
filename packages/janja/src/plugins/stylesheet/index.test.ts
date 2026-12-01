import { expect, it } from 'vitest';
import { compile, render } from '../../../test/__helper';

it('error', async () => {
  try {
    await compile('{{ stylesheet }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(
      `[CompileError: Unclosed "stylesheet"]`,
    );
  }

  try {
    await compile('{{ endstylesheet }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(
      `[CompileError: Unexpected "endstylesheet"]`,
    );
  }

  try {
    await compile('{{ stylesheets x }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error.message).toMatch(/should not have expression/);
  }
});

it('stylesheets emits collected bodies as-is', async () => {
  expect(
    await render(
      '{{ stylesheets }}{{ stylesheet }}<style>.a{color:red}</style>{{ endstylesheet }}',
      {},
    ),
  ).toBe('<style>.a{color:red}</style>');
});

it('stylesheets before include still gets partial css', async () => {
  expect(
    await render(
      '{{ include "sec" }}{{ stylesheets }}',
      {},
      {
        loader: async (name) =>
          name === 'sec'
            ? '{{ stylesheet }}<style>.hero{}</style>{{ endstylesheet }}{{ macro hero }}H{{ endmacro }}'
            : '',
      },
    ),
  ).toBe('<style>.hero{}</style>');
});

it('dedupes the same partial', async () => {
  expect(
    await render(
      '{{ include "sec" }}{{ include "sec" }}{{ stylesheets }}',
      {},
      {
        loader: async (name) =>
          name === 'sec'
            ? '{{ stylesheet }}<style>.once{}</style>{{ endstylesheet }}'
            : '',
      },
    ),
  ).toBe('<style>.once{}</style>');
});

it('layout pattern: section macros before layout, css in head', async () => {
  const html = await render(
    `{{ include "hero" }}
{{ include "base" }}
{{ block content }}
{{ call hero(settings) }}{{ endcall }}
{{ endblock }}`,
    { settings: { title: 'Hi' } },
    {
      loader: async (name) => {
        if (name === 'base') {
          return `<head>{{ stylesheets }}</head><body>{{ block content }}{{ endblock }}</body>`;
        }

        if (name === 'hero') {
          return `{{ stylesheet }}
<style>
.hero{color:red}
</style>
{{ endstylesheet }}
{{ macro hero(settings) }}
<section class="hero">{{= settings.title }}</section>
{{ endmacro }}`;
        }

        return '';
      },
    },
  );

  expect(html.replace(/\s+/g, ' ').trim()).toBe(
    '<head> <style> .hero{color:red} </style> </head><body> <section class="hero">Hi</section> </body>',
  );
});

it('second stylesheets is a no-op', async () => {
  expect(
    await render(
      '{{ stylesheet }}<style>.x{}</style>{{ endstylesheet }}{{ stylesheets }}|{{ stylesheets }}',
      {},
    ),
  ).toBe('<style>.x{}</style>|');
});
