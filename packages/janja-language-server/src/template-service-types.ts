import type { TypesConfig } from './types-config.js';
import type { VirtualCode } from './virtual-code-types.js';

export interface TemplateServiceOptions {
  /** Unsaved text of a file, when an editor has it open */
  readOpenFile?: (file: string) => string | undefined;
  /** `typescript` module to use when the project has none of its own */
  typescriptFallback?: string;
}

export interface TemplateDiagnostic {
  message: string;
  /** Zero-based offsets */
  start: number;
  end: number;
}

export interface TemplateHover {
  /** Markdown */
  contents: string;
  start: number;
  end: number;
}

export interface TemplateLocation {
  file: string;
  /** Zero-based */
  start: { line: number; character: number };
  end: { line: number; character: number };
}

export interface TemplateDefinition {
  /** Zero-based offsets of what was clicked */
  start: number;
  end: number;
  targets: TemplateLocation[];
}

export interface TemplateCompletion {
  label: string;
  kind: 'variable' | 'property' | 'value' | 'file';
  detail?: string;
  /** Markdown */
  documentation?: string;
  /** Zero-based offsets of the text to replace, when not just the word */
  range?: [start: number, end: number];
}

export interface Root {
  directory: string;
  config: TypesConfig;
  filters: Set<string>;
}

export interface TypedTemplate extends VirtualCode {
  root: Root;
  text: string;
  file: string;
  version: number;
}
