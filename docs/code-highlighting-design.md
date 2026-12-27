# Code Highlighting Design

This document describes how code highlighting should be designed, configured, and maintained in this package.
The README keeps the quick-start surface small; this document records the deeper policy and trade-offs.

## 1. What This Plugin Owns

`@peaceroad/markdown-it-renderer-fence` is a `markdown-it` fence renderer plugin.
It is an integration layer around Markdown fence tokens, optional syntax highlighters, line features, and optional browser Custom Highlight API payloads.

The plugin owns:

- fence info/attribute normalization
- safe `<pre><code>` / `<pre><samp>` rendering
- integration with `md.options.highlight` in markup mode
- optional API-mode payload generation from supported providers
- line features such as line numbers, emphasized lines, comment marks, and sidecar line notes
- fail-closed behavior when highlighted line counts or sidecar syntax cannot be mapped safely
- optional preset CSS and provider option helpers

The plugin does not own:

- a full syntax parser for every language
- asynchronous highlighter initialization inside `markdown-it` rendering
- automatic CSS or runtime JavaScript injection into the host page
- a huge language keyword database that tries to clone every upstream grammar
- replacing Shiki or highlight.js as the primary syntax highlighter
- importing runtime or theme implementation from `example/`

This boundary is important: the best default is a stable renderer with good integration points, not a second highlighter implementation hidden inside a Markdown plugin.
Examples may import public package entry points for demonstrations and generated comparison pages, but implementation and public integration helpers must remain independent from `example/`.

## 2. Mode Selection

Choose the renderer mode before choosing the theme.

| Use case | Recommended mode | Why |
| --- | --- | --- |
| Static HTML, README-like output, blogs, docs sites | `markup` | Simple, portable HTML. No browser runtime required. |
| Existing highlight.js or Shiki HTML output is enough | `markup` | Let the highlighter own token spans and CSS classes. |
| You need `CSS.highlights` ranges and external runtime control | `api` | Produces escaped text plus payload ranges for browser-side application. |
| You need cleaner copy behavior with line notes outside code text | `api` or markup with structural line features | API mode avoids highlighter spans in text; sidecar notes stay outside `<code>` / `<samp>`. |
| You need theme-faithful Shiki colors | `api` + Shiki `color` or `semantic`, or markup Shiki | Keep Shiki as the color authority. |
| You need CSS-managed light/dark buckets | `api` + Shiki `role` | Stable role buckets controlled by package/user CSS. |
| You use normal highlight.js class CSS | `markup` | The highlight.js provider bridge is useful, but markup mode is usually simpler. |

Defaulting to `markup` is intentional. API mode is advanced because it has a browser runtime contract.

### Resolving a fence tag before rendering

Since 0.12.0, both renderer entries and the dispatcher expose [`resolveTag(token)`](../README.md#checking-the-fence-tag-before-rendering) on the installed fence rule. A caption plugin can select its label and numbering sequence without importing renderer-fence or copying its language settings. For example, `bash {samp}` resolves to `'samp'` and `shell {code}` to `'code'`. With `sampLang: 'shell,console,bash'`, plain `bash` also resolves to `'samp'`.

In a core rule, look up the active renderer after `curly_attributes` (if installed) and any other edits to the fence. Pass the original token from `state.tokens`. Its identity preserves the [boundary of a consumed attribute group](#attribute-groups-and-filters), even when filtering rejected every attribute.

```js
const tag = state.md.renderer.rules.fence?.resolveTag?.(token)
```

The optional call returns `undefined` for a non-fence token or when an older or replaced renderer lacks the helper. In that case, the caption plugin can use its own fallback.

Each call reads the current info and attributes, including any language inferred with `langPrefix`. It leaves the token intact and runs no attrs filters, highlighters, providers or decision hooks.

The result describes the fence before highlighting. In markup mode and API fallback to markup, `useHighlightPre: true` lets a highlighter keep its own `<pre><code>` even for a terminal. The renderer still merges attributes on parsed wrappers. It passes through an unparsed `<pre>` unchanged. A highlighter that returns only the inner HTML leaves the tag choice to renderer-fence.

## 3. Markup Mode

Markup mode is the default and should remain the recommended path for most users.

In markup mode:

1. the plugin normalizes fence attrs and language classes
2. the plugin calls `md.options.highlight(content, lang, langAttrs)`, matching markdown-it's fence callback shape
3. the highlighter may return escaped/tokenized code contents or a highlighter-owned `<pre><code>...</code>` wrapper
4. the plugin merges safe wrapper attrs when possible
5. line features are applied only when the output can be line-split safely

Design rules:

- For a named language, pass the remaining fence info to `md.options.highlight` as the third argument. Preserve internal whitespace and decode escapes and entities with the active markdown-it instance. Attributes consumed by either attrs package are available on the token.
- Use a nonempty synchronous HTML string. Escape the source for an empty or non-string result. Propagate synchronous exceptions. `setHighlight: false` skips this callback in markup and in API fallback to markup.
- Treat `<samp>` as an output semantics decision, not as a syntax language. Use `sampLang` for site-wide terminal defaults and `{samp}` / `{code}` for per-fence overrides.
- If `useHighlightPre` passes through highlighter-owned `<pre><code>`, structural line features must be skipped.
- Apply line features only if the highlighted output retains the logical line count. A highlighter that reorders text within that count is responsible for the correspondence.
- Attribute parsing should be conservative; unusual highlighter wrapper HTML should fall back safely.

Markup mode is the right choice when the output needs to work in static environments or when the host page already has highlighter CSS.

### Fence attributes

Since 0.11.0, `fenceAttrsOnPre` defaults to `true` on renderer-fence. This setting applies to markup, API mode and both provider fallbacks. See the [migration guide](../README.md#migrating-to-0110) for the previous placement and example selectors.

- General attributes from the fence or `token.attrs` go on `pre`, including the ID, regular classes, title, author style and custom data. With `fenceAttrsOnPre: false` they go on `code` or `samp`. Neither placement moves attributes from `figure`, `figcaption` or the line note wrapper.
- The declared language comes first. For an unlabelled fence or bare `samp`, a class with the configured `langPrefix` can supply a language. Language classes stay on the inner element, together with normalized line settings, note flags and the counter style. Wrapping, indentation, gutter width and API identification belong to `pre`.
- Providers receive the normalized token before placement. A parsed highlighter wrapper contributes its own attributes to the matching element. The fence wins a conflict on an ordinary attribute. Classes combine in order without repeating shared names. A different wrapper style follows the fence style, then the renderer adds wrapping. A repeated ID across the two elements stays on the element selected for fence attributes. Distinct IDs survive. Each element follows `attrsOrder` independently.
- The renderer reserves `data-pre-highlight`, `data-pre-highlight-applied`, `data-pre-line-digits`, `data-pre-line-notes` and `data-pre-line-numbers` for computed state. Neither fence input nor a parsed wrapper can set these flags. When `useHighlightPre` passes through an unparsed `pre`, the highlighter owns the entire HTML string.

#### Attrs and the standard renderer

Both `markdown-it-attrs` 5.0.1 and `@peaceroad/markdown-it-attrs` 5.0.1-p7d.2 default to `fenceAttrsOnPre: true`. They install a wrapper only when they recognize markdown-it's standard fence renderer. With markdown-it 15.2.1, upstream compares the active function with a reference from its own CommonJS import. The ESM build has a different function identity, so upstream can skip the wrapper and leave the ID and ordinary classes on `code`. The fork uses the host's renderer constructor and recognizes the standard renderer in both builds.

When attrs runs first, renderer-fence replaces the fence rule. When renderer-fence runs first, attrs leaves the custom rule in place. Either way, the attrs core rule still parses and filters the final group. [The renderer-fence option](../README.md#using-an-attrs-plugin) controls placement independently.

#### Shiki plugin order

The [Shiki callback](../README.md#shiki-in-markup-mode) passes `codeToHtml()` output directly to renderer-fence. If you use `@shikijs/markdown-it` 4.8.2 instead, register it first and renderer-fence second. In the reverse order, the Shiki plugin reads the fence token and copies its attributes to `code`. The same class, title or custom data can then appear on both `pre` and `code`.

#### Attribute groups and filters

Use one group after the language. For `js {start=7} {#demo}`, only `#demo` supplies attributes. With the default delimiters, either attrs plugin consumes the final group and passes the remaining info to the renderer. The earlier group stays in the highlighter's third argument. An empty attribute list can mean that filtering rejected every attribute.

The core rule `renderer_fence_attr_groups` runs before `inline`. It trims trailing whitespace after a final `}` so attrs sees the delimiter. When a closing brace precedes more info, the rule remembers the original info by token identity. This lets the renderer recognize a remaining prefix without inspecting private rules or calling filters again. Render the tokens returned by `md.parse()` on the same instance to preserve this information.

Without an attrs plugin, the built-in parser reads the last brace group. Repeated classes and CSS modules accumulate. The last value wins for a repeated ID or start number. A companion's filters apply only to syntax it consumes. If the companion uses custom delimiters, a standalone `{…}` group still uses the built-in parser. For consistent filtering, use the default delimiters and double-quoted values. Upstream 5.0.1 can retain the match position of global and sticky regular expressions across renders.

## 4. Custom Highlight API Mode

API mode is opt-in. It renders escaped code text and emits a payload describing highlight ranges.
The browser then applies ranges with `CSS.highlights` through `applyCustomHighlights()` or `observeCustomHighlights()`.

In API mode:

1. provider output is normalized into ranges
2. scope names are sanitized and de-collided
3. payloads are emitted via `env` or inline JSON script transport
4. the runtime applies ranges to `pre > code` and `pre > samp`
5. optional CSS or payload `scopeStyles` controls visual color

API mode is useful when:

- a page wants escaped code without per-token spans
- line notes and other overlays should remain outside copied code text
- a SPA can explicitly re-apply highlights after DOM updates
- light/dark styling should be controlled by CSS variables and runtime variant selection

API mode is not ideal when:

- the host cannot load runtime JavaScript
- the rendered HTML must be fully styled without post-processing
- the highlighter already emits satisfactory HTML and CSS

Runtime responsibilities should remain explicit. The Markdown render step should not automatically emit a general-purpose runtime script because bundlers, CSP policies, and page lifecycle rules differ across hosts.

## 5. Provider Policy

### Shiki Provider

The Shiki provider requires a synchronous highlighter object with `codeToTokens`.
Highlighter creation and language/theme loading are caller responsibilities.

Supported Shiki scope modes:

- `color`: derive scope names from Shiki theme colors; closest to theme-owned visual output
- `semantic`: use more semantic Shiki explanation scopes; useful when users want scope-like names
- `role`: map Shiki scopes and token text to stable rf-color role buckets

`role` mode is a CSS-managed role adapter, not a full replacement for Shiki's token taxonomy.
It should be judged by practical visual role parity, not by one-to-one upstream scope identity.

### highlight.js Provider

At setup the first available function wins in the order `customHighlight.hljsHighlight`, `customHighlight.highlight`, `md.options.highlight`. `setHighlight` has no effect on this choice. The third argument here is the provider context. A separate markup callback receives the remaining fence info as a string. Configure `hljsHighlight` explicitly if the two callbacks need different result types.

The highlight.js provider converts the full result or its HTML into UTF-16 ranges. `src/custom-highlight/hljs.js` reads the emitter when available. If its structure or text is invalid, the adapter discards partial ranges and tries the HTML in `value`. A tree without scopes can also recover highlighting from HTML spans.

The HTML reader handles stock highlight.js spans, nested classes, escaped text, line breaks and optional `<pre><code>` wrappers. It reconstructs standard compound scopes from the ordered underscores in classes such as `hljs-title class_ inherited__`. Custom class prefixes and arbitrary HTML rewrites can lose information.

Both paths check text against the exact display source, including unstyled spans. A missing final newline is safe. Other mismatches use the configured `provider-error` policy. Direct range providers remain responsible for matching their own offsets to the source.

For normal HTML output use markup mode. For browser ranges see [highlight.js styling](custom-highlight-styling-guide.md#8-highlightjs-provider-notes).

### Custom Provider

The custom provider is an escape hatch for precomputed ranges or application-specific highlighters.
With a `scopes` array, each numeric scope must be a valid index into a nonempty scope name. A bad index in either a custom or highlight.js result follows the same `provider-error` policy as an out-of-bounds range. Direct string names are independent of the array.

For Shiki-compatible providers, offsets are source-relative UTF-16 positions. The renderer advances over line endings even when some tokens omit their offsets. Each token must match the display source at its position before whitespace filtering or role classification.

## 6. Role Mode Policy

Shiki `role` mode exists to provide stable CSS buckets such as:

- `keyword`
- `string`
- `number`
- `comment`
- `type`
- `title`
- `variable`
- `literal`
- `tag`
- `attribute`
- `punctuation`
- `text`

The goal is broad visual parity with the package preset theme, not exhaustive grammar cloning.

Rules for maintaining role mode:

- Prefer role buckets over language-specific taxonomy.
- Keep the bucket list small and themeable.
- Use Shiki explanation scopes first, then token text and language-specific rules only when they clarify a role.
- Inside template substitutions, prefer concrete function, parameter and separator scopes over an enclosing string. Retain quoted text inside the expression. Check scope boundaries within a token when Shiki combines text with trailing spaces.
- Preserve word operators as keywords and recognized properties as properties even when the theme leaves them uncolored. The preset groups language-defined symbols such as shell special parameters with literals. Positional parameters keep their variable role.
- Treat ancestor `meta.*` scopes as structural containers even when their names contain words such as `control` or `operator`; a concrete lexical leaf such as `variable.*` or `punctuation.*` should win.
- Do not classify all `keyword.operator` scopes as `punctuation`; only demote safe punctuation-like operators.
- Avoid adding framework, library, or application names as keywords.
- Avoid bulk-importing large upstream keyword lists unless the data has a clear maintenance owner and test value.
- Favor local correction rules for known over-classification patterns, such as JSON property quotes, HTML text, CSS property values, SQL identifiers, or shell punctuation.
- Treat unknown languages safely: fall back to scope heuristics and `text` rather than aggressive coloring.

Role parity should improve through:

1. fixture and holdout samples that represent real documents
2. mismatch reports that identify role-level residuals
3. small rules with clear comments and tests
4. package theme tuning when a mismatch is visual rather than semantic

The provider matrix prioritizes non-whitespace foreground agreement. It reports all characters separately and checks the Shiki API against an additional markup render without whitespace merging. The audit checks this second reference against raw tokens.
For the curated matrix samples, it is reasonable to keep each language around 98% or better non-whitespace parity when the correction is role-level and easy to explain.
The holdout regression gate can stay more conservative than that target: it should catch broad regressions with an average non-whitespace floor plus a minimum-language floor, because some grammars expose coarse or theme-specific scopes.
Forcing 100% everywhere would likely require cloning theme-specific and grammar-specific behavior, which would make the plugin heavier and more brittle.

Markdown lists and markup containers can enclose other languages. A prose leaf such as an inline code span, HTML body text or JSX child remains text even if it contains a number or keyword. An embedded token uses its own grammar. A Markdown fence can identify the inner language through `meta.embedded.block.*` even when it omits a `source.*` scope.

The built-in role classifier reuses a result within a single fence when the trimmed token and every ordered scope candidate match. The cache holds up to 512 distinct token strings and four contexts per string. A custom classifier or language resolver bypasses it. Repeated renders always consult the current highlighter.

## 7. Theme Policy

The package provides three color presets for both renderers and two monochrome presets for Markup. Both monochrome stylesheets share the `rf-monochrome` Shiki theme. Load the stylesheet for the chosen preset explicitly.

### Theme exports

The [theme guide](../theme/README.md) maps the public CSS entries to their source files. The [color](../theme/rf-color/README.md#file-roles) and [monochrome](../theme/rf-monochrome/README.md#file-roles) guides describe the split stylesheets and JavaScript exports. Check [package.json](../package.json) when adding an entry.

The theme should cover the following features.

- fenced code block styling (inline Markdown code remains application-owned)
- line numbers
- emphasized lines
- comment marks
- sidecar line notes
- `<samp>` terminal-like blocks
- Shiki markup `<samp>` surface correction, because Shiki emits inline
  `pre` background/color styles
- Shiki API `::highlight(...)` names
- highlight.js markup/API class names

Design rules:

- CSS must not be auto-loaded by the renderer.
- CSS variables should be stable enough for consumers to override.
- Component theme CSS must not set document-wide `color-scheme`; scope UA color-scheme hints to the code/terminal surfaces that own the palette.
- Light/dark variants should share the same role names.
- `samp` should read as terminal output; using an inverted-looking surface is acceptable when contrast remains strong.
- A one-color print theme should be markup-mode-only when it relies on bold/italic, because Custom Highlight API
  cannot apply `font-weight` or `font-style`.
- In one-color terminal-like `samp` blocks, token-level bold/italic can make command/output boundaries ambiguous. Prefer suppressing token emphasis unless the terminal renderer has structural prompt/input/output markup.
- Provider-specific CSS can be split, but base layout and shared variables should stay central.
- Keep the structural line CSS in the package. Complete presets import it, and examples load the public stylesheets directly.
- An internal shared CSS source under `theme/_shared/` is acceptable when public theme files
  import it and package dry-runs verify it is shipped. Consumers should import public theme
  paths such as `theme/rf-color/base.css`, not private shared files.
- Header comments should identify the package/theme and license briefly; deeper rationale belongs in docs.

The theme JS helper is a render-side helper for provider options and Shiki theme data.
It does not replace the browser runtime apply step for API mode.

## 8. Line Features and Copy Semantics

Line features must preserve safe mapping from source lines to rendered lines.

[Line notes](../README.md#line-notes-preview) are in preview. Their authoring syntax, markup and layout may change. The renderer keeps the following data separate.

- Only a fence named `notes` immediately after a code or terminal fence can supply definitions. Numeric entries address the original lines. Named entries require `lineNoteComments` and are local to that block.
- `comment-notes.js` recognizes `[note]`, `[note:name]`, `[note-start]`, `[note-start:name]` and `[note-end]` at the end of a real comment. A named marker resolves one local `name:` definition. Text before the marker is an explicit summary. A bare reference uses the definition itself. Successful extraction removes standalone instructions including their line break. It preserves explicit blank lines and ordinary comments. A blank before the target makes the instruction ambiguous.
- Discovery requires a possible comment delimiter on the same line as a trailing marker for known languages. Expressions such as `items[note]` and `items [note]` alone need no grammar lookup. A lookalike such as `[note-other]` does not extend the scan.
- `comment-syntax.js` checks comment boundaries and carries lexical state through the last possible marker and its standalone target. It uses `comment-scanner.js` for plain code, highlight.js and terminal transcripts. A supplied Shiki grammar takes precedence for code. If the scanned prefix contains ambiguous syntax such as a JavaScript Unicode line separator or a switch from PHP into HTML, the source stays intact. The built-in shell scanner also stops at a command substitution inside double quotes. Ordinary shell single quotes keep backslashes literal. In `$'…'` an escaped quote keeps the string open, so a following `#` can still be data. Numeric definitions bypass detection.
- Use numeric definitions for mixed-language code. Explicit `jsx` and `tsx` fences skip comment extraction before resolving any grammar alias. In `js` and `ts`, a possible JSX tag in the scanned code can cancel extraction for the whole fence. A TypeScript grammar can interpret a tag as a type assertion and give its visible text a comment scope. Both scanner and grammar paths recognize attached TypeScript type arguments and generic arrows, including a function constraint such as `<T extends (x: number) => number>(fn: T) => fn`. The check is conservative around ambiguous casts. Strings, template text and real comments can contain literal angle brackets.
- In HTML and XML the built-in scanner tracks attribute quotes across lines. A backslash before a closing quote is literal. Both HTML paths protect the contents of text elements such as `title`, `textarea`, `script` and `style`. A matching end tag allows a later outer HTML comment to supply a note. For ambiguous script escapes the renderer keeps the source.
- The core rule keeps the original `token.content` and stores the display source in token metadata. The map extends through a folded definition fence. The renderer passes a separate token with the cleaned code to the provider and line features. If a later rule changes the source, language, terminal mode or effective comment prefix, the renderer checks extraction again. A failed match leaves the edited code and any folded definitions visible.
- [Captioned listings](../README.md#code-and-terminal-captions) use the same fence output as standalone listings. The caption plugin owns `figure` and `figcaption`. The fence renderer emits `div.pre-wrapper-line-notes` only for a resolved note plan, including `{notes=below}`. Its direct children are `pre` and `ol`. This keeps the caption outside the line grid and lets the optional observer measure only code and notes. An inline API script follows the complete fence output.
- A single `ol.pre-line-note-layer` follows `pre`. Each `li` contains the escaped text in a target with `role="note"` and a link back to the source. The `.pre-line-content` span points to that target through `aria-describedby`. It encloses the entire annotated range when the ranges are disjoint. The adjacent `.pre-line-note-ref` is a link with no text nodes. CSS draws the leader or the circled index from `data-pre-note-index`. The link's accessible name describes the destination. `lineNoteLabel` overrides the defaults chosen by `env.locale`.
- Use `code.textContent` or `samp.textContent` for a copy button. This preserves the UTF-16 offsets and blank lines of the displayed code. Selection and `innerText` depend on how the browser lays out block rows. Each block with numbered or annotated rows keeps the original newline inside its `.pre-line` span, after the empty reference if present. This preserves blank rows and avoids collapse to spaces during native selection.
- The note index follows source order within each fence. Source coordinates in `data-pre-line-note-from` and `data-pre-line-note-to` stay independent of visible counters. IDs use the source map and token position within a document. For independent renders set `env.rendererFenceIdPrefix` to a distinct value per fragment. This namespaces link targets, descriptions and API payload IDs together. A range uses the visible numbers if it fits in one consecutive run. Otherwise the list shows its line count.
- With the supplied CSS, the default is a list below the block. With container queries, subgrid and typed `attr()` support, blocks at least `42.5em` wide share row heights between wrapped code and notes. The [local scale and line height](../README.md#layout) keep one-line annotations aligned when code and note font sizes differ. With a 16px local base that leaves 456px for the code track and 224px for notes at the 680px threshold, before padding and line numbers. The same container query controls the color scheme of the return link. End alignment lets a multiline note use the height of the wrapped code. A rule at the column edge turns up toward the first line of the note. A `.pre-line-range` and its note share one grid row. Inside each range, a local grid fits the code and reserves space for a bracket and its leader. CSS draws both on the empty reference link. Overlapping numeric ranges keep the list layout with links on their starting lines.
- A summary and its detail share one list item. In wide layouts, `data-pre-detail-count` extends the list grid below the code. Each `data-pre-detail` selects the full-width row for one explanation. Its link returns to the summary, whose backlink returns to the code. Narrow layouts show the same nodes in order with one return link. The detail index determines placement, while the link shows the original note number.
- `{notes=below}` requests the list even on a wide page. The renderer omits grid row and detail positions for that list. With the optional `observeLineNotes` helper, a tall note or summary can move all notes below the code. Measure the visible annotation beside its own code line or range, excluding any detail. Re-evaluate after fonts load or the container width changes. Ignore height-only notifications. The returned cleanup function has a `refresh()` method for explicit remeasurement after typography or text changes. The helper changes only the layout attribute, keeping the DOM and API ranges intact.
- `data-pre-row-count` on the wrapper counts code layout rows. In a wide grid two extra tracks absorb the actual top and bottom padding and borders of `pre`. The code and the ordered list both start on the second track. Their row numbers stay local to the shared code area. Each `li` uses `data-pre-row`, and multi-row emphasis uses `data-pre-row-span`. All three use `attr(... type(<integer>))`. An explicit `width` sets `data-pre-note-width` on the note body, read as `<length-percentage>`. `--line-note-width` remains the CSS default. The renderer emits no layout styles, horizontal coordinates or leader lengths.
- Keep the ordered list exposed to accessibility tools with `role="list"` when markers are hidden. Following a wide leader reveals the note’s return link. Both directions work without scripting.
- A soft wrap adds no indentation by default. `wrap-indent` overrides `wrapIndent` for a single fence. With explicit wrapping or an active note layout, a valid value adds `data-pre-wrap-indent` on `pre`. The preset uses `attr(data-pre-wrap-indent ch)` for the continuation indent. `setPreWrapStyle: false` suppresses only wrapping and indentation styles. `omitInlineStyles: true` also suppresses counter styles. Non-default starts or resets then use explicit `data-pre-line-label` values. The renderer preserves author and highlighter styles.
- See [why line notes use CSS Grid](line-note-layout.md) for the move from `position-anchor` and the trade-off between avoiding collisions and preserving code spacing. Update custom selectors targeting the old `div` note items. Regenerate the HTML together with the CSS.
- Markup and hybrid API output use one `.pre-lines-emphasis` wrapper per merged run unless a boundary cuts through a group of lines. Split the wrapper at that boundary and count whole groups as one grid row. API payloads retain the corresponding non-empty UTF-16 ranges for custom styles. A single blank line can have a visible background even though it has no text to register.
- `em-lines` selects the source lines. `em-style` overrides `emphasisStyle` for their presentation. The presets shade the code from the divider to the end of the leader, leaving the number column, note markers and note text clear. On a dark code or terminal surface, the shaded runs alone use the [foreground adjustment](../theme/rf-color/README.md#color-design). A partial run inside a range uses that range's full width so the right edge stays aligned. The bracket paints above the fill. With `numbers` the counter carries the background and bold weight. If counters are unavailable the code keeps the fill. With `rule`, in print or in forced colors the wrapper draws a line at the divider or in the leading margin.
- Malformed sidecars stay as separate fence tokens. A folded numeric sidecar retains its raw definitions for recovery. With `lineFeatureStrategy: 'disable'`, the same recovery applies on API success and both provider fallbacks. If any start is out of bounds or no layout is possible, render the whole sidecar once as escaped text after the block and omit the layout attributes. When the start is valid, clip the end to the final line.
- With only emphasis on escaped code, `render-lines.js` inserts wrappers at the merged boundaries. API offsets can be reused when the escaped text equals the source. If escaping moved a boundary, resolve the same logical lines in the escaped string. Numbered rows, notes, spacers, comment wrappers and highlighted HTML still use the row renderer.
- `render-lines.js` checks the source count before numbering, emphasis, comment marks, spacers or notes. It accepts an omitted final newline and recognizes Shiki's empty line span or trailing highlight.js closing spans after a final newline. A trailing empty fragment can represent a genuine blank line when the highlighter drops the final newline. It cannot replace a missing nonempty row. On mismatch keep forwarded attributes, explicit wrapping and author and highlighter styles. Suppress generated counters. With extracted comments, retry on the original escaped source and restore any folded definitions.
- A highlighter may return LF, CRLF or CR, including mixed line endings. Preserve these separators when adding line wrappers.
- `useHighlightPre` passthrough disables structural line splitting by design. A forwarded `data-pre-start` alone does not imply that line wrappers exist. Keep preformatted whitespace and inline emphasis until the code or sample contains actual rows.
- In hybrid mode a successful provider emits `comment-mark` ranges. The `plain` fallback uses `.pre-line-comment` on escaped text. The `markup` fallback validates its own line mapping before decoration.

With `lineFeatureStrategy: 'disable'`, the provider still receives the original code and normalized attributes such as `data-pre-start`. The renderer omits its counter style and note layout flags from both the callback token and the HTML. Author styles and explicit wrapping remain available. If a numeric sidecar was folded, the decision reports `line-features-disabled` even when markup fallback returns its own wrapper.

### Line note diagnostics

`onFenceDecision` reports a truthy non-string markup result as `markupIssue: 'invalid-highlight-result'`. When a changed line count disables all line features on the returned HTML, the event includes `markupIssue: 'line-count-mismatch'` and lists the disabled features. During API fallback the same event carries `reason: 'provider-error'`. With `useHighlightPre`, `disabledFeatures` includes line features and `samp` for a parsed wrapper. Unparsed `<pre>` passthrough also disables wrapping and indentation.

The existing `onFenceDecision` callback can include `lineNotes` when a candidate was skipped. Its `status` is `skipped`. The optional `line` counts original lines in the code fence from one. A block-level failure has no line. A provider fallback and a skipped note can both appear in one decision. Diagnostics do not change the HTML or invoke another highlighter.

- `ambiguous-syntax`, `unsupported-syntax` and `grammar-error` indicate an uncertain lexical context, unsupported syntax or a grammar failure.
- `invalid-marker`, `invalid-target`, `invalid-range` and `invalid-definitions` indicate malformed or conflicting annotations, unavailable lines or unmatched definitions.
- `highlighter-owned`, `line-features-disabled` and `line-count-mismatch` indicate that the rendering path cannot place the notes.

Unmarked code and successful notes have no `lineNotes` field. Literal text can resemble a marker without being a comment. The hook does not warn on every occurrence of `[note]`.

## 9. Performance Policy

Performance work should keep the default path lean.

Current principles:

- Normalize options at plugin setup where possible.
- Keep per-render state in `env` or render-local objects, not global mutable state.
- Reset API payload maps at render start when reusing `env`.
- Use cheap source sentinels before scanning tokens for sidecar fences.
- Run line splitting only when a line feature needs it.
- Parse advanced line-number ranges lazily.
- Keep role-mode caches bounded and cache every resolved base-scope bucket, not only fallback buckets.
- Avoid payload digests, DOM text snapshots, and boundary-reference work unless incremental runtime apply is requested.
- Reuse sanitized runtime scope names within one apply pass.
- Keep markup-only and custom-highlight entries available for load isolation.

Benchmark changes with:

```bash
npm run test:performance
npm run test:performance:provider-modes
npm run test:performance:runtime
```

Compare before/after runs in both orders when judging micro-optimizations.
Shiki is normally much heavier than highlight.js in this repository's benchmark corpus, so avoid turning Shiki-specific work into the default markup hot path.

## 10. Configuration Recipes

This document intentionally does not duplicate full setup recipes. Keep runnable examples in the README and API-specific operational guidance in the styling guide.

Use these entry points:

- markup with highlight.js: README quick start
- markup with Shiki HTML: README Shiki example
- API mode profiles and runtime behavior: [Custom Highlight Styling Guide](custom-highlight-styling-guide.md)
- [Theme selection and imports](../theme/README.md)

When adding a new recipe, place it where the reader expects to copy it:

- short first-use snippets: README
- API runtime/color/payload choices: styling guide
- long-term policy and trade-offs: this design document
- palette and file-role details: theme README

## 11. Testing and Regression Checklist

For code highlighting changes, prefer this order:

```bash
npm run test:theme:contrast
npm run test:provider:role
npm run test:provider:role:holdout
npm run build:example:custom-highlight
npm run test:provider:matrix
npm test
```

### Local Shiki comparison

Run `npm run check:shiki` after updating Shiki. It renders the matrix samples and the independent holdouts with the installed highlighter. It reads `test/custom-highlight/shiki-role-baseline.json` and reports the Shiki versions, changes in non-whitespace color agreement, and changes in assigned roles even when their colors match. It lists changed source samples separately so editing a fixture does not look like a grammar regression.

The comparison is local and read-only. A decrease in agreement for unchanged input returns a nonzero status for review. Inspect the roles before deciding whether the difference is desirable. To accept a reviewed result, run `npm run check:shiki -- --update` and inspect the JSON diff. The standard test command keeps its own checks and never updates the baseline.

For larger inputs, `npm run test:performance:provider-modes -- --large --iterations 1` measures normal and whitespace-skipping role rendering. It reports raw and gzip payload sizes and verifies the HTML and retained scopes before timing.

Use the mismatch report when improving role mode:

```bash
node test/custom-highlight/provider-role-mismatch-report.js
node test/custom-highlight/provider-role-mismatch-report.js example/custom-highlight-provider-matrix.html javascript --detail
```

Before accepting a new rule, check:

- Does it improve multiple realistic samples, or only one overfit case?
- Does it keep unknown languages safe?
- Does it increase the hot path for all modes or only for role mode?
- Does it preserve payload invariants?
- Does it keep the public bucket list stable?
- Does it require new CSS variables, and are light/dark contrast checks updated?

For live DOM range tests, serve the repository over HTTP and open [the browser regression test](../test/custom-highlight/runtime-browser.test.html) in a browser with the Custom Highlight API. It checks that highlights follow replaced text nodes and are released when the last block disappears.

## 12. Future Direction

The best long-term direction is:

1. keep markup mode simple and stable
2. keep API mode explicit about runtime responsibilities
3. make the optional theme good enough to stand beside common Shiki/highlight.js themes for typical publishing workflows
4. improve Shiki role parity through measured, role-level rules rather than unbounded keyword growth
5. maintain provider contract tests and holdout fixtures as the source of truth for practical compatibility

Large algorithm rewrites are justified only when they simplify these responsibilities or clearly improve correctness/performance across realistic documents.
If a change mostly chases a matrix percentage by adding brittle language-specific exceptions, it should stay out of the default implementation.
