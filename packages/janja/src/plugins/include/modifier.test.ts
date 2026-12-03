import { expect, it } from 'vitest';
import { render } from '../../../test/__helper';

const partials: Record<string, string> = {
  greeting: 'Hello',
  a: 'A',
  b: 'B',
  // A partial that itself includes a shared snippet, to prove `once`
  // deduplicates across different files rather than within one.
  'one-a': '1{{ include "shared" once }}',
  'one-b': '2{{ include "shared" once }}',
  'last-a': 'A{{ include "greeting" last }}',
  'last-b': 'B{{ include "greeting" last }}',
  'measured-a': 'A{{ include "measured" last }}',
  'measured-b': 'B{{ include "measured" last }}',
  measured: '{{= value | count }}',
  labelled: '{{= label }}',
  row: '{{= label }}{{ include "greeting" last }}',
  shared: 'S',
};

const loader = async (path: string) => {
  const src = partials[path];

  if (src == null) {
    throw new Error(`template not found: ${path}`);
  }

  return src;
};

// `once` — the first occurrence renders, later ones are skipped.

it('single include once renders normally', async () => {
  expect(await render('1{{ include "greeting" once }}2', {}, { loader })).toBe(
    '1Hello2',
  );
});

it('once renders the first site only', async () => {
  expect(
    await render(
      '1{{ include "greeting" once }}2{{ include "greeting" once }}3{{ include "greeting" once }}4',
      {},
      { loader },
    ),
  ).toBe('1Hello234');
});

it('once deduplicates across different files', async () => {
  // "one-a" and "one-b" are separate partials that each `include "shared"
  // once`; the first file's site renders, the second's is skipped.
  expect(
    await render(
      '{{ include "one-a" }}{{ include "one-b" }}{{ include "shared" once }}',
      {},
      { loader },
    ),
  ).toBe('1S2');
});

it('plain includes are unaffected by a prior once site', async () => {
  // The `once` registry is written and read by `once` sites only; a plain
  // include of the same path still renders.
  expect(
    await render(
      '{{ include "greeting" once }}{{ include "greeting" }}',
      {},
      { loader },
    ),
  ).toBe('HelloHello');
});

it('once supports include … with', async () => {
  expect(
    await render(
      '{{ include "greeting" with name once }}{{ include "greeting" once }}',
      { name: 'x' },
      { loader },
    ),
  ).toBe('Hello');
});

it('once tracks different paths independently', async () => {
  expect(
    await render(
      '{{ include "a" once }}{{ include "b" once }}{{ include "a" once }}',
      {},
      { loader },
    ),
  ).toBe('AB');
});

it('once handles object-prototype property names as normal paths', async () => {
  const templates = new Map([
    ['constructor', 'C'],
    ['toString', 'T'],
    ['__proto__', 'P'],
  ]);
  const safeLoader = async (path: string) => {
    const template = templates.get(path);

    if (template == null) {
      throw new Error(`template not found: ${path}`);
    }

    return template;
  };

  expect(
    await render(
      '{{ include "constructor" once }}{{ include "constructor" once }}{{ include "toString" once }}{{ include "toString" once }}{{ include "__proto__" once }}{{ include "__proto__" once }}',
      {},
      { loader: safeLoader },
    ),
  ).toBe('CTP');
});

// `last` — the last visible occurrence in the entire render is placed at its
// call site, including occurrences in nested partials and loop iterations.

it('single include last renders normally', async () => {
  expect(await render('1{{ include "greeting" last }}2', {}, { loader })).toBe(
    '1Hello2',
  );
});

it('last renders the final site, earlier sites produce nothing', async () => {
  expect(
    await render(
      '1{{ include "greeting" last }}2{{ include "greeting" last }}3{{ include "greeting" last }}4',
      {},
      { loader },
    ),
  ).toBe('123Hello4');
});

it('last deduplicates across partials and renders at the final call site', async () => {
  expect(
    await render(
      '{{ include "last-a" }}{{ include "last-b" }}',
      {},
      { loader },
    ),
  ).toBe('ABHello');
});

it('renders only the final include target', async () => {
  let executions = 0;

  expect(
    await render(
      '{{ include "measured-a" }}{{ include "measured-b" }}',
      { value: 'Hello' },
      {
        loader,
        filters: {
          count(value: string) {
            executions += 1;

            return value;
          },
        },
      },
    ),
  ).toBe('ABHello');
  expect(executions).toBe(1);
});

it('last captures the context at the final loop occurrence', async () => {
  expect(
    await render(
      '{{ for row of rows }}{{ include "labelled" with row last }}{{ endfor }}',
      { rows: [{ label: 'A' }, { label: 'B' }] },
      { loader },
    ),
  ).toBe('B');
});

it('last follows runtime order when a partial is included repeatedly', async () => {
  expect(
    await render(
      '{{ for row of rows }}{{ include "row" with row }}{{ endfor }}',
      { rows: [{ label: 'A' }, { label: 'B' }] },
      { loader },
    ),
  ).toBe('ABHello');
});

it('last tracks different paths independently', async () => {
  // "a" appears at positions 1 and 3, "b" only at position 2.
  expect(
    await render(
      '{{ include "a" last }}{{ include "b" last }}{{ include "a" last }}',
      {},
      { loader },
    ),
  ).toBe('BA');
});

it('last with a dynamic path falls back to plain include', async () => {
  // A dynamic path has no compile-time identity to count, so `last`
  // degrades to a plain include. The partial is preloaded so the dynamic
  // path can resolve at runtime.
  expect(
    await render(
      '{{ include p last }}{{ include p last }}',
      { p: 'greeting' },
      {
        loader,
        preloadIncludes: ['greeting'],
      },
    ),
  ).toBe('HelloHello');
});

// Malformed usage still errors like a plain include.

it('error on an unknown trailing token', async () => {
  await expect(
    render('{{ include "greeting" bogus }}', {}, { loader }),
  ).rejects.toMatchObject({ name: 'CompileError' });
});
