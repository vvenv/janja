/**
 * Checks the plugin without Winc: the manifest, the locales, the files it names and
 * the highlighting rules. Run with `pnpm --filter winc-janja test`.
 */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const problems = [];

const fail = (message) => {
  problems.push(message);
};

const read = (path) => readFileSync(join(root, path), 'utf8');

const readJson = (path) => JSON.parse(read(path));

/** The categories a rule file may use. */
const kinds = new Set([
  'text',
  'skip',
  'word',
  'keyword',
  'builtin',
  'type',
  'string',
  'escape',
  'number',
  'comment',
  'function',
  'macro',
  'decorator',
  'property',
  'variable',
  'parameter',
  'constant',
  'namespace',
  'operator',
  'tag',
  'attribute',
  'heading',
  'emphasis',
  'strong',
  'link',
  'inserted',
  'deleted',
  'warning',
  'separator',
  'interpolation',
  'variant',
]);

const manifest = readJson('plugin.json');

/** The files the manifest names. */
const files = [];

for (const language of manifest.contributes?.languages ?? []) {
  if (language.grammar) {
    files.push(language.grammar);
  }
}

for (const icon of manifest.contributes?.fileIcons ?? []) {
  files.push(icon.icon);
}

for (const directory of manifest.contributes?.directoryIcons ?? []) {
  files.push(directory.icon);
}

for (const agent of manifest.contributes?.agentIcons ?? []) {
  files.push(agent.icon);
}

for (const snippet of manifest.contributes?.snippets ?? []) {
  files.push(snippet.path);
}

for (const fragment of manifest.contributes?.grammarFragments ?? []) {
  files.push(fragment);
}

for (const file of files) {
  if (!existsSync(join(root, file))) {
    fail(`the manifest names a file that does not exist: ${file}`);
  }
}

/** The texts of the manifest, in the form `%key%`. */
const keys = new Set();

const findKeys = (value) => {
  if (typeof value === 'string') {
    const match = /^%([^%]+)%$/.exec(value);

    if (match) {
      keys.add(match[1]);
    }
  } else if (Array.isArray(value)) {
    value.forEach(findKeys);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(findKeys);
  }
};

findKeys(manifest);

const locales = {};

for (const path of ['locales/en-US.json', 'locales/zh-CN.json']) {
  if (!existsSync(join(root, path))) {
    fail(`the locale file is missing: ${path}`);
    continue;
  }

  locales[path] = readJson(path);
}

for (const [path, locale] of Object.entries(locales)) {
  for (const key of keys) {
    if (!(key in locale)) {
      fail(`${path} has no text for the key ${key}`);
    }
  }
}

const english = locales['locales/en-US.json'] ?? {};

for (const [path, locale] of Object.entries(locales)) {
  for (const key of Object.keys(english)) {
    if (!(key in locale)) {
      fail(`${path} has no text for the key ${key}`);
    }
  }
}

/** The highlighting rules. */
const grammar = read('syntax/janja.syntax');

const words = (line) =>
  line
    .replace(/\s+#.*$/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const modes = new Set();
const categories = new Set();
const referenced = new Set();

for (const line of grammar.split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) {
    continue;
  }

  const parts = words(line);

  if (!line.startsWith(' ') && !line.startsWith('\t')) {
    if (parts[0] === 'mode') {
      modes.add(parts[1]);
    }

    if (parts[0] === 'keywords') {
      categories.add(parts[1]);
    }

    if (parts[0] === 'role') {
      categories.add(parts[1]);
      categories.add(parts[parts.indexOf('->') + 1]);
    }

    continue;
  }

  const rule = parts[0]?.match(/^\/(.*)\/$/);

  if (rule) {
    categories.add(parts[1]);

    for (const action of parts.slice(2)) {
      if (action === 'push' || action === 'switch') {
        referenced.add(parts[parts.indexOf(action) + 1]);
      }
    }
  }
}

for (const mode of referenced) {
  if (!modes.has(mode)) {
    fail(`the rules use an unknown mode: ${mode}`);
  }
}

for (const category of categories) {
  if (!kinds.has(category)) {
    fail(`the rules use an unknown category: ${category}`);
  }
}

const language = /^language\s+(\S+)$/m.exec(grammar)?.[1];

const ids = (manifest.contributes?.languages ?? []).map((entry) => entry.id);

if (!ids.includes(language)) {
  fail(
    `the rules describe the language ${language}, which the manifest does not define`,
  );
}

if (problems.length) {
  for (const problem of problems) {
    console.error(`- ${problem}`);
  }

  console.error(`${problems.length} problem(s) found`);
  process.exit(1);
}

console.log('the plugin is consistent');
