import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { render } from 'janja';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { TemplateService } from './template-service.js';

const files = {
  'types.ts': `
export interface Item {
  name: string;
  children?: Item[];
}
interface Globals {
  /** Name of the shop */
  brand: string;
  user: { email: string } | null;
  items: Item[];
  outer: string;
  owner: Item;
}
export type Section =
  | { type: 'hero'; settings: { title: string; size?: 'small' | 'large' } }
  | { type: 'grid'; settings: { columns: number } };
export type PageContext<P> = Globals & { page: P; sections: Section[] };
export type SectionContext<T> = Globals & Extract<Section, { type: T }>;
export type Shared = Globals;
export interface Filters {
  /** Doubles a number */
  double(value: number): number;
  t(key: string, vars?: Record<string, string | number>): string;
}
`,
  'janja.json': JSON.stringify({
    types: 'types.ts',
    contexts: {
      'pages/*': "PageContext<'*'>",
      'sections/*': "SectionContext<'*'>",
      'snippets/*': 'Shared',
    },
    filters: ['double', 't'],
    filter_types: 'Filters',
    locales: ['locales/en.default.json', 'shared/en.default.json'],
  }),
  'locales/en.default.json':
    '{\n  "general": {\n    "menu": "Menu",\n    "cart": { "title": "Cart" }\n  }\n}\n',
  'locales/de.json': '{ "general": { "menu": "Menü" } }',
  'shared/en.default.json': '{ "general": { "close": "Close" } }',
  'sections/hero.janja': '{{= settings.title }}',
  'sections/grid.janja': '{{= settings.columns }}',
  'snippets/item.janja':
    '{{#\n@param {string} name - Shown as the link\n@param {Item[]} [children]\n#}}\n{{= name }}{{= brand }}',
};

let root: string;
let service: TemplateService;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'janja-types-'));

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  service = new TemplateService({
    typescriptFallback: createRequire(import.meta.url).resolve('typescript'),
  });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const page = () => join(root, 'pages/index.janja');

function problems(text: string, file = page()) {
  return service
    .getDiagnostics(file, text)
    .map(({ message, start, end }) => `${text.slice(start, end)}: ${message}`);
}

/** `^` marks the cursor. */
function at(marked: string): [string, string, number] {
  return [page(), marked.replace('^', ''), marked.indexOf('^')];
}

function targets(marked: string) {
  return service
    .getDefinition(...at(marked))
    ?.targets.map(
      ({ file, start }) =>
        `${basename(file)}:${start.line + 1}:${start.character + 1}`,
    );
}

const labels = (marked: string) =>
  service.getCompletions(...at(marked)).map(({ label }) => label);

const data = {
  brand: 'Shop',
  user: null,
  items: [{ name: 'a' }, { name: 'b' }],
  outer: 'outer',
  owner: { name: 'a' },
  page: 'index',
  sections: [],
};

// What rendering does with names is what the types have to say about them
it.each([
  ['set in a branch', '{{ if brand }}{{ set x = 1 }}{{ endif }}{{= x }}', '1'],
  [
    'set in a loop stays there',
    '{{ set x = "a" }}{{ for i of items }}{{ set x = 1 }}{{ endfor }}{{= x | upper }}',
    'A',
  ],
  [
    'loop variables and loop',
    '{{ for i of items }}{{= loop.index }}{{= i.name | upper }}{{ endfor }}',
    '0A1B',
  ],
  [
    'destructuring',
    '{{ for (name, children = 1) of items }}{{= name | upper }}{{ endfor }}{{ set (outer) = items | first }}',
    'AB',
  ],
  ['with sees its value only', '{{ with owner }}{{= name }}{{ endwith }}', 'a'],
  ['capture', '{{ capture x }}hi{{ endcapture }}{{= x }}', 'hi'],
  [
    'iterating nothing',
    '{{ for i of user }}{{ else }}{{= outer }}{{ endfor }}',
    'outer',
  ],
  [
    'a name used again',
    '{{ for outer of items }}{{= outer.name }}{{ endfor }}{{= outer | upper }}',
    'abOUTER',
  ],
])('scopes: %s', async (name, template, output) => {
  expect(await render(template, { ...data })).toBe(output);

  // `user` is an object, not something to iterate
  if (name !== 'iterating nothing') {
    expect(problems(template)).toEqual([]);
  }
});

it('does not see names outside of their scope', () => {
  expect(problems('{{ for i of items }}{{ endfor }}{{= i }}')).toHaveLength(1);
  expect(problems('{{ with owner }}{{= brand }}{{ endwith }}')).toHaveLength(1);
});

it('reports data that is not there', () => {
  expect(problems('{{= brnd }}{{= user.email }}')).toEqual([
    'brnd: Unknown variable "brnd". Did you mean "brand"?',
    "user: 'user' is possibly 'null'.",
  ]);
  expect(problems('{{ if user }}{{= user.email }}{{ endif }}')).toEqual([]);
  expect(problems('{{= items | double }}')).toHaveLength(1);
  expect(problems('{{ with user }}{{= email }}{{ endwith }}')).toEqual([
    "user: Argument of type '{ email: string; } | null' is not assignable to parameter of type 'object'.\n  Type 'null' is not assignable to type 'object'.",
  ]);
});

it('checks what includes are given', () => {
  expect(
    problems(
      '{{ for i of items }}{{ include "snippets/item" with i }}{{ endfor }}',
    ),
  ).toEqual([]);
  expect(problems('{{ include "snippets/item" }}')).toEqual([
    '"snippets/item": Data for "snippets/item" does not match: missing name',
  ]);
  expect(problems('{{ include "snippets/nope" }}')).toEqual([
    '"snippets/nope": Template "snippets/nope" not found',
  ]);
});

it('checks every template a dynamic include can be', () => {
  const loop = (body: string) => `{{ for s of sections }}${body}{{ endfor }}`;

  expect(problems(loop('{{ include "sections/" + s.type with s }}'))).toEqual(
    [],
  );
  expect(
    problems(loop('{{ include "sections/" + s.type }}')).map((problem) =>
      problem.replace(/^.*?: /, ''),
    ),
  ).toEqual([
    'Data for "sections/grid" does not match: missing type, settings',
    'Data for "sections/hero" does not match: missing type, settings',
  ]);
  expect(problems(loop('{{ include "snippets/" + s.type with s }}'))).toEqual([
    '"snippets/" + s.type: No template in "snippets/" for hero | grid',
  ]);
});

it('describes data, parameters and filters', () => {
  const brand = service.getHover(...at('{{= br^and }}'))!.contents;

  expect(brand).toContain('brand: string');
  expect(brand).toContain('Name of the shop');
  expect(service.getHover(...at('{{= it^ems }}'))!.contents).toContain(
    'interface Item {\n  name: string;',
  );
  expect(service.getHover(...at('{{= 1 | dou^ble }}'))!.contents).toContain(
    'double(value: number): number',
  );

  const snippet = files['snippets/item.janja'];

  expect(
    service.getHover(
      join(root, 'snippets/item.janja'),
      snippet,
      snippet.indexOf('name }}'),
    )!.contents,
  ).toContain('Shown as the link');
});

it('goes to where things are declared', () => {
  expect(targets('{{= br^and }}')).toEqual(['types.ts:8:3']);
  expect(targets('{{ set x = 1 }}{{= ^x }}')).toEqual(['index.janja:1:8']);
  expect(targets('{{ include "snippets/^item" }}')).toEqual(['item.janja:1:1']);
});

it('connects translation keys with the default language', () => {
  expect(targets('{{= "general.^menu" | t }}')).toEqual([
    'en.default.json:3:5',
  ]);
  expect(
    targets('{{= ("general.close" if user else "general.cart.^title") | t }}'),
  ).toEqual(['en.default.json:4:15']);
  expect(service.getHover(...at('{{= "general.^menu" | t }}'))!.contents).toBe(
    '**general.menu**\n\n- `en` Menu\n- `de` Menü',
  );
  expect(problems('{{= "general.nope" | t(count=1) }}')).toEqual([
    '"general.nope": Unknown translation key "general.nope"',
  ]);
  expect(labels('{{= "gen^" | t }}')).toEqual([
    'general.menu',
    'general.cart.title',
    'general.close',
  ]);
});

it('completes names while the template does not parse', () => {
  expect(labels('{{ for i of items }}{{= i.^')).toEqual(['name', 'children']);
  expect(labels('{{ for i of items }}{{= ^ }}{{ endfor }}')).toEqual(
    expect.arrayContaining(['i', 'loop', 'brand']),
  );
  expect(labels('{{ include "^" }}')).toContain('snippets/item');
  expect(labels('text ^')).toEqual([]);
});

it('says why types are not checked', () => {
  const untyped = new TemplateService();

  expect(untyped.typesUnavailable(page())).toContain('install "typescript"');
  // The rest does not need them
  expect(untyped.getDiagnostics(page(), '{{= "x" | t }}')).toHaveLength(1);
});

it('resolves includes declared under janja.json "imports" namespaces', () => {
  const importedRoot = mkdtempSync(join(tmpdir(), 'janja-imports-'));
  const projectRoot = mkdtempSync(join(tmpdir(), 'janja-theme-'));

  try {
    writeFileSync(
      join(importedRoot, 'shared.janja'),
      '{{#\n@param {string} label\n#}}\n{{= label }}',
    );
    mkdirSync(join(projectRoot, 'layouts'), { recursive: true });
    writeFileSync(
      join(projectRoot, 'janja.json'),
      JSON.stringify({ imports: { shared: importedRoot } }),
    );

    const layout = join(projectRoot, 'layouts/base.janja');

    writeFileSync(layout, '{{ include "shared:shared" }}');

    const svc = new TemplateService();
    const text = '{{ include "shared:shared" }}';

    // The namespaced include exists: no "not found" diagnostic
    expect(svc.getDiagnostics(layout, text).map((d) => d.message)).toEqual([]);

    // Go-to-definition lands in the imported root
    const offset = text.indexOf('shared:shared') + 3;
    const definition = svc.getDefinition(layout, text, offset);

    expect(definition?.targets[0]?.file).toBe(
      join(importedRoot, 'shared.janja'),
    );

    // Completion lists templates of the namespaced root
    // Cursor just inside the closing quote of the namespaced include.
    const partial = '{{ include "shared:sh" }}';
    const cursor = partial.lastIndexOf('"') - 1;
    const completed = svc.getCompletions(layout, partial, cursor);

    expect(completed.map((c) => c.label)).toContain('shared:shared');

    // Undeclared namespaces are still rejected
    expect(
      svc
        .getDiagnostics(layout, '{{ include "other:nope" }}')
        .map((d) => d.message),
    ).toEqual(['Template "other:nope" not found']);
  } finally {
    rmSync(importedRoot, { recursive: true, force: true });
    rmSync(projectRoot, { recursive: true, force: true });
  }
});
