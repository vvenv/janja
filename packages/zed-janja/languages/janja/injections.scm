; Janja injection queries for Zed.
;
; The grammar recognises `<style>`/`<script>` as native raw-text elements and
; splits their contents into `raw_text` fragments around Janja tags. These
; fragments are generally NOT valid on their own (an interpolation can sit in
; the middle of a CSS declaration), so CSS/JS must be injected with
; `injection.combined`: Zed concatenates the captured fragments (omitting the
; Janja tags) into one complete document, where e.g.
;   `--color-background: ` + `;`  =>  `--color-background: ;`
; parses cleanly. This avoids both the fragile Janja -> combined-HTML -> CSS
; second injection hop (Zed issue #57341) and per-fragment parse errors.

; <style>...</style>
(style_element
  (style_text
    (raw_text) @injection.content)
  (#set! injection.language "css")
  (#set! injection.combined))

; <script>...</script>
(script_element
  (script_text
    (raw_text) @injection.content)
  (#set! injection.language "javascript")
  (#set! injection.combined))

; Ordinary template text (including HTML markup outside raw-text elements) is
; parsed as one combined HTML document. Janja tags split the HTML into several
; `text` nodes; combined mode feeds them to a single HTML parser so markup
; spanning tags still resolves.
((text) @injection.content
 (#set! injection.language "html")
 (#set! injection.combined))
