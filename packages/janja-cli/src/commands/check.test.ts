import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises';
import { createRequire } from 'module';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { checkTemplates } from './check.js';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'janja-check-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

it('reports errors and warnings per file', async () => {
  await writeFile(join(dir, 'good.janja'), '{{= a | upper }}');
  await writeFile(join(dir, 'bad.janja'), 'x\n{{ if a }}{{= b | nope }}');
  await writeFile(join(dir, 'ignored.txt'), '{{ if }}');

  const results = await checkTemplates(dir);

  expect(results.map(({ file }) => file)).toEqual([
    join(dir, 'bad.janja'),
    join(dir, 'good.janja'),
  ]);
  expect(results[0].errors).toEqual([
    expect.objectContaining({ message: 'Unclosed "if"', line: 2, column: 1 }),
  ]);
  expect(results[0].warnings).toEqual([
    expect.objectContaining({ message: 'Unknown filter "nope"' }),
  ]);
  expect(results[1]).toMatchObject({ errors: [], warnings: [] });
});

it('checks host filters declared in the nearest janja.json', async () => {
  await writeFile(join(dir, 'janja.json'), '{"filters":["outer"]}');

  const theme = join(dir, 'theme');

  await mkdir(theme);
  await writeFile(join(theme, 'janja.json'), '{"filters":["image_srcset"]}');

  const file = join(theme, 'card.janja');

  await writeFile(file, '{{= url | image_srcset("card") | outer }}');

  const [result] = await checkTemplates(file);

  expect(result.errors).toEqual([]);
  expect(result.warnings).toEqual([
    expect.objectContaining({ message: 'Unknown filter "outer"' }),
  ]);
});

it('checks a single file', async () => {
  await writeFile(join(dir, 'one.html'), '{{ endfor }}');

  const [result] = await checkTemplates(join(dir, 'one.html'));

  expect(result.errors[0].message).toBe('Unexpected "endfor"');
});

it('checks data against the types declared in janja.json', async () => {
  await mkdir(join(dir, 'pages'));
  await mkdir(join(dir, 'node_modules'));
  await symlink(
    dirname(createRequire(import.meta.url).resolve('typescript/package.json')),
    join(dir, 'node_modules', 'typescript'),
  );
  await writeFile(
    join(dir, 'types.ts'),
    'export interface Page { title: string }',
  );
  await writeFile(
    join(dir, 'janja.json'),
    '{"types":"types.ts","contexts":{"pages/*":"Page"}}',
  );
  await writeFile(
    join(dir, 'pages', 'home.janja'),
    '{{= title }}\n{{= titel }}',
  );

  const [result] = await checkTemplates(join(dir, 'pages', 'home.janja'));

  expect(result.warnings).toEqual([]);
  expect(result.errors).toEqual([
    {
      type: 'error',
      message: 'Unknown variable "titel". Did you mean "title"?',
      line: 2,
      column: 5,
    },
  ]);
});
