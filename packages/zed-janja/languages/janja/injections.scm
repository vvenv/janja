; All ordinary template text (including HTML markup) is parsed as one
; combined HTML document. Janja tags split the HTML into several `text`
; nodes; `injection.combined` feeds them to a single HTML parser so markup
; spanning tags (e.g. `<p>{{ ... }}</p>`) still resolves correctly.

((text) @injection.content
 (#set! injection.language "html")
 (#set! injection.combined))
