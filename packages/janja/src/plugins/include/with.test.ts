import { expect, it } from 'vitest';
import { parse, render } from '../../../test/__helper';

it('parses include with', async () => {
  expect(await parse('{{ include "part" with section }}'))
    .toMatchInlineSnapshot(`
      RootNode {
        "body": [
          IncludeNode {
            "body": undefined,
            "loc": {
              "end": {
                "column": 34,
                "line": 1,
              },
              "start": {
                "column": 1,
                "line": 1,
              },
            },
            "modifier": null,
            "strip": {
              "after": false,
              "before": false,
            },
            "type": "INCLUDE",
            "val": {
              "loc": {
                "end": {
                  "column": 18,
                  "line": 1,
                },
                "start": {
                  "column": 12,
                  "line": 1,
                },
              },
              "raw": ""part"",
              "type": "LIT",
              "value": "part",
            },
            "withExp": {
              "loc": {
                "end": {
                  "column": 31,
                  "line": 1,
                },
                "start": {
                  "column": 24,
                  "line": 1,
                },
              },
              "raw": "section",
              "type": "ID",
              "value": "section",
            },
          },
        ],
        "loc": {
          "end": {
            "column": 34,
            "line": 1,
          },
          "start": {
            "column": 1,
            "line": 1,
          },
        },
        "type": "TEMPLATE",
      }
    `);
});

it('parses include with a variable path', async () => {
  expect(await parse('{{ include path with section }}')).toMatchInlineSnapshot(`
    RootNode {
      "body": [
        IncludeNode {
          "body": undefined,
          "loc": {
            "end": {
              "column": 32,
              "line": 1,
            },
            "start": {
              "column": 1,
              "line": 1,
            },
          },
          "modifier": null,
          "strip": {
            "after": false,
            "before": false,
          },
          "type": "INCLUDE",
          "val": {
            "loc": {
              "end": {
                "column": 16,
                "line": 1,
              },
              "start": {
                "column": 12,
                "line": 1,
              },
            },
            "raw": "path",
            "type": "ID",
            "value": "path",
          },
          "withExp": {
            "loc": {
              "end": {
                "column": 29,
                "line": 1,
              },
              "start": {
                "column": 22,
                "line": 1,
              },
            },
            "raw": "section",
            "type": "ID",
            "value": "section",
          },
        },
      ],
      "loc": {
        "end": {
          "column": 32,
          "line": 1,
        },
        "start": {
          "column": 1,
          "line": 1,
        },
      },
      "type": "TEMPLATE",
    }
  `);
});

it('merges with-object onto the surrounding scope', async () => {
  expect(
    await render(
      '{{ include "part" with section }}',
      {
        brand: 'Shop',
        section: { settings: { title: 'Hi' } },
      },
      {
        loader: async () => '{{= brand }}:{{= settings.title }}',
      },
    ),
  ).toBe('Shop:Hi');
});

it('lets with properties override surrounding names', async () => {
  expect(
    await render(
      '{{ include "part" with section }}',
      {
        title: 'outer',
        section: { title: 'inner' },
      },
      {
        loader: async () => '{{= title }}',
      },
    ),
  ).toBe('inner');
});

it('sees loop variables when with merges the current scope', async () => {
  expect(
    await render(
      '{{ for section of sections }}{{ include "part" with section }}{{ endfor }}',
      {
        brand: 'X',
        sections: [{ settings: { title: 'A' } }, { settings: { title: 'B' } }],
      },
      { loader: async () => '[{{= brand }}:{{= settings.title }}]' },
    ),
  ).toBe('[X:A][X:B]');
});

it('plain include still ignores loop variables', async () => {
  expect(
    await render(
      '{{ for section of sections }}{{ include "part" }}{{ endfor }}',
      { brand: 'X', sections: [{ settings: { title: 'A' } }] },
      {
        loader: async () =>
          '{{= brand }}:{{= settings.title if settings else "" }}',
      },
    ),
  ).toBe('X:');
});

it('resolves a variable path against preloadIncludes', async () => {
  expect(
    await render(
      '{{ for section of sections }}{{ include "sections/" + section.type with section }}{{ endfor }}',
      {
        brand: 'X',
        sections: [
          { type: 'hero', settings: { title: 'A' } },
          { type: 'grid', settings: { title: 'B' } },
        ],
      },
      {
        preloadIncludes: ['sections/hero', 'sections/grid'],
        loader: async (name) =>
          name.startsWith('sections/')
            ? `[{{= brand }}:{{= settings.title }}]`
            : '',
      },
    ),
  ).toBe('[X:A][X:B]');
});

it('collects stylesheets from preloadIncludes for dynamic paths', async () => {
  expect(
    await render(
      '{{ include "layout" }}{{ block content }}{{ include "sections/" + type with section }}{{ endblock }}',
      { type: 'hero', section: { settings: { title: 'Hi' } } },
      {
        preloadIncludes: ['sections/hero'],
        loader: async (name) => {
          if (name === 'layout') {
            return '<head>{{ stylesheets }}</head><body>{{ block content }}{{ endblock }}</body>';
          }

          if (name === 'sections/hero') {
            return '{{ stylesheet }}<style>.hero{}</style>{{ endstylesheet }}{{= settings.title }}';
          }

          return '';
        },
      },
    ),
  ).toBe('<head><style>.hero{}</style></head><body>Hi</body>');
});

it('missing dynamic path renders empty like a missing static include', async () => {
  expect(await render('{{ include path }}', { path: 'missing' }, {})).toBe('');
});
