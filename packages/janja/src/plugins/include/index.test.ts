import { expect, it } from 'vitest';
import { parse } from '../../../test/__helper';

it('error', async () => {
  try {
    await parse('{{ include }}');
    expect(true).toBe(false);
  } catch (error: any) {
    expect(error).toMatchInlineSnapshot(
      `[CompileError: "include" requires expression]`,
    );
    expect(error.details).toMatchInlineSnapshot(`
      ""include" requires expression

      1│ {{ include }}
       │ ^           ^
      "
    `);
  }
});

it('include', async () => {
  expect(
    await parse(
      '{{ include "head" }}{{ include "empty" }}{{ include "body" }}',
    ),
  ).toMatchInlineSnapshot(`
    RootNode {
      "body": [
        IncludeNode {
          "body": undefined,
          "loc": {
            "end": {
              "column": 21,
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
            "raw": ""head"",
            "type": "LIT",
            "value": "head",
          },
          "withExp": null,
        },
        IncludeNode {
          "body": undefined,
          "loc": {
            "end": {
              "column": 42,
              "line": 1,
            },
            "start": {
              "column": 21,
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
                "column": 39,
                "line": 1,
              },
              "start": {
                "column": 32,
                "line": 1,
              },
            },
            "raw": ""empty"",
            "type": "LIT",
            "value": "empty",
          },
          "withExp": null,
        },
        IncludeNode {
          "body": undefined,
          "loc": {
            "end": {
              "column": 62,
              "line": 1,
            },
            "start": {
              "column": 42,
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
                "column": 59,
                "line": 1,
              },
              "start": {
                "column": 53,
                "line": 1,
              },
            },
            "raw": ""body"",
            "type": "LIT",
            "value": "body",
          },
          "withExp": null,
        },
      ],
      "loc": {
        "end": {
          "column": 62,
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
