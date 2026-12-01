import { resolveSecurityLimits } from './security';
import type { Mapping } from './source-map';
import type { CompilerOptions, RendererOptions, Script } from './types';

export interface CompiledTemplate {
  code: string;
  mappings: Mapping[];
  // Created on first use and then shared by every render of the template
  script?: Script;
  // Source of every included template, to detect when one of them changed
  sources: Map<string, string>;
  // The options the template was compiled with
  fingerprint: string;
}

const fingerprints = new WeakMap<object, string>();

// How deep includes may nest while rendering. Only templates that include
// themselves get anywhere near it; the limit turns a cycle that never ends
// into an error instead of a stack overflow.
export const MAX_INCLUDE_DEPTH = 100;

// The template itself is the key: one string that is hashed once, and two
// different templates can never share an entry
export function templateCacheKey(template: string, stream = false) {
  return stream ? `\0stream:${template}` : template;
}

export function optionsFingerprint(options: Required<CompilerOptions>) {
  let fingerprint = fingerprints.get(options);

  if (fingerprint === undefined) {
    const {
      trimWhitespace,
      stripComments,
      commentOpen,
      commentClose,
      directiveOpen,
      directiveClose,
      outputOpen,
      outputClose,
      preloadIncludes,
    } = options;

    // Limits that change the generated code must bust the compile cache
    const { maxIncludeDepth, maxLoopIterations, maxCallDepth } =
      resolveSecurityLimits((options as RendererOptions).security);

    fingerprint = JSON.stringify([
      trimWhitespace,
      stripComments,
      commentOpen,
      commentClose,
      directiveOpen,
      directiveClose,
      outputOpen,
      outputClose,
      maxIncludeDepth,
      maxLoopIterations ?? null,
      maxCallDepth ?? null,
      preloadIncludes,
    ]);
    fingerprints.set(options, fingerprint);
  }

  return fingerprint;
}
