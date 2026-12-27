# p7d-markdown-it-renderer-fence

A `markdown-it` fence renderer for safer `<pre><code>` / `<pre><samp>` output, line features, optional syntax highlighting, and advanced Custom Highlight API integration.

Default mode is **markup**. Custom Highlight API mode is available for advanced browser-runtime highlighting.

## Install

```bash
npm i @peaceroad/markdown-it-renderer-fence markdown-it
```

## Quick Start (Markup Mode)

```js
import MarkdownIt from 'markdown-it'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'

const md = MarkdownIt().use(rendererFence)
const html = md.render('~~~ts {start=1 em-lines=2}\nconst n = 1\nconsole.log(n)\n~~~')
```

Load a [preset stylesheet](#entry-points) such as `@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css` to see the line numbers and emphasis.

Fence attributes work on their own. For document-wide attributes, register either `@peaceroad/markdown-it-attrs` or upstream `markdown-it-attrs` before or after this renderer. Install only one of the two on a parser. **Breaking change in 0.11.0** — Fence IDs and ordinary classes now go on `pre` by default. [Compare the HTML and update your selectors](#migrating-to-0110).

Write one group, for example `js {#demo .example start=2 title="My book"}`. Only the final group supplies attributes. Use double quotes for values containing spaces. When sharing filters between the two packages, avoid the `g` and `y` flags on regular expressions. See [attribute handling](docs/code-highlighting-design.md#fence-attributes).

### highlight.js in Markup Mode

Install `highlight.js` to add syntax colors. Keep the imports above and replace the `md` initialization.

```js
import hljs from 'highlight.js'

const md = MarkdownIt({
  highlight: (code, lang) => lang && hljs.getLanguage(lang)
    ? hljs.highlight(code, { language: lang }).value
    : '',
}).use(rendererFence)
```

### Shiki in Markup Mode

Install `shiki` and preload the languages you render. Returning an empty string lets the renderer escape unknown languages.

```js
import { createHighlighter } from 'shiki'

const highlighter = await createHighlighter({
  themes: ['github-light'],
  langs: ['javascript', 'typescript', 'json', 'text'],
})

const md = MarkdownIt({
  highlight(code, lang) {
    try {
      return highlighter.codeToHtml(code, { lang, theme: 'github-light' })
    } catch {
      return ''
    }
  },
}).use(rendererFence)
```

The callback above lets renderer-fence handle the HTML attributes. If you use `@shikijs/markdown-it` 4.8.2 instead, [register it before renderer-fence](docs/code-highlighting-design.md#shiki-plugin-order) to avoid duplicating fence attributes.

## Entry Points

| Import | Purpose |
| --- | --- |
| `@peaceroad/markdown-it-renderer-fence` | compatibility dispatcher; `highlightRenderer` selects mode |
| `@peaceroad/markdown-it-renderer-fence/markup-highlight` | markup-only renderer path |
| `@peaceroad/markdown-it-renderer-fence/custom-highlight` | Custom Highlight API renderer + payload/runtime helpers |
| `@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime` | browser runtime only (`applyCustomHighlights`, `observeCustomHighlights`, `clearCustomHighlights`) |
| `@peaceroad/markdown-it-renderer-fence/line-notes-runtime` | optional browser layout for [long notes](#layout) (`observeLineNotes`) |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-color` | color preset Shiki theme object and API provider helpers |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css` | complete [vermilion preset](theme/rf-color/README.md#color-design) (朱) |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-color-kohaku.css` | complete [amber preset](theme/rf-color/README.md#color-design) (琥珀) |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-color-ruri.css` | complete [lapis blue preset](theme/rf-color/README.md#color-design) (瑠璃) |
| `@peaceroad/markdown-it-renderer-fence/theme/line-number.css` | theme-neutral line-number layout CSS |
| `@peaceroad/markdown-it-renderer-fence/theme/line-notes.css` | theme-neutral line-notes layout CSS |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome` | one-color Shiki markup theme object |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css` | 墨一色 · one ink for code and comments (Markup) |
| `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome-usuzumi.css` | 薄墨 · quieter comments on screen (Markup) |

Use `@peaceroad/markdown-it-renderer-fence/theme/rf-color` for JavaScript helpers. CSS assets are exposed as CSS subpaths.

For provider-specific builds, combine a base stylesheet with the relevant rules.

- `theme/line-number.css`
- `theme/line-notes.css`
- `theme/rf-color/base.css`
- `theme/rf-color/api/highlightjs.css`
- `theme/rf-color/api/shiki.css`
- `theme/rf-color/markup/shiki.css`
- `theme/rf-color/markup/highlightjs.css`
- `theme/rf-monochrome/base.css`
- `theme/rf-monochrome/markup/highlightjs.css`
- `theme/rf-monochrome/markup/shiki.css`

The plugin does not auto-load CSS or browser runtime JavaScript.

## Features

- markup mode with highlighter-owned HTML (`md.options.highlight`)
- `<samp>` rendering for `samp`, `shell`, and `console` fence languages
- per-fence `{samp}` / `{code}` tag overrides
- [`resolveTag(token)` for caption and numbering plugins](#checking-the-fence-tag-before-rendering)
- line numbers via `start` / `line-number-start`
- advanced line-number controls via `line-number-skip` / `line-number-set`
- [line emphasis](#line-emphasis) via `em-lines` / `emphasize-lines`, with an optional `em-style`
- optional long-line spacer via `lineEndSpanThreshold`
- optional pre-wrap via `{wrap}` / `{pre-wrap}`
- comment markers via `comment-mark`
- [line notes (Preview)](#line-notes-preview) in marked comments or an adjacent `notes` fence
- Custom Highlight API mode for browser-applied ranges without per-token spans
- optional first-party theme CSS and Shiki/provider helper exports

## Fence Attribute Examples

Put line settings in the same group as the fence ID and classes.

~~~md
```js {#sample .demo start="1" em-lines="2"}
const a = 1
console.log(a)
```
~~~

### Migrating to 0.11.0

General fence attributes now belong to `pre` by default in both markup and Custom Highlight API mode. This includes IDs, ordinary classes, `title`, `aria-*`, custom `data-*` and author styles. Your Markdown can stay the same.

Compare the plain HTML for a `js {#sample .demo}` fence containing `run()`.

**0.10.0**

```html
<pre><code class="language-js demo" id="sample">run()
</code></pre>
```

**0.11.0 (default)**

```html
<pre class="demo" id="sample"><code class="language-js">run()
</code></pre>
```

The same change applies to `samp`. Language classes and line numbering stay on the inner element. Wrapping stays on `pre`. Captions keep their own `figure` and `figcaption` attributes.

- To style the whole block, use `pre.demo`. To target just the contents, change `code.demo` to `pre.demo > code` or `samp.demo` to `pre.demo > samp`.
- Fragment links such as `#sample` still work. JavaScript that needs the code element can use `document.querySelector('#sample > code')`.

To keep the previous placement while updating CSS and scripts, set the option on renderer-fence.

```js
const md = MarkdownIt().use(rendererFence, { fenceAttrsOnPre: false })
```

[Compare both placements](example/index.html?case=attributes&tab=html).

### Using an attrs plugin

Upstream `markdown-it-attrs` 5.0.1 and `@peaceroad/markdown-it-attrs` 5.0.1-p7d.2 also offer `fenceAttrsOnPre` with a default of `true`. Their setting controls how they wrap markdown-it's standard fence renderer.

**With renderer-fence, set the option only on renderer-fence.** Either attrs plugin can parse and filter the attributes. Renderer-fence decides where to put them in either registration order. For example, setting `fenceAttrsOnPre: false` only on attrs still puts `#sample` and `.demo` on `pre`. For the default placement, omit the option on both plugins.

When used alone with an ESM host, upstream 5.0.1 can put general attributes on `code` even with the default setting. The p7d fork fixes this [standard renderer detection issue](docs/code-highlighting-design.md#attrs-and-the-standard-renderer).

### Line emphasis

Use `{em-lines=2-4}` to shade the code on lines 2 through 4, including any wrapped continuations. The [color presets](example/palettes.html?sample=emphasis&background=standard) tint the lines to match the palette. [Both monochrome presets](example/monochrome-highlight-compare.html?sample=emphasis&background=standard) use the same neutral gray. Line numbers and note text keep their original backgrounds. With `{start=41 em-lines=2-4}`, the same lines display as 42 through 44. A note can cover a different range. [Compare both layouts](example/line-notes-sample.html#emphasis).

Use `.use(rendererFence, { emphasisStyle: 'rule' })` to set a document default or set `em-style` on one fence.

- `background` shades the code with or without line numbers.
- `numbers` shades the number column and makes the numbers bold. Without a number column it shades the code.
- `rule` draws a vertical line on the divider or in the leading margin.
- `auto` uses the preset default, currently `background`. Use it to reset a document setting.

For example, `{start=1 em-lines=2-4 em-style=numbers}` marks only the numbers. In print and forced colors the presets use the rule for all styles so the mark survives without background graphics.

### Bash scripts and terminal transcripts

A `bash` fence describes a script and produces `<code>` by default. For a transcript with a command and its output, use `console`, `shell` or a per-block `{samp}` override. To treat every Bash fence as a transcript, set `sampLang: 'shell,console,bash'`. This replaces the configured language list. With `lineNoteComments: true`, [terminal notes](#notes-on-terminal-output) also work in `<samp>` blocks.

~~~md
```bash {samp comment-mark="#"}
# List the source files
$ ls src
index.js
```
~~~

~~~md
```shell {code}
# render as <code> even though shell is normally sampLang
```
~~~

#### Checking the fence tag before rendering

Since 0.12.0, caption plugins can use `resolveTag(token)` to distinguish code listings from terminal transcripts without running the highlighter. Both rendering modes support the same call. Try it with `md` from the [quick start](#quick-start-markup-mode).

```js
const [token] = md.parse('~~~bash {samp}\n$ pwd\n~~~', {})
const tag = md.renderer.rules.fence.resolveTag(token) // 'samp'
```

The result is `'code'` or `'samp'` for a fence and `undefined` for other tokens. In a [core rule](docs/code-highlighting-design.md#resolving-a-fence-tag-before-rendering), pass the original token after any attrs plugin has run. The lookup is synchronous and leaves the token intact.

The result reflects the fence settings before highlighting. With `useHighlightPre: true`, the example still resolves to `'samp'`, but the final HTML can retain the highlighter's `<pre><code>` wrapper.

### Wrapped lines

Enable wrapping with `{wrap}`. The spellings `wrap`, `pre-wrap` and `data-pre-wrap` take the last supplied value. An empty value or `true` enables wrapping. The default adds no indentation to a soft wrap. To indent just the continuation rows of one block, set `wrap-indent` in units of `ch` (the width of a zero in the current font).

~~~md
```ts {wrap wrap-indent=4}
const authors = book.authors.map(author => author.name.trim()).filter(Boolean)
```
~~~

Use `.use(rendererFence, { wrapIndent: 4 })` to set a default. A block can override it, including `{wrap wrap-indent=0}` to turn it off. Use non-negative whole numbers. Invalid values fall back to the default. [Compare the fence setting](example/index.html?case=wrap&v=1) with [the global default](example/index.html?case=wrap&v=4).

Indentation applies when `wrap` is enabled or a line-note layout wraps code automatically. It does not enable wrapping by itself. Browsers with `text-indent: hanging each-line` support keep the original indentation after hard line breaks. The built-in styles cap the added indent at 25% of the available width. The copied code and highlight offsets stay unchanged.

### Line notes (Preview)

Use a comment ending in `[note]` for a short explanation. To keep the source intact, use [line numbers](#notes-by-line-number) in a `notes` fence immediately below it. Both forms work with plain code, highlight.js and Shiki.

Line notes are ready for practical use. The Markdown syntax, generated HTML and CSS may still evolve based on feedback from real-world use.

To migrate earlier drafts, replace `{note}`, `{note-start}` and `{note-end}` with `[note]`, `[note-start]` and `[note-end]`. Change `// [^count]` to `// [note:count]`, `// [^count] {note-start}` to `// [note-start:count]` and the matching `[^count]:` to `count:` inside `notes`. The old forms stay literal. Document footnotes are independent.

Enable `lineNoteComments` for marked comments and named references. It defaults to `false`. Numbered definitions work without it.

```js
import MarkdownIt from 'markdown-it'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'

const md = MarkdownIt().use(rendererFence, { lineNoteComments: true })
```

With [highlight.js](#highlightjs-in-markup-mode), keep your existing `highlight` callback and add the same option to `.use(rendererFence, …)`. The callback receives the code after extraction. For hybrid API output, set `lineNoteComments` at the top level alongside `customHighlight`. If another plugin wraps `md.renderer.rules.fence`, it must call the installed renderer to include folded definitions. Return an empty string from the highlight callback for unknown languages so that unmatched `notes` blocks remain readable.

The built-in scanner uses the fence language and checks common string and comment boundaries. It leaves the fence intact when it encounters syntax it cannot safely interpret, such as Python triple quotes or a YAML block scalar. For more complex code, use a numeric sidecar or pass a loaded [Shiki instance](#shiki-in-markup-mode) as `lineNoteComments: { highlighter }`. The Shiki API provider reuses its highlighter automatically when enabled.

The scanner accepts arithmetic such as `(total / count) * 100` in JavaScript and TypeScript. A possible regular expression before the last marker can still leave the entire block unchanged. In HTML, ordinary multiline comments remain part of the code. Put each annotation in its own single-line comment.

To investigate a skipped block, inspect `event.lineNotes` in `onFenceDecision(event)`. For example, `{ status: 'skipped', reason: 'ambiguous-syntax', line: 2 }` points to the second source line inside the fence, including any standalone instructions. See [diagnostics](docs/code-highlighting-design.md#line-note-diagnostics) for other reasons.

Load the preset CSS or `theme/line-notes.css` for the layout. [Compare the three renderers](example/line-notes-sample.html) with the same source.

#### Notes in comments

~~~md
```js {start=1 wrap}
const articles = published.filter(article => article.title.trim()) // Skip blank titles. [note]
const count = articles.length // Count the remaining articles. [note:count]

if (!count) { // [note-start:empty]
  return "No articles"
} // [note-end]
```
```notes
count: Only published articles with a nonempty title reach this point.
  The page may show fewer entries after pagination.
empty: Show a message when the list is empty.
```
~~~

- `// Explanation [note]` moves the whole comment to the note. Leave space between code and comment, after the comment marker and before the tag.
- `// [note:count]` uses the text of `count:` as the note. With `// Summary [note:count]`, the summary leads to the full explanation below the code. A narrow column keeps both together. [Compare the layouts](example/index.html?case=notes&v=4).
- For a range, use `[note-start]` with text or `[note-start:name]` with an optional summary. Start on the first line or directly above it. Put `[note-end]` after code on the final line. Ranges cannot overlap.
- Use each name once per block and define it once in the next `notes` fence. Names are case-sensitive. Start with a letter or `_` and continue with letters, combining marks, decimal digits, `_`, `.` or `-`. Names such as `件数` work. Keep named and numbered definitions in separate blocks.

To preserve an ordinary comment on the same line, put the note directly above the code. Leave any intended blank line **above** the note.

~~~md
```js
const articles = loadPublished()

// [note:count]
const count = articles.length // Drafts have already been excluded.
```
```notes
count: Number of published articles.
```
~~~

The displayed and copied code keeps the blank line and the ordinary comment. Successful extraction removes the entire standalone note line. Consecutive standalone `[note]` comments form one note. A blank line between the note and its target cancels extraction. Line numbers and `em-lines` use the displayed code. The parsed token retains the original source.

Missing, unused or duplicate definitions, unmatched ranges and competing targets leave the source and definitions intact. Comment extraction stays off when API line features are disabled or an active markup highlighter owns the wrapper through `useHighlightPre`.

Supported forms include `//` in JavaScript, TypeScript, C, C++, C#, Java, Go, Rust and PHP, `#` in Python, shell scripts, PowerShell, Ruby, YAML, TOML and PHP, and `--` in Lua and SQL. Clojure, MATLAB, Visual Basic and free-form Fortran use `;`, `%`, `'` and `!` respectively. HTML and XML accept `<!-- text [note] -->` and CSS accepts `/* text [note] */` on a single line. A tag override such as `ts {samp}` keeps the language’s comment syntax.

Code such as `const article = articles[note]` stays intact. With `const article = articles[note] // Select the article. [note]`, only the marked comment moves to the note. A literal comment that ends in the same syntax is indistinguishable from an intentional annotation. Use [numbered definitions](#notes-by-line-number) when you need to preserve it.

In a `ts` or `typescript` fence, attached type arguments and generic arrow functions can carry notes. The [TypeScript example](example/line-notes-sample.html#types) combines a constrained parameter, a nested type and a numbering reset.

~~~md
```ts
const keys = <T extends Record<string, unknown>>(row: T) => Object.keys(row) // Collect field names. [note]
```
~~~

A bare angle-bracket assertion such as `<User>value` can look like JSX text. Use `value as User` or a numbered definition if extraction is skipped.

For JSX and TSX, label the fence `jsx` or `tsx` and use [numbered definitions](#notes-by-line-number). Both languages keep all comment markers intact, including `//` in JSX text and `{/* … */}` in an expression. In HTML, a marked HTML comment after `</script>` or `</style>` can supply a note. Content inside those elements stays literal. Use numbered definitions to annotate the embedded JavaScript or CSS.

Unknown languages keep their comments. When using a Shiki grammar for code, preload the languages you want to annotate. An unlabelled code fence needs an explicit `comment-mark` and accepts only standalone single-line notes.

~~~md
``` {comment-mark="#"}
# Default number of results. [note]
limit = 10
```
~~~

#### Notes on terminal output

With `lineNoteComments: true`, use `#` in `samp`, `{samp}`, `shell` and `console` fences. Plain output needs no language, prompt or `comment-mark`. The built-in scanner handles these notes even when Shiki highlights the transcript.

~~~md
```samp
Built 42 articles  # Drafts are excluded. [note]
Finished in 1.2s
```
~~~

~~~md
```console
$ npm run build  # [note:build]
# Published files. [note-start]
dist/index.html
dist/assets/book.css  # [note-end]
```
```notes
build: Generate the static site and its assets.
```
~~~

An ordinary prompt or comment stays visible. The built-in scanner keeps the block intact if it encounters a command substitution inside double quotes, such as `"$(command)"`, while looking for a note. If the output itself contains a literal annotation such as `# Title [note]`, disable comment extraction or use a numeric sidecar. Numeric notes take precedence and preserve the transcript verbatim. [Compare terminal examples](example/index.html?case=terminal-notes).

#### Notes by line number

Place a `notes` fence immediately after the code or terminal block. Start each definition with a line number or range.

~~~md
```js {start="5" wrap}
const title = book.title.trim()
if (!title) {
  return "Untitled"
}
return title
```
```notes
1: Remove surrounding spaces.
2-4: Use the default title for an empty string.
```
~~~

Count source lines from 1, even with `start`, skipped numbers or resets. A numeric sidecar takes precedence and keeps source comments intact. Use `:` or `：` and indent continuation lines by two spaces or a tab. Both numeric and named definitions support plain text and an optional width such as `{width="12rem"}`. Start each definition with at most one leading space. An indented `2:30 pm` continues the preceding explanation.

If a starting line is missing, the renderer preserves the entire list of definitions as escaped text below the block. It does the same when the highlighter owns the wrapper, changes the number of lines or API line features are disabled. A range that starts in the block and ends past the last line stops at the last line.

A list shows the visible start and end of a range when its numbers are consecutive. A skip or reset outside the range leaves its label intact. If the range crosses a numbering gap, the list shows how many code lines it covers.

#### Code and terminal captions

The optional [markdown-it-figure-with-p-caption](https://www.npmjs.com/package/@peaceroad/markdown-it-figure-with-p-caption) plugin places a caption on a code listing or terminal transcript. Install it separately and use it with the [markup renderer](#quick-start-markup-mode).

```js
import figureWithPCaption from '@peaceroad/markdown-it-figure-with-p-caption'

const md = MarkdownIt()
  .use(figureWithPCaption)
  .use(rendererFence, { lineNoteComments: true })
```

~~~md
リスト1　公開記事の件数を表示する

```typescript {start=1 wrap}
const published = articles.filter(isPublished) // 下書きを除く。 [note]
console.log(published.length) // 公開記事の件数を出力する。 [note]
```
~~~

Without notes, `pre` follows `figcaption` directly. With notes, `div.pre-wrapper-line-notes` follows the caption and contains `pre` and one `ol`. A caption can wrap independently of the code and note rows. The same structure works for `samp`.

To give the two forms the same spacing, style the body immediately after the caption. The [live example](example/line-notes-sample.html#captions) shows an annotated listing followed by a terminal transcript.

```css
figure:is(.f-pre-code, .f-pre-samp) > figcaption + :is(pre, .pre-wrapper-line-notes) {
  margin-block-start: 0.5rem;
}
```

#### Combining renders and naming links

When assembling chapters in one page, pass a unique, stable `rendererFenceIdPrefix` in each render's environment. Use letters, digits, dots, underscores or hyphens. The renderer adds a hyphen after the prefix. Omitting it preserves the original IDs for a single document.

```js
const html = chapters.map(({ id, source }) =>
  md.render(source, { rendererFenceIdPrefix: id, locale: 'ja' })
).join('\n')
```

The prefix applies to note links, descriptions, detail targets and Custom Highlight API block IDs. For API mode, use the `inline-script` transport or combine the separately collected payload maps before emitting one aggregate script.

Link labels and range counts use Japanese for `env.locale` values such as `ja` or `ja-JP`, and English by default. To supply your own text, pass `lineNoteLabel(kind, n, env)` to the plugin. Return plain text for each kind. The renderer escapes it for HTML. For `note`, `back`, `more` and `summary`, `n` is the note number. For `lines`, it is the number of source lines in a discontinuously numbered range.

#### Layout

The preset uses a numbered list below the code in narrow columns, for overlapping numeric ranges and when you specify `{notes=below}` on the code fence. Add `wrap` to wrap long code in the list layout. Select a number to follow the note or return to the code. For a range, the marker beside the first line extends to the last line in the list layout. The wide layout uses a bracket on the right. Add `em-lines` to [emphasize lines](#line-emphasis) independently of the note.

Notes can appear on the right when the block is at least `42.5em` wide and the browser supports container queries, row subgrids and [typed `attr()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/attr). The threshold follows the local base size, from 680px at 16px to 765px at 18px. The leader starts after the last wrapped character and turns up to the start of a multiline note. Each range has its own bracket. A summary stays beside the code and its numbered link points to the full explanation below.

With `theme/line-notes.css` alone or a preset, set vertical padding and borders on `pre`. The grid accounts for both edges automatically, even when the top and bottom padding differ.

Set the scale on a document, section or individual wrapper. Try the controls in the [responsive example](example/line-notes-sample.html) and copy the generated CSS.

```css
article {
  --line-note-base-size: 1rem;
  --line-note-code-font-size: 0.9375em;
  --line-note-anchor-font-size: 1em;
  --line-note-row-height: 1.65em;
  --line-note-column-width: 16em;
}
```

The base size inherits the surrounding text size by default. At a 16px base, this example uses 15px code, 16px side notes, a shared 26.4px line height and a 256px note column. Specify the row height as a length. The default is `1.55em`, with a minimum of `1.25em` of each line's own type size to accommodate larger text. The default column is `clamp(14em, 32%, 21em)`. The column stays within 45% of the block. A definition's `width` limits its text within that column. Use `--line-note-font-size` and `--line-note-line-height` for the list and details below the code.

With CSS alone, [a tall note can expand its row](docs/line-note-layout.md#when-a-note-is-taller-than-its-code). To keep code spacing even, write a short summary, set `{notes=below}` or load this optional browser helper after inserting the HTML and CSS.

```js
import { observeLineNotes } from '@peaceroad/markdown-it-renderer-fence/line-notes-runtime'

const stop = observeLineNotes(document)
// Call stop.refresh() after changing type sizes or note text at a fixed width.
// Call stop() before replacing the content, then observe the new blocks.
```

The helper moves the whole list below the block if any note needs more height. It checks the current blocks again after a width change or a font load. It leaves the text and highlight ranges in place. The [responsive example](example/line-notes-sample.html) includes a switch when served over HTTP.

The note layout uses `data-*` attributes. Rebuild the HTML and CSS together. For a CSS-only [continuation indent](#wrapped-lines) on annotated blocks, set `--line-note-wrap-indent` to a length such as `2ch`.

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
| `fenceAttrsOnPre` | place [general fence attributes](#migrating-to-0110) on `pre` (default `true`). Set `false` for `code` or `samp`. [Set it on renderer-fence](#using-an-attrs-plugin) |
| `attrsOrder` | sort attributes independently on each element. Supports the `data-*` wildcard |
| `setHighlight` | enable `md.options.highlight` for markup and API fallback to markup. Defaults to `true`. API providers run independently. |
| `lineNoteLabel` | optional plain-text formatter for [note links and range counts](#combining-renders-and-naming-links) |
| `lineNoteComments` | extract [line notes (Preview)](#line-notes-preview) from comments with `true` or supply `{ highlighter }` to use Shiki grammars. Defaults to `false` |
| `setLineNumber` | enable line wrapping when `start` / `line-number-start` is valid |
| `setEmphasizeLines` | enable `em-lines` / `emphasize-lines` |
| `emphasisStyle` | [line emphasis style](#line-emphasis) for the presets, `auto` (default), `background`, `numbers` or `rule` |
| `lineEndSpanThreshold` | append a spacer when the estimated source width reaches this many columns |
| `setLineEndSpan` | alias of `lineEndSpanThreshold` |
| `lineEndSpanClass` | CSS class for line-end spacer spans |
| `wrapIndent` | [continuation indent](#wrapped-lines) in `ch`, off by default. A fence can override it with `wrap-indent` |
| `omitInlineStyles` | set to `true` to omit renderer-generated inline styles. Defaults to `false` and takes precedence over `setPreWrapStyle` when enabled |
| `setPreWrapStyle` | emit inline wrapping and indentation styles. `false` keeps the corresponding `data-pre-wrap` and `data-pre-wrap-indent` attributes |
| `sampLang` | comma-separated languages rendered as `<samp>`; default: `shell,console` |
| `{samp}` / `{code}` | per-fence tag override attrs |
| `langPrefix` | language class prefix; defaults to `md.options.langPrefix || 'language-'` |
| `useHighlightPre` | `false` by default. When enabled, keep a highlighter's `<pre>` wrapper and skip line splitting and `<samp>` conversion for that wrapper. |
| `onFenceDecision` | debug hook for per-fence branch decisions |
| `onFenceDecisionTiming` | include timing fields in `onFenceDecision` payloads |

Fence attributes accept single or double quotes around values containing spaces, for example `{title="My book" .guide}`. The spacer estimates width before escaping or highlighting. Each Unicode code point up to U+00FF counts as one column and other code points count as two. This estimate is independent of the actual font and tab stops.

A markup highlighter must return an HTML string synchronously. An empty string, another falsy result or a non-string result displays the escaped source. A synchronous exception propagates to the caller.

Keep one output line per source line. A missing final newline is fine. A line-count change disables numbering, emphasis, comment decoration, spacers and note placement on the highlighted HTML. The renderer restores the original source for extracted comments. `useHighlightPre` passthrough also skips line splitting and `<samp>` conversion. Reversed emphasis ranges are corrected and overlapping or adjacent ranges are merged.

### Custom Highlight API options

| Option | Summary |
| --- | --- |
| `highlightRenderer` | dispatcher mode: `markup`, `api`, or `custom-highlight-api` |
| `customHighlight.provider` | `shiki`, `hljs`, or `custom` |
| `customHighlight.highlighter` | Shiki highlighter with synchronous `codeToTokens` |
| `customHighlight.hljsHighlight` | synchronous callback for the `hljs` provider. At setup it selects the first function among `hljsHighlight`, `customHighlight.highlight` and `md.options.highlight`, even with `setHighlight: false`. Return a result object, HTML or ranges. `''` and `[]` leave text unstyled. Invalid results such as `undefined` and `{}` use the `provider-error` policy. |
| `customHighlight.getRanges` | synchronous custom range provider |
| `customHighlight.theme` | Shiki theme name or `{ light, dark, default? }` |
| `customHighlight.shikiScopeMode` | `auto`, `color`, `semantic`, or `role` |
| `customHighlight.shikiRoleSkipWhitespace` | Opt in to omitting space-only and tab-only tokens in CSS-managed Shiki role mode. Defaults to `false`. |
| `customHighlight.includeScopeStyles` | include payload `scopeStyles` when available |
| `customHighlight.transport` | `env` or `inline-script` |
| `customHighlight.fallback` | on `provider-error`, `plain` (default) escapes the code and `markup` uses the markup renderer. Both retain `comment-mark` in `hybrid` mode when the lines match. |
| `customHighlight.lineFeatureStrategy` | `hybrid` (default) keeps line wrappers and line feature ranges. `disable` skips both, including line notes and generated counter styles, even on `plain` or `markup` fallback. Explicit wrapping and author styles still apply. |

For detailed API-mode styling, runtime, role-mode, and payload guidance, see [Custom Highlight Styling Guide](docs/custom-highlight-styling-guide.md) and [Code Highlighting Design](docs/code-highlighting-design.md).

## Custom Highlight API Mode

API mode renders escaped code text and emits payload ranges. The smaller DOM can help interactive pages. Compare the compressed HTML including the payload against markup on your own samples. Repeated markup can compress particularly well. For CSS-managed Shiki roles that only set text color, try `shikiRoleSkipWhitespace: true` to reduce the number of ranges. Keep the default when standalone spaces and tabs need their own decorations. Call the runtime in the browser to apply syntax colors and comment marks.

With `em-lines`, markup and hybrid API output both wrap each merged group of lines in `.pre-lines-emphasis`. The presets style the wrapper before the API runtime runs. `em-style` and `data-pre-emphasis-style` set `data-pre-emphasis-style` on `code` or `samp`. Use one spelling per fence. If both are present, the last one in the parsed attribute list wins. A repeated key updates its original position in that list. Invalid fence values fall back to `emphasisStyle`. An invalid option throws at setup. Omitting both settings adds no `data-pre-emphasis-style` attribute. Regenerate existing API HTML when upgrading the preset CSS to get this wrapper.

With numbering or line notes, each `.pre-line` includes its own original line break. Regenerate stored HTML to preserve blank lines during browser selection. For a copy button, use `code.textContent` or `samp.textContent`. The layout can add extra breaks to `innerText`.

```js
import MarkdownIt from 'markdown-it'
import { createHighlighter } from 'shiki'
import rendererFenceApi, {
  renderCustomHighlightPayloadScript,
} from '@peaceroad/markdown-it-renderer-fence/custom-highlight'
import {
  createRfColorShikiRoleCustomHighlightOptions,
  rfColorShikiTheme,
  rfColorThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const highlighter = await createHighlighter({
  themes: [rfColorShikiTheme],
  langs: ['javascript', 'typescript', 'json'],
})

const md = MarkdownIt()
  .use(rendererFenceApi, {
    customHighlight: createRfColorShikiRoleCustomHighlightOptions({
      highlighter,
      theme: rfColorThemeName,
      transport: 'env',
    }),
  })

const env = {}
const html = md.render('~~~js\nconst x = 1\n~~~\n', env)
const payloadScript = renderCustomHighlightPayloadScript(env)
highlighter.dispose()
```

Include both `html` and `payloadScript` in the page. Run the following module in the browser after inserting them.

```js
import { applyCustomHighlights } from '@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime'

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

[Choose one of the five presets](theme/README.md). The three color themes share the Shiki theme name `rf-color`, the same JavaScript helpers and the same API ranges. Start with 朱 (`rf-color-syu.css`), or replace the filename with `rf-color-kohaku.css` for 琥珀 or `rf-color-ruri.css` for 瑠璃.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css";
```

The color preset covers fenced code blocks, `samp`, line-number/line-notes layout, other line features, highlight.js markup classes, Shiki role-mode API scopes, and highlight.js API scopes. It does not style inline Markdown code.

With `omitInlineStyles: true`, the preset starts the counter at 1. Custom starts and resets use explicit `data-pre-line-label` values on numbered lines. This adds some HTML but keeps the numbers correct even on browsers that only support string-valued `attr()`. The preset reserves two digits beside note markers and `2em` in ordinary blocks. Wider line numbers get a `data-pre-line-digits` count on `pre`, accounting for skipped rows and resets. Browsers without typed `attr()` reserve four digits for these wider labels. For a custom gutter, override `--line-number-width`, `--line-number-gap`, `--line-number-rule-gap`, `--line-number-color`, and `--line-number-rule-color` after importing the structural or preset CSS.

For monochrome Markup, choose `rf-monochrome.css` (墨一色) for one ink or `rf-monochrome-usuzumi.css` (薄墨) for softer comments on screen. Load just one stylesheet. Both use `rfMonochromeShikiTheme` with Shiki, and both keep terminal output and print in one ink.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome-usuzumi.css";
```

Apply `data-rf-background="gray"` or `data-rf-background="plain"` to a container around the rendered Markdown to change the background. Color themes accept `data-rf-palette="syu"`, `"kohaku"` or `"ruri"` on the same container. The two monochrome presets need no HTML attributes. For a local override, use `data-rf-comments="ink"` or `data-rf-comments="muted"`. [Compare both presets](example/monochrome-highlight-compare.html?sample=comments&palette=usuzumi).

**Migrating from rf-basic** — The old entries have been removed. Replace `theme/rf-basic.css` with one of the three color stylesheets. Update JavaScript imports and split CSS paths from `theme/rf-basic` to `theme/rf-color`. Rename `rfBasic…` exports to `rfColor…` and `createRfBasic…` to `createRfColor…`. Register `rfColorShikiTheme` and use `rfColorShikiThemeName` when rendering. Regenerate stored examples that reference the old theme.

For a site with its own code colors, see [standalone layouts and provider styles](theme/README.md#use-your-own-colors).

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

From `@peaceroad/markdown-it-renderer-fence/theme/rf-color`:

- `rfColorShikiTheme`
- `rfColorThemeName`
- `rfColorShikiThemeName`
- `createRfColorShikiTheme`
- `createRfColorShikiCustomHighlightOptions`
- `createRfColorShikiRoleCustomHighlightOptions`
- `createRfColorHighlightjsCustomHighlightOptions`
- `rfColorSyntaxCssVars`
- `createRfColorShikiRoleScopeColorVars`

From `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome`:

- `rfMonochromeShikiTheme`
- `rfMonochromeShikiThemeName`
- `rfMonochromeThemeName`
- `createRfMonochromeShikiTheme`

## Docs and Examples

- [Docs overview](docs/README.md)
- [Code Highlighting Design](docs/code-highlighting-design.md)
- [Custom Highlight Styling Guide](docs/custom-highlight-styling-guide.md)
- [Theme guide](theme/README.md), [color](theme/rf-color/README.md) and [monochrome](theme/rf-monochrome/README.md)
- [Interactive examples](example/index.html), [three color themes](example/palettes.html) and [how to use them](example/README.md)
- [Provider matrix](example/custom-highlight-provider-matrix.html), [monochrome comparison](example/monochrome-highlight-compare.html) and [line notes](example/line-notes-sample.html)

Open `example/index.html` from a checkout to search for an option and compare the source, setup, HTML and API payload. Run `npm run build:example` after changing the renderer or themes.

Examples are demonstration and verification assets. Do not import runtime or theme helpers from `example/`; use the public package entry points above.

## Tests and Benchmarks

```bash
npm test
npm run test:attrs
npm run test:provider:contract
npm run test:provider:role
npm run test:provider:role:holdout
npm run test:provider:matrix
npm run test:example
npm run check:shiki
npm run test:performance:provider-modes -- --large --iterations 1
npm run test:performance
npm run test:performance:runtime
```

After a Shiki update, run `npm run check:shiki` locally to compare the installed version with the saved role baseline. The command reads live samples and leaves the baseline untouched. See [the comparison workflow](docs/code-highlighting-design.md#local-shiki-comparison) for reviewing and accepting changes.

## License

MIT (`LICENSE`)
