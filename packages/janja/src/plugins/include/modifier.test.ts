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

// `last` — the last occurrence within the template file renders.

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
