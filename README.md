# p7d-markdown-it-renderer-fence

A `markdown-it` fence renderer for safer `<pre><code>` / `<pre><samp>` output, line features, optional syntax highlighting, and advanced Custom Highlight API integration.

Default mode is **markup**. Custom Highlight API mode is available for advanced browser-runtime highlighting.

## Install

```bash
npm i @peaceroad/markdown-it-renderer-fence markdown-it markdown-it-attrs
```

Install a highlighter separately when you need syntax highlighting, for example `highlight.js` or `shiki`.

## Quick Start (Markup Mode)

```js
import MarkdownIt from 'markdown-it'
import markdownItAttrs from 'markdown-it-attrs'
import hljs from 'highlight.js'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'

const md = MarkdownIt({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(code, { language: lang }).value
      } catch (e) {}
    }
    return md.utils.escapeHtml(code)
  },
})
  .use(markdownItAttrs)
  .use(rendererFence)
```

### Shiki in Markup Mode

Preload the languages you render, then return Shiki HTML from `md.options.highlight`.

```js
import MarkdownIt from 'markdown-it'
import markdownItAttrs from 'markdown-it-attrs'
import { createHighlighter } from 'shiki'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'

const highlighter = await createHighlighter({
  themes: ['github-light'],
  langs: ['javascript', 'typescript', 'json', 'text'],
})

const md = MarkdownIt({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    try {
      return highlighter.codeToHtml(code, { lang: lang || 'text', theme: 'github-light' })
    } catch (e) {
      return md.utils.escapeHtml(code)
    }
  },
})
  .use(markdownItAttrs)
  .use(rendererFence)
```

## Entry Points

| Import | Purpose |
| --- | --- |
| `@peaceroad/markdown-it-renderer-fence` | compatibility dispatcher; `highlightRenderer` selects mode |
| `@peaceroad/markdown-it-renderer-fence/markup-highlight` | markup-only renderer path |
| `@peaceroad/markdown-it-renderer-fence/custom-highlight` | Custom Highlight API renderer + payload/runtime helpers |
| `@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime` | browser runtime only (`applyCustomHighlights`, `observeCustomHighlights`, `clearCustomHighlights`) |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-basic` | color preset Shiki theme object and API provider helpers |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css` | complete color preset CSS |
| `@peaceroad/markdown-it-renderer-fence/theme/line-number.css` | theme-neutral line-number layout CSS |
| `@peaceroad/markdown-it-renderer-fence/theme/line-notes.css` | theme-neutral line-notes layout CSS |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome` | one-color Shiki markup theme object |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css` | complete one-color markup preset CSS |

Use `@peaceroad/markdown-it-renderer-fence/theme/rf-basic` for JavaScript helpers. CSS assets are exposed as CSS subpaths.

Split preset CSS is also available:

- `theme/line-number.css`
- `theme/line-notes.css`
- `theme/rf-basic/base.css`
- `theme/rf-basic/api/highlightjs.css`
- `theme/rf-basic/api/shiki.css`
- `theme/rf-basic/markup/shiki.css`
- `theme/rf-basic/markup/highlightjs.css`
- `theme/rf-monochrome.css`
- `theme/rf-monochrome/markup/highlightjs.css`
- `theme/rf-monochrome/markup/shiki.css`

The plugin does not auto-load CSS or browser runtime JavaScript.

## Features

- markup mode with highlighter-owned HTML (`md.options.highlight`)
- `<samp>` rendering for `samp`, `shell`, and `console` fence languages
- per-fence `{samp}` / `{code}` tag overrides
- line numbers via `start` / `line-number-start`
- advanced line-number controls via `line-number-skip` / `line-number-set`
- emphasized lines via `em-lines` / `emphasize-lines`
- optional long-line spacer via `lineEndSpanThreshold`
- optional pre-wrap via `{wrap}` / `{pre-wrap}`
- comment markers via `comment-mark`
- [line notes](#line-notes) in marked comments or an immediate `line-notes` fence (`notes` alias)
- Custom Highlight API mode for browser-applied ranges without per-token spans
- optional first-party theme CSS and Shiki/provider helper exports

## Fence Attribute Examples

~~~md
```js {start="1" em-lines="2"}
const a = 1
console.log(a)
```
~~~

~~~md
```bash {samp comment-mark="#"}
# setup
export NODE_ENV=test
```
~~~

~~~md
```shell {code}
# render as <code> even though shell is normally sampLang
```
~~~

### Wrapped lines

The default adds no indentation to a soft wrap. To indent just the continuation rows of one block, set `wrap-indent` in units of `ch` (the width of a zero in the current font).

~~~md
```ts {wrap wrap-indent=2}
const authors = book.authors.map(author => author.name.trim()).filter(Boolean)
```
~~~

Use `.use(rendererFence, { wrapIndent: 2 })` to set a default. A block can override it, including `{wrap wrap-indent=0}` to turn it off. Use non-negative whole numbers. Invalid values fall back to the default.

Indentation applies when `wrap` is enabled or a line-note layout wraps code automatically. It does not enable wrapping by itself. Browsers with `text-indent: hanging each-line` support keep the original indentation after hard line breaks. The built-in styles cap the added indent at 25% of the available width. The copied code and highlight offsets stay unchanged.

### Line notes

Use `lineNoteComments: true` with plain code, highlight.js or Shiki. The option is off by default. You can render the same notes without installing a highlighter.

```js
import MarkdownIt from 'markdown-it'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'

const md = MarkdownIt().use(rendererFence, { lineNoteComments: true })
```

With [highlight.js](#quick-start-markup-mode), keep your existing `highlight` callback and add the same option to `.use(rendererFence, …)`. The callback receives the code after extraction. For hybrid API output, set `lineNoteComments` at the top level alongside `customHighlight`.

The built-in scanner uses the fence language and checks common string and comment boundaries. It leaves the fence intact when it encounters syntax it cannot safely interpret, such as Python triple quotes or a YAML block scalar. For more complex code, use a numeric sidecar or pass a loaded [Shiki instance](#shiki-in-markup-mode) as `lineNoteComments: { highlighter }`. The Shiki API provider reuses its highlighter automatically when enabled.

Load the preset CSS or `theme/line-notes.css` for the layout. [Compare the three renderers](example/line-notes-sample.html) with the same source.

#### Notes in comments

~~~md
```ts {start=1 wrap}
function titleOf(raw: string) {
  // Keep spaces inside the title. {note}
  const title = raw.trim()
  if (!title) { // Supply a title for a blank field. {note-start}
    return "Untitled"
  } // {note-end}
  return title.normalize("NFC") // [^unicode]
}
```
```line-notes
[^unicode]: Normalize the title before comparing it with other titles.
```
~~~

- End a comment with `{note}` to annotate its own line. A standalone comment annotates the immediately following code line. Consecutive standalone `{note}` comments form one multiline note. Leave a space before and after the comment marker and before the tag.
- Start a range with `{note-start}` on the first line or immediately above it. Put `{note-end}` after code on the last line. Use one non-overlapping range at a time.
- For a longer explanation, write `// [^unicode]` or `// [^unicode] {note-start}`. Define each name once in the adjacent `line-notes` fence and reference it once. Names belong to that code block. The scanner comes from `@peaceroad/markdown-it-footnote-here`. Document footnotes work independently.
- The renderer removes only the marked comments and their separating spaces. Standalone note lines disappear from the displayed code. Apply `em-lines` and numbering controls to the resulting lines. The parsed token retains the original source.
- Missing or duplicate definitions, unmatched range markers and conflicting targets keep the original code. Comment extraction stays off for `samp`, disabled API line features and markup highlighters configured with `useHighlightPre`.

Supported forms include `//` in JavaScript, TypeScript, C, C++, C#, Java, Go, Rust and PHP, `#` in Python, shell scripts, PowerShell, Ruby, YAML, TOML and PHP, and `--` in Lua and SQL. Clojure, MATLAB, Visual Basic and free-form Fortran use `;`, `%`, `'` and `!` respectively. HTML and XML accept `<!-- text {note} -->` and CSS accepts `/* text {note} */` on a single line. Use `{code}` with a language configured as terminal output.

Unknown languages keep their comments. When using a Shiki grammar, preload each language you want to annotate. For an unlabelled fence, opt in with `lineNoteComments: true` and specify `comment-mark`. Only standalone single-line notes are recognized there.

~~~md
``` {comment-mark="#"}
# Default number of results. {note}
limit = 10
```
~~~

#### Notes by line number

Place a `line-notes` fence (alias `notes`) immediately after the code or terminal block.

~~~md
```js {start="5" wrap}
const title = book.title.trim()
if (!title) {
  return "Untitled"
}
return title
```
```line-notes
1: Remove surrounding spaces.
2-4: Use the default title for an empty string.
```
~~~

Count source lines from 1, even with `start`, skipped numbers or resets. A numeric sidecar takes precedence and keeps source comments intact. Use `:` or `：` and indent continuation lines by two spaces or a tab. Both numeric and named definitions support plain text and an optional width such as `{width="12rem"}`.

#### Layout

The preset places notes on the right when the block is at least `46rem` wide and the browser supports container queries, row subgrids and [typed `attr()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/attr). Browsers missing these features keep the numbered list below the block. A leader starts after the last character of a wrapped line. Each range has its own bracket beside the code, including soft wraps. Longer lines in another range leave that bracket in place. The notes share a right column. Single-line notes can use the space up to the note column. Narrow blocks and overlapping numeric ranges show numbered links to notes below the code. Select the matching number to return. Add `wrap` to wrap long lines in narrow blocks too. For a CSS-only [continuation indent](#wrapped-lines) on annotated blocks, set `--line-note-wrap-indent` to a length such as `2ch`.

The note layout uses `data-*` attributes only. Rebuild the HTML and CSS together when upgrading. See the [responsive example](example/line-notes-sample.html).

To keep the renderer from adding `style` attributes for line numbers, wrapping and indentation too, load a preset and use the following options.

```js
const md = MarkdownIt().use(rendererFence, {
  lineNoteComments: true,
  omitInlineStyles: true,
})
```

This works with plain text, highlight.js and the hybrid API renderer. Author styles and highlighter output are preserved, including Shiki markup styles. For Shiki without token styles in the HTML, use the CSS-managed role profile in API mode.

For emitted HTML contracts and visual samples, see the files listed in [Docs and Examples](#docs-and-examples).

## Main Options

### Markup / shared options

| Option | Summary |
| --- | --- |
| `attrsOrder` | output attribute order; supports `data-*` wildcard |
| `setHighlight` | call `md.options.highlight` when available |
| `lineNoteComments` | extract marked comments with `true` or supply `{ highlighter }` to use Shiki grammars. Defaults to `false` |
| `setLineNumber` | enable line wrapping when `start` / `line-number-start` is valid |
| `setEmphasizeLines` | enable `em-lines` / `emphasize-lines` |
| `lineEndSpanThreshold` | append line-end spacer spans for visually long lines |
| `setLineEndSpan` | alias of `lineEndSpanThreshold` |
| `lineEndSpanClass` | CSS class for line-end spacer spans |
| `wrapIndent` | [continuation indent](#wrapped-lines) in `ch`, off by default. A fence can override it with `wrap-indent` |
| `omitInlineStyles` | set to `true` to omit renderer-generated inline styles. Defaults to `false` and takes precedence over `setPreWrapStyle` when enabled |
| `setPreWrapStyle` | emit inline wrapping and indentation styles. `false` keeps the corresponding `data-pre-wrap` and `data-pre-wrap-indent` attributes |
| `sampLang` | comma-separated languages rendered as `<samp>`; default: `shell,console` |
| `{samp}` / `{code}` | per-fence tag override attrs |
| `langPrefix` | language class prefix; defaults to `md.options.langPrefix || 'language-'` |
| `useHighlightPre` | preserve highlighter-owned `<pre><code>` wrappers; disables line-splitting features |
| `onFenceDecision` | debug hook for per-fence branch decisions |
| `onFenceDecisionTiming` | include timing fields in `onFenceDecision` payloads |

Line features fail closed when highlighter output line counts do not match source line counts. In `useHighlightPre` passthrough, line-splitting features and `<samp>` conversion are intentionally skipped. Emphasis ranges are normalized before rendering: reversed ranges are corrected, ranges are sorted, and overlapping or adjacent ranges are coalesced.

### Custom Highlight API options

| Option | Summary |
| --- | --- |
| `highlightRenderer` | dispatcher mode: `markup`, `api`, or `custom-highlight-api` |
| `customHighlight.provider` | `shiki`, `hljs`, or `custom` |
| `customHighlight.highlighter` | Shiki highlighter with synchronous `codeToTokens` |
| `customHighlight.hljsHighlight` | highlight.js-style function for the `hljs` provider |
| `customHighlight.getRanges` | synchronous custom range provider |
| `customHighlight.theme` | Shiki theme name or `{ light, dark, default? }` |
| `customHighlight.shikiScopeMode` | `auto`, `color`, `semantic`, or `role` |
| `customHighlight.shikiRoleSkipWhitespace` | Opt in to omitting space-only and tab-only tokens in CSS-managed Shiki role mode. Defaults to `false`. |
| `customHighlight.includeScopeStyles` | include payload `scopeStyles` when available |
| `customHighlight.transport` | `env` or `inline-script` |
| `customHighlight.fallback` | provider-error fallback: `plain` or `markup` |
| `customHighlight.lineFeatureStrategy` | `hybrid` (default) keeps line wrappers and ranges. `disable` skips both. |

For detailed API-mode styling, runtime, role-mode, and payload guidance, see [Custom Highlight Styling Guide](docs/custom-highlight-styling-guide.md) and [Code Highlighting Design](docs/code-highlighting-design.md).

## Custom Highlight API Mode

API mode renders escaped code text and emits payload ranges. Call the runtime in the browser to apply syntax colors and comment marks.

With `em-lines`, markup and hybrid API output both wrap each merged group of lines in `.pre-lines-emphasis`. The preset draws a rule in the leading margin, even before the runtime runs. Regenerate existing API HTML when upgrading the preset CSS to get this wrapper.

```js
import MarkdownIt from 'markdown-it'
import markdownItAttrs from 'markdown-it-attrs'
import { createHighlighter } from 'shiki'
import rendererFenceApi, {
  applyCustomHighlights,
  renderCustomHighlightPayloadScript,
} from '@peaceroad/markdown-it-renderer-fence/custom-highlight'
import {
  createRfBasicShikiRoleCustomHighlightOptions,
  rfBasicShikiTheme,
  rfBasicThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'

const highlighter = await createHighlighter({
  themes: [rfBasicShikiTheme],
  langs: ['javascript', 'typescript', 'json'],
})

const md = MarkdownIt({ html: true })
  .use(markdownItAttrs)
  .use(rendererFenceApi, {
    customHighlight: createRfBasicShikiRoleCustomHighlightOptions({
      highlighter,
      theme: rfBasicThemeName,
      transport: 'env',
    }),
  })

const env = {}
const html = md.render('```js
const x = 1
```', env)
const payloadScript = renderCustomHighlightPayloadScript(env)

// Browser side:
applyCustomHighlights(document)
```

For lazy apply and color-scheme watching:

```js
import { observeCustomHighlights } from '@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime'

observeCustomHighlights(document, {
  applyOptions: { colorScheme: 'auto', incremental: true },
  watchColorScheme: true,
})
```

Use markup mode instead when the target page cannot run runtime JavaScript.

## Theme

The optional preset theme is a package artifact, not an automatically loaded dependency.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css";
```

The color preset covers fenced code blocks, `samp`, line-number/line-notes layout, other line features, highlight.js markup classes, Shiki role-mode API scopes, and highlight.js API scopes. It does not style inline Markdown code.

With `omitInlineStyles: true`, the preset starts the counter at 1. Custom starts and resets use explicit `data-pre-line-label` values on numbered lines. This adds some HTML but keeps the numbers correct even on browsers that only support string-valued `attr()`. Override `--line-number-width`, `--line-number-gap`, `--line-number-rule-gap`, `--line-number-color`, and `--line-number-rule-color` after importing the structural or preset CSS.

For one-color print/monochrome output, use markup mode and import the opt-in monochrome override:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css";
```

For theme design details, see [`theme/rf-basic/README.md`](theme/rf-basic/README.md) and [`theme/rf-monochrome/README.md`](theme/rf-monochrome/README.md).

## Helper Exports

From `@peaceroad/markdown-it-renderer-fence/custom-highlight`:

- `applyCustomHighlights`
- `observeCustomHighlights`
- `clearCustomHighlights`
- `shouldRuntimeFallback`
- `getCustomHighlightPayloadMap`
- `renderCustomHighlightPayloadScript`
- `renderCustomHighlightScopeStyleTag`
- `customHighlightPayloadSchemaVersion`
- `customHighlightPayloadSupportedVersions`

From `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`:

- `rfBasicShikiTheme`
- `rfBasicThemeName`
- `createRfBasicShikiTheme`
- `createRfBasicShikiCustomHighlightOptions`
- `createRfBasicShikiRoleCustomHighlightOptions`
- `createRfBasicHighlightjsCustomHighlightOptions`
- `rfBasicSyntaxCssVars`
- `createRfBasicShikiRoleScopeColorVars`

From `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome`:

- `rfMonochromeShikiTheme`
- `rfMonochromeShikiThemeName`
- `rfMonochromeThemeName`
- `createRfMonochromeShikiTheme`

## Docs and Examples

- [Docs overview](docs/README.md)
- [Code Highlighting Design](docs/code-highlighting-design.md)
- [Custom Highlight Styling Guide](docs/custom-highlight-styling-guide.md)
- [rf-basic Theme README](theme/rf-basic/README.md)
- [rf-monochrome Theme README](theme/rf-monochrome/README.md)
- [Example README](example/README.md)
- `example/custom-highlight-provider-matrix.html`
- `example/monochrome-highlight-compare.html`
- `example/line-number-sample.html`
- `example/line-notes-sample.html`
- `example/samp-sample.html`

Examples are demonstration and verification assets. Do not import runtime or theme helpers from `example/`; use the public package entry points above.

## Tests and Benchmarks

```bash
npm test
npm run test:provider:contract
npm run test:provider:role
npm run test:provider:role:holdout
npm run test:provider:matrix
npm run check:shiki
npm run test:performance:provider-modes -- --large --iterations 1
npm run test:performance
npm run test:performance:runtime
```

After a Shiki update, run `npm run check:shiki` locally to compare the installed version with the saved role baseline. The command reads live samples and leaves the baseline untouched. See [the comparison workflow](docs/code-highlighting-design.md#local-shiki-comparison) for reviewing and accepting changes.

## License

MIT (`LICENSE`)
