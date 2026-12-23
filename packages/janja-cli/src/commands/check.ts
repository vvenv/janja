import { readFile, stat } from 'fs/promises';
import { dirname, join, resolve } from 'path';
import { Command } from 'commander';
import {
  parseProjectFilters,
  PROJECT_CONFIG,
  validateTemplate,
  type ValidationError,
  validationFilters,
} from 'janja';
import { TemplateService } from 'janja-language-server/service';
import { createLoader, findTemplates } from './compile.js';

async function readProjectFilters(file: string) {
  let dir = dirname(resolve(file));

  while (true) {
    try {
      return validationFilters(
        parseProjectFilters(await readFile(join(dir, PROJECT_CONFIG), 'utf8')),
      );
    } catch (error) {
      if ((error as { code?: string }).code !== 'ENOENT') {
        throw error;
      }
    }

    const parent = dirname(dir);

    if (parent === dir) {
      return {};
    }

    dir = parent;
  }
}

export interface CheckResult {
  file: string;
  errors: ValidationError[];
  warnings: ValidationError[];
}

export const checkCommand = new Command('check')
  .description(
    'Validate templates, and their data when janja.json declares its types',
  )
  .argument('<input>', 'Template file or directory')
  .option('-r, --recursive', 'Also check templates in subdirectories')
  .option('--strict', 'Treat warnings, such as unknown filters, as errors')
  .action(
    async (
      input: string,
      options: { recursive?: boolean; strict?: boolean },
    ) => {
      const results = await checkTemplates(input, options);

      let problems = 0;

      for (const { file, errors, warnings } of results) {
        for (const { type, message, line, column } of [
          ...errors,
          ...warnings,
        ]) {
          console.log(
            `${file}:${line ?? 1}:${column ?? 1} ${type}: ${message}`,
          );
        }

        problems += errors.length + (options.strict ? warnings.length : 0);
      }

      console.log(
        `Checked ${results.length} template(s), ${problems} problem(s) found`,
      );

      if (problems) {
        process.exitCode = 1;
      }
    },
  );

/**
 * Validate a template file, or every template in a directory.
 */
export async function checkTemplates(
  input: string,
  { recursive }: { recursive?: boolean } = {},
): Promise<CheckResult[]> {
  const isDirectory = (await stat(input)).isDirectory();
  const files = isDirectory ? await findTemplates(input, recursive) : [input];
  const loader = createLoader(isDirectory ? input : dirname(input));
  const templates = new TemplateService();
  const paths = files.map((file) => resolve(file));

  templates.prepare(paths);

  return Promise.all(
    files.map(async (file, i) => {
      const text = await readFile(file, 'utf-8');
      const { errors, warnings } = await validateTemplate(text, {
        loader,
        filters: await readProjectFilters(file),
      });

      // Around a syntax error the template may be read differently than meant
      if (!errors.length) {
        for (const { message, start } of templates.getDiagnostics(paths[i])) {
          const before = text.slice(0, start);

          errors.push({
            type: 'error',
            message,
            line: before.split('\n').length,
            column: start - before.lastIndexOf('\n'),
          });
        }
      }

      const unavailable = templates.typesUnavailable(paths[i]);

      if (unavailable) {
        warnings.push({ type: 'warning', message: unavailable });
      }

      return { file, errors, warnings };
    }),
  );
}
