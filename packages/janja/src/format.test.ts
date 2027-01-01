import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatTemplate } from './format';
import { Renderer } from './renderer';

const tagsOnly = { html: false as const };

it('normalises spacing inside tags', () => {
  expect(formatTemplate('{{=name|upper}}', tagsOnly)).toBe(
    '{{= name | upper }}',
  );
  expect(formatTemplate('{{=   a+b*2   }}', tagsOnly)).toBe('{{= a + b * 2 }}');
  expect(formatTemplate('{{if a  eq 1 and not(b)}}x{{endif}}', tagsOnly)).toBe(
    '{{ if a eq 1 and not (b) }}x{{ endif }}',
  );
  expect(
    formatTemplate('{{for (k,v="d")  of items|sort}}{{endfor}}', tagsOnly),
  ).toBe('{{ for (k, v = "d") of items | sort }}{{ endfor }}');
  expect(
    formatTemplate("{{ include   'part' }}{{set x=fn(1,'a')}}", tagsOnly),
  ).toBe('{{ include "part" }}{{ set x = fn(1, "a") }}');
  expect(
    formatTemplate('{{ include  "part"  with  section.settings }}', tagsOnly),
  ).toBe('{{ include "part" with section.settings }}');
  expect(
    formatTemplate('{{macro m(a,b=1)}}{{caller}}{{endmacro}}', tagsOnly),
  ).toBe('{{ macro m(a, b = 1) }}{{ caller }}{{ endmacro }}');
  expect(formatTemplate('{{= "y"   if t   else "n"}}', tagsOnly)).toBe(
    '{{= "y" if t else "n" }}',
  );
  expect(formatTemplate('{{#note#}}{{#   spaced   #}}', tagsOnly)).toBe(
    '{{# note #}}{{# spaced #}}',
  );
});

it('keeps text, whitespace control and grouping', () => {
  expect(formatTemplate('a \n\t {{=-x-}} \r\n b', tagsOnly)).toBe(
    'a \n\t {{=- x -}} \r\n b',
  );
  expect(formatTemplate('{{-if x-}}y{{-  endif  -}}', tagsOnly)).toBe(
    '{{- if x -}}y{{- endif -}}',
  );
  expect(formatTemplate('{{=(a+b)*2}}{{= a - -1 }}', tagsOnly)).toBe(
    '{{= (a + b) * 2 }}{{= a - -1 }}',
  );
  expect(formatTemplate('{{#\n  several\n  lines\n#}}', tagsOnly)).toBe(
    '{{#\n  several\n  lines\n#}}',
  );
});

it('keeps string contents, escaping what must stay escaped', () => {
  expect(formatTemplate(String.raw`{{= 'it\'s "x"' }}`, tagsOnly)).toBe(
    String.raw`{{= "it's \"x\"" }}`,
  );
  expect(
    formatTemplate(String.raw`{{= "a\nb" | replace("\d+", "") }}`, tagsOnly),
  ).toBe(String.raw`{{= "a\nb" | replace("\\d+", "") }}`);
  expect(formatTemplate(String.raw`{{= "\{\{ x \}\}" }}`, tagsOnly)).toBe(
    String.raw`{{= "\{\{ x \}\}" }}`,
  );
  expect(formatTemplate(String.raw`\{\{= a \}\} {{=a}}`, tagsOnly)).toBe(
    String.raw`\{\{= a \}\} {{= a }}`,
  );
});

it('keeps a backslash in front of a brace inside a string', async () => {
  // The string value is the two characters `\\{`
  const template = String.raw`{{= "\\\{" | safe }}`;
  const formatted = formatTemplate(template, tagsOnly);

  expect(formatTemplate(formatted, tagsOnly)).toBe(formatted);
  expect(await new Renderer().render(template, {})).toBe('\\{');
  expect(await new Renderer().render(formatted, {})).toBe('\\{');
});

it('leaves tags it cannot parse exactly as written', () => {
  expect(formatTemplate('{{=  (a }}{{=b}}{{ if | }}{{  }}', tagsOnly)).toBe(
    '{{=  (a }}{{= b }}{{ if | }}{{  }}',
  );
  expect(() => formatTemplate('{{= a', tagsOnly)).toThrow('Unclosed');
});

it('supports custom delimiters', () => {
  expect(
    formatTemplate('<%=a|upper%><%if a%>{{=b}}<%endif%>', {
      ...tagsOnly,
      outputOpen: '<%=',
      outputClose: '%>',
      directiveOpen: '<%',
      directiveClose: '%>',
    }),
  ).toBe('<%= a | upper %><% if a %>{{=b}}<% endif %>');
});

it('reindents HTML and block directives', () => {
  const messy = `<section class="hero hero--{{=settings.h|fallback("m")}}">
  {{ if settings.image_url }}
  <div class="hero__media">
    <img src="{{= settings.image_url }}" alt="" />
  </div>
  {{ endif }}
  <div class="page-width">
      <div class="hero__content">
      <h1>
        {{ if settings.title }}{{= settings.title }}{{ else }}{{= brand }}{{ endif }}
      </h1>
      {{ if settings.body }}
      <p>{{=settings.body}}</p>
      {{ endif }}
    </div>
  </div>
</section>`;

  const formatted = formatTemplate(messy);

  expect(formatted)
    .toBe(`<section class="hero hero--{{= settings.h | fallback("m") }}">
  {{ if settings.image_url }}
    <div class="hero__media">
      <img src="{{= settings.image_url }}" alt="" />
    </div>
  {{ endif }}
  <div class="page-width">
    <div class="hero__content">
      <h1>
        {{ if settings.title }}{{= settings.title }}{{ else }}{{= brand }}{{ endif }}
      </h1>
      {{ if settings.body }}
        <p>{{= settings.body }}</p>
      {{ endif }}
    </div>
  </div>
</section>`);
  expect(formatTemplate(formatted)).toBe(formatted);
});

it('indents multiline attributes and aligns the closing delimiter with the tag', () => {
  const template = `<svg class="icon" viewBox="0 0 14 10">
  <path
    fill-rule="evenodd"
    d="M13.308.308a.5.5 0 0 1 0 .708L5.854 8.47a.5.5 0 0 1-.708 0L.692 4.015a.5.5 0 1 1 .708-.708L5.5 7.408 12.6.308a.5.5 0 0 1 .708 0Z"
    fill="currentColor"
    />
  </svg>`;
  const expected = `<svg class="icon" viewBox="0 0 14 10">
  <path
    fill-rule="evenodd"
    d="M13.308.308a.5.5 0 0 1 0 .708L5.854 8.47a.5.5 0 0 1-.708 0L.692 4.015a.5.5 0 1 1 .708-.708L5.5 7.408 12.6.308a.5.5 0 0 1 .708 0Z"
    fill="currentColor"
  />
</svg>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('indents multiline Janja HTML attributes without changing directive nesting', () => {
  const template = `<div>
{{ if customer.avatar_url }}
<img
class="account-profile__avatar"
src="{{= customer.avatar_url }}"
alt=""
width="64"
height="64"
/>
{{ endif }}
</div>`;

  const expected = `<div>
  {{ if customer.avatar_url }}
    <img
      class="account-profile__avatar"
      src="{{= customer.avatar_url }}"
      alt=""
      width="64"
      height="64"
    />
  {{ endif }}
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('wraps a long opening tag with one attribute per line', () => {
  const template = `<div>
{{ for section of sections }}
<div class="shop-section" data-section-id="{{= section.id }}" data-section-type="{{= section.type }}" data-section-group="template">
{{ include "sections/" + section.type with section }}
</div>
{{ endfor }}
</div>`;

  const expected = `<div>
  {{ for section of sections }}
    <div class="shop-section"
      data-section-id="{{= section.id }}"
      data-section-type="{{= section.type }}"
      data-section-group="template"
    >
      {{ include "sections/" + section.type with section }}
    </div>
  {{ endfor }}
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('wraps a long self-closing tag with its delimiter aligned to the opener', () => {
  const template = `<div>
  <img class="account-profile__avatar" src="{{= customer.avatar_url }}" alt="" width="64" height="64" />
</div>`;

  const expected = `<div>
  <img class="account-profile__avatar"
    src="{{= customer.avatar_url }}"
    alt=""
    width="64"
    height="64"
  />
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('keeps content after a wrapped tag on its delimiter line', () => {
  const template = `<div>
  <p class="cart-item__price cart-item__price--sale" data-item-id="{{= item.id }}">{{= item.price }}</p>
  <p>after</p>
</div>`;

  const expected = `<div>
  <p class="cart-item__price cart-item__price--sale"
    data-item-id="{{= item.id }}"
    >{{= item.price }}</p>
  <p>after</p>
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('respects printWidth and lets 0 disable wrapping', () => {
  const template = '<div class="a" data-x="1">x</div>';

  expect(formatTemplate(template, { printWidth: 40 })).toBe(template);
  expect(formatTemplate(template, { printWidth: 20 })).toBe(
    '<div class="a"\n  data-x="1"\n  >x</div>',
  );
  expect(formatTemplate(template, { printWidth: 0 })).toBe(template);
});

it('puts the first attribute on its own line when it does not fit beside the tag', () => {
  const template =
    '<div data-long-attribute="1234567890" class="a" data-x="1">x</div>';

  expect(formatTemplate(template, { printWidth: 30 })).toBe(
    '<div\n  data-long-attribute="1234567890"\n  class="a"\n  data-x="1"\n  >x</div>',
  );
});

it('does not wrap a long tag with only one attribute', () => {
  const template =
    '<a href="https://example.com/a/very/long/path/that/exceeds/eighty/characters">x</a>';

  expect(formatTemplate(template)).toBe(template);
});

it('does not split attributes at spaces inside quotes or Janja tags', () => {
  const template =
    '<a class="x" href="{{= url | default("https://example.com") }}" aria-label="{{= "general.preferences" | t }}" data-on="{{ if on }}yes{{ endif }}">link</a>';
  const formatted = formatTemplate(template);

  expect(formatted).toContain(
    'href="{{= url | default("https://example.com") }}"',
  );
  expect(formatted).toContain('aria-label="{{= "general.preferences" | t }}"');
  expect(formatted).toContain('data-on="{{ if on }}yes{{ endif }}"');
  expect(formatTemplate(formatted)).toBe(formatted);
});

it('keeps conditional attribute blocks together when wrapping', () => {
  const template = `<div>
  <link rel="{{= icon.rel }}"{{ if icon.type }} type="{{= icon.type }}"{{ endif }}{{ if icon.sizes }} sizes="{{= icon.sizes }}"{{ endif }} href="{{= icon.href }}" />
  <p class="account-auth__hint" data-auth-code-hint {{ if auth.email_password_enabled }}hidden{{ endif }}>{{= text }}</p>
  <img src="{{= url }}"{{ if loop.first }} fetchpriority="high"{{ else }} loading="lazy"{{ endif }} alt="" loading="lazy" />
</div>`;

  const expected = `<div>
  <link rel="{{= icon.rel }}"
    {{ if icon.type }} type="{{= icon.type }}"{{ endif }}
    {{ if icon.sizes }} sizes="{{= icon.sizes }}"{{ endif }}
    href="{{= icon.href }}"
  />
  <p class="account-auth__hint"
    data-auth-code-hint
    {{ if auth.email_password_enabled }}hidden{{ endif }}
    >{{= text }}</p>
  <img src="{{= url }}"
    {{ if loop.first }} fetchpriority="high"{{ else }} loading="lazy"{{ endif }}
    alt=""
    loading="lazy"
  />
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('breaks a long conditional attribute block by directive nesting', () => {
  const template = `<div>
  <img src="{{= image | image_width(144) }}"{{ if thumbnail_size }} width="{{= thumbnail_size.width }}" height="{{= thumbnail_size.height }}"{{ endif }}{{ if thumbnail_sources }} srcset="{{= thumbnail_sources }}" sizes="64px"{{ endif }} alt="" loading="lazy" />
</div>`;

  const expected = `<div>
  <img src="{{= image | image_width(144) }}"
    {{ if thumbnail_size }}
      width="{{= thumbnail_size.width }}"
      height="{{= thumbnail_size.height }}"
    {{ endif }}
    {{ if thumbnail_sources }}
      srcset="{{= thumbnail_sources }}"
      sizes="64px"
    {{ endif }}
    alt=""
    loading="lazy"
  />
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('breaks long conditional attribute blocks inside an existing multiline tag', () => {
  const template = `<div>
  <img
    class="product__media-image"
    src="{{= image | image_width(720) }}"{{ if slide_size }} width="{{= slide_size.width }}" height="{{= slide_size.height }}"{{ endif }}
    {{ if gallery_sources }}srcset="{{= gallery_sources }}"{{ endif }}
    alt="{{= product.title }}"
    {{ if loop.first }}fetchpriority="high"{{ else }}loading="lazy"{{ endif }}
  />
</div>`;

  const expected = `<div>
  <img
    class="product__media-image"
    src="{{= image | image_width(720) }}"
    {{ if slide_size }}
      width="{{= slide_size.width }}"
      height="{{= slide_size.height }}"
    {{ endif }}
    {{ if gallery_sources }}srcset="{{= gallery_sources }}"{{ endif }}
    alt="{{= product.title }}"
    {{ if loop.first }}fetchpriority="high"{{ else }}loading="lazy"{{ endif }}
  />
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('keeps else branches aligned when breaking a conditional attribute block', () => {
  const template =
    '<div class="a"{{ if thumb }} width="{{= thumb.width }}"{{ else }} height="{{= thumb.height }}"{{ endif }}>';

  const expected = `<div class="a"
  {{ if thumb }}
    width="{{= thumb.width }}"
  {{ else }}
    height="{{= thumb.height }}"
  {{ endif }}
>`;

  expect(formatTemplate(template, { printWidth: 40 })).toBe(expected);
  expect(formatTemplate(expected, { printWidth: 40 })).toBe(expected);
});

it('does not wrap tags inside comments or in the middle of a line', () => {
  const comment = `{{#
<div class="shop-section" data-a="1" data-b="2" data-c="3" data-d="4">
#}}`;

  expect(formatTemplate(comment)).toBe(comment);

  const inline =
    '{{ if on }}<div class="shop-section" data-a="1" data-b="2" data-c="3" data-d="4">{{ endif }}';

  expect(formatTemplate(inline)).toBe(inline);
});

it('keeps depth correct when a multiline opening tag shares a line with its close', () => {
  const template = `<div>
{{ if item.price }}
<p
class="cart-item__price"
>{{= item.price }}</p>
{{ endif }}
</div>`;

  const expected = `<div>
  {{ if item.price }}
    <p
      class="cart-item__price"
      >{{= item.price }}</p>
  {{ endif }}
</div>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('leaves whitespace-sensitive elements alone', () => {
  const template = `<div>
  <pre>
  line one
    line two
  </pre>
</div>`;

  expect(formatTemplate(template)).toBe(`<div>
  <pre>
  line one
    line two
  </pre>
</div>`);
});

it('does not scan tags inside multi-line comments', () => {
  // A `{{ stylesheet }}` mentioned in comment text used to open a
  // sensitive body that was never closed, truncating the whole file
  const src = `<head>
  {{#
    Layers stay in {{ stylesheet }} blocks.
  #}}
  <style>
    a { color: red; }
  </style>
</head>
<body>
  <p>kept</p>
</body>
`;

  expect(formatTemplate(src)).toBe(`<head>
  {{#
  Layers stay in {{ stylesheet }} blocks.
  #}}
  <style>
    a { color: red; }
  </style>
</head>
<body>
  <p>kept</p>
</body>
`);
});

it('multi-line comments do not skew depth', () => {
  const src = `{{#
  {{ if }}
#}}
<div>
  <span>kept</span>
</div>
`;

  expect(formatTemplate(src)).toBe(`{{#
{{ if }}
#}}
<div>
  <span>kept</span>
</div>
`);
});

it('reindents CSS inside stylesheet <style> blocks', () => {
  const mangled = `{{ stylesheet }}
<style>
  .section-header__title {
  font-family: var(--font-heading);
  font-weight: 700;
  }
  @media (min-width: 750px) {
  .product-grid__items--cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
</style>
{{ endstylesheet }}`;

  const expected = `{{ stylesheet }}
<style>
  .section-header__title {
    font-family: var(--font-heading);
    font-weight: 700;
  }
  @media (min-width: 750px) {
    .product-grid__items--cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
</style>
{{ endstylesheet }}`;

  expect(formatTemplate(mangled)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
  expect(formatTemplate(formatTemplate(mangled))).toBe(expected);
});

it('reindents CSS inside style elements', () => {
  const template = `<head>
  <style>
  :root { color: red; }
.foo {
color: blue;
}
</style>
  {{ if id }}
    <script>
    window.x = 1;
  </script>
  {{ endif }}
</head>`;

  expect(formatTemplate(template)).toBe(`<head>
  <style>
    :root { color: red; }
    .foo {
      color: blue;
    }
  </style>
  {{ if id }}
    <script>
      window.x = 1;
    </script>
  {{ endif }}
</head>`);
});

it('reindents JS inside script elements', () => {
  const mangled = `{{ if ga_measurement_id }}
  <script>
  window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', {{= ga_measurement_id | json }});
  </script>
{{ endif }}`;

  const expected = `{{ if ga_measurement_id }}
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', {{= ga_measurement_id | json }});
  </script>
{{ endif }}`;

  expect(formatTemplate(mangled)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('aligns same-line JS branch closers with the matching block', () => {
  const template = `<script>
if (shareButton) {
  if (typeof navigator.share !== "function") {
    shareButton.hidden = true;
    } else {
    shareButton.addEventListener("click", () => {
      void navigator.share({ title: {{= product.title | json }} });
    });
  }
}
</script>`;

  const expected = `<script>
  if (shareButton) {
    if (typeof navigator.share !== "function") {
      shareButton.hidden = true;
    } else {
      shareButton.addEventListener("click", () => {
        void navigator.share({ title: {{= product.title | json }} });
      });
    }
  }
</script>`;

  expect(formatTemplate(template)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('indents multiline JS call arguments and array literals', () => {
  const mangled = `<script>
const overflow = navEntries.slice(visible).some(({ overflow }) =>
overflow.some((node) => node.matches(".is-active")),
);
moreSummary.classList.toggle(
"is-active",
sizes = [
1,
2,
],
);
</script>`;

  const expected = `<script>
  const overflow = navEntries.slice(visible).some(({ overflow }) =>
    overflow.some((node) => node.matches(".is-active")),
  );
  moreSummary.classList.toggle(
    "is-active",
    sizes = [
      1,
      2,
    ],
  );
</script>`;

  expect(formatTemplate(mangled)).toBe(expected);
  expect(formatTemplate(expected)).toBe(expected);
});

it('does not break apart tags inside HTML attributes', () => {
  const template = `<section class="x{{ if on }} is-on{{ endif }}">
  <p>hi</p>
</section>`;

  expect(formatTemplate(template))
    .toBe(`<section class="x{{ if on }} is-on{{ endif }}">
  <p>hi</p>
</section>`);
});

it('does not grow an extra trailing newline on each format', () => {
  const withNewline = '<div>\n  <p>x</p>\n</div>\n';
  const once = formatTemplate(withNewline);
  const twice = formatTemplate(once);

  expect(once).toBe(withNewline);
  expect(twice).toBe(once);
  expect(once.endsWith('\n')).toBe(true);
  expect(once.endsWith('\n\n')).toBe(false);
});

// Every template of the language's conformance suite must mean the same
// after formatting, and formatting must be stable
describe('conformance suite', () => {
  const suite = JSON.parse(
    readFileSync(
      new URL('../../../spec/conformance.json', import.meta.url),
      'utf-8',
    ),
  );

  // eslint-disable-next-line no-new-func
  const evaluate = (source: string) => new Function(`return (${source})`)();
  const evaluateAll = (sources: Record<string, string> = {}) =>
    Object.fromEntries(
      Object.entries(sources).map(([name, source]) => [name, evaluate(source)]),
    );

  for (const { section, cases } of suite.sections) {
    for (const testCase of cases) {
      it(`${section}: ${JSON.stringify(testCase.template)}`, async () => {
        const format = (template: string) => {
          try {
            // Tag-only: HTML reindent can change insignificant template
            // whitespace that the suite compares exactly after render.
            return formatTemplate(template, {
              ...testCase.options,
              html: false,
            });
          } catch {
            return template;
          }
        };

        const formatted = format(testCase.template);

        expect(format(formatted)).toBe(formatted);

        const render = async (template: string) => {
          const renderer = new Renderer({
            ...testCase.options,
            filters: evaluateAll(testCase.filters),
            loader: async (path) => {
              if (!testCase.files || !(path in testCase.files)) {
                throw new Error('not found');
              }

              return testCase.files[path];
            },
          });

          try {
            return await renderer.render(template, {
              ...structuredClone(testCase.data ?? suite.data),
              ...evaluateAll(testCase.functions),
            });
          } catch (error: any) {
            return `ERROR ${error.message}`;
          }
        };

        expect(await render(formatted)).toBe(await render(testCase.template));
      });
    }
  }
});
