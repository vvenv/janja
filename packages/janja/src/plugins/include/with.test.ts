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

it('rejects include with a non-string path', async () => {
  try {
    await parse('{{ include section with x }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error.message).toBe('"include" expects "path" or "path" with expr');
  }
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
