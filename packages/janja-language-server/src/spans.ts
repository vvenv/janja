import type { TemplateLocation } from './template-service-types.js';
import type { Mapping, StringSpan } from './virtual-code-types.js';

export function location(
  file: string,
  text: string,
  start: number,
  end: number,
): TemplateLocation {
  const position = (offset: number) => {
    const before = text.slice(0, offset);
    const line = before.split('\n').length - 1;

    return { line, character: offset - (before.lastIndexOf('\n') + 1) };
  };

  return { file, start: position(start), end: position(end) };
}

export function spanAt(
  spans: StringSpan[],
  offset: number,
): StringSpan | undefined {
  return spans.find(({ start, end }) => start <= offset && offset <= end);
}

export function nameAt(
  mappings: Mapping[],
  offset: number,
): Mapping | undefined {
  return mappings.find(
    ({ kind, start, end }) =>
      kind === 'name' && start <= offset && offset <= end,
  );
}

/** Where in the template an error about a range of the code belongs. */
export function locate(
  mappings: Mapping[],
  genStart: number,
  genEnd: number,
): Mapping | null {
  const size = ({ genStart: from, genEnd: to }: Mapping) => to - from;
  const [around = null] = mappings
    .filter(
      (mapping) =>
        mapping.kind !== 'declaration' &&
        mapping.genStart <= genStart &&
        mapping.genEnd >= genEnd,
    )
    .sort((a, b) => size(a) - size(b));

  if (around?.kind !== 'span') {
    return around;
  }

  const inside = mappings.filter(
    (mapping) =>
      mapping.kind === 'name' &&
      mapping.genStart >= genStart &&
      mapping.genEnd <= genEnd,
  );

  return inside.length
    ? {
        ...around,
        start: Math.min(...inside.map(({ start }) => start)),
        end: Math.max(...inside.map(({ end }) => end)),
      }
    : around;
}
