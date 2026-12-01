import type {
  BaseOptions,
  CompilerOptions,
  ParserOptions,
  Plugin,
  RendererOptions,
} from './types';

export const baseOptions: Required<BaseOptions> = {
  filters: {},
  parsers: {},
  compilers: {},
  plugins: [],
  debug: (error) => {
    throw error;
  },
};

export const parserOptions: Required<ParserOptions> = {
  ...baseOptions,
  commentOpen: '{{#',
  commentClose: '#}}',
  directiveOpen: '{{',
  directiveClose: '}}',
  outputOpen: '{{=',
  outputClose: '}}',
};

export const compilerOptions: Required<CompilerOptions> = {
  ...parserOptions,
  trimWhitespace: false,
  stripComments: false,
  loader: async () => '',
  preloadIncludes: [],
};

export const renderOptions: Required<RendererOptions> = {
  ...compilerOptions,
  globals: {},
  autoEscape: true,
  cache: {
    enabled: true,
    maxSize: 1000,
    ttl: 3600000,
    revalidate: true,
  },
  security: {},
};

export const mergeOptions = <
  T extends Required<BaseOptions>,
  U extends RendererOptions,
>(
  defaultOptions: T,
  ...optionsArray: U[]
): Required<U> => {
  const mergedOptions = {
    ...defaultOptions,
  } as Required<T & U>;

  const mergePlugins = (plugin: Plugin) => {
    mergedOptions.filters = {
      ...mergedOptions.filters,
      ...plugin.filters,
    };
    mergedOptions.parsers = {
      ...mergedOptions.parsers,
      ...plugin.parsers,
    };
    mergedOptions.compilers = {
      ...mergedOptions.compilers,
      ...plugin.compilers,
    };
  };

  defaultOptions.plugins?.forEach(mergePlugins);

  optionsArray.forEach(
    ({ plugins, filters, parsers, compilers, ...options }) => {
      for (const [key, value] of Object.entries(options)) {
        // An option explicitly set to undefined keeps its default
        if (value !== undefined) {
          (mergedOptions as Record<string, unknown>)[key] = value;
        }
      }

      // Filters, parsers and compilers add to the built-in ones rather than
      // replace them
      mergePlugins({ filters, parsers, compilers });
      plugins?.forEach(mergePlugins);
    },
  );

  return mergedOptions;
};
