# Renderer Fence examples

Open [index.html](./index.html) in a browser. The examples are pre-rendered by markdown-it and renderer-fence. They work directly from a checkout, without a local server or a dependency installation. Keep the directory structure intact. The examples are outside the npm package.

Press `/` to find an option by name, alias or topic in English or Japanese. Press Enter to open the first match. Pick a variant and compare the Markdown, setup and generated HTML. API examples also show the JSON data when a payload exists. **Copy code** reads the rendered code or sample element’s `textContent`, preserving blank lines and excluding note labels. **Copy link** includes the topic, variant, renderer, inspector tab, theme, background, appearance, language and preview width. Local links point to the current checkout.

## What to try

- [Line notes (Experimental)](./index.html?case=notes) compares `[note]`, `[note:name]` and numbered definitions. Try [summaries and details](./index.html?case=notes&v=4), [blank lines with ordinary comments](./index.html?case=notes&v=5) and [notes below the block](./index.html?case=notes&v=6). Switch to the 390 px column and compare the copied code.
- [Long code](./index.html?case=reading) uses a 67-line TypeScript module with Japanese comments and blank lines. Keep a passage in view and switch themes, light and dark, or line numbers. The Markup theme picker offers both 墨一色 and 薄墨. They share one rendering and select different stylesheets in Setup.
- [Code and terminal](./index.html?case=terminal) distinguishes a Bash script from a terminal transcript. [Terminal features](./index.html?case=output) shows comment styles, numbering and numeric notes.
- [Terminal notes](./index.html?case=terminal-notes) starts with a plain `samp` fence. Compare `# … [note]`, standalone comments, ranges and named references in `shell`, `console` and `samp`. The same syntax works without Shiki or a `comment-mark` setting.
- [Inline styles](./index.html?case=styles&tab=html) shows what the renderer can omit. Shiki can supply inline styles independently. For a style-free comparison, select **None** or **highlight.js**.
- [Shiki whitespace](./index.html?case=whitespace&tab=payload) compares range counts and the UTF-8 size of the compact JSON for one block. The count uses the active variant. Size includes every variant and excludes transport wrappers. [Provider errors](./index.html?case=fallback) deliberately throws to show how each policy behaves.

**Setup** contains the imports, options, source and render call for the selected case. Run it as an ES module with the corresponding dependencies. Load the preset CSS separately. The durations in **Decision** are represented by field names to keep builds reproducible. The renderer is synchronous after Shiki initialization.

For browser runtime checks, serve the repository root over HTTP and visit `/example/index.html`. The viewer uses the package runtime over HTTP. For direct `file:` access it uses the same classic preview helper as the provider matrix, selecting the active payload variant first. The API preview needs a browser with the CSS Custom Highlight API. Use the public package entry points in applications.

## Rebuilding

Edit the sources in [recipes.js](./recipes.js) and the renderer setup in [build-explorer.js](./build-explorer.js). Do not edit `explorer-data.js` or `appearance.css` directly. The latter is derived from the package screen palettes so the viewer can override system appearance.

```bash
npm run build:example
npm run test:example
```

`build:example` regenerates the examples. To regenerate the option explorer and both theme galleries together, run `npm run build:example:explorer`. `test:example` renders every supported combination, checks the basic output contracts and compares `explorer-data.js`, `appearance.css`, `palettes.html` and `monochrome-highlight-compare.html` with the checkout.

The build uses only the bundled examples. `build-shiki.js` lifts the per-line tokenizer time limit for this fixed input so a busy build machine can finish each line. The plugin and the setup snippets keep Shiki’s normal limits.

For a layout check, serve the repository root over HTTP and open `/test/example-browser.test.html`. Expect **Passed**. It checks the long sample’s blank lines, code and terminal tags, terminal notes, inline data, narrow notes, palette and background switching, and API range reuse.

## Detailed comparisons

- [Palettes](./palettes.html) shows [朱 (`rf-color-syu`), 琥珀 (`rf-color-kohaku`) and 瑠璃 (`rf-color-ruri`)](../theme/rf-color/README.md#color-design) side by side. Choose one in the option explorer to copy its CSS import path from Setup. Compare both highlighters or select just [highlight.js](./palettes.html?engine=hljs&scheme=light&background=gray) or [Shiki](./palettes.html?engine=shiki&scheme=dark&background=gray). HCL is available only for Shiki here. Try the same colors with the standard background, soft gray, or pure white and black. The gallery starts on gray. The [option explorer](./index.html?case=reading&mode=hljs&palette=kohaku&background=gray) keeps the standard defaults and also supports API output. Edit `build-palettes.js` for the short samples and `provider-samples.js` for the full examples.
  - In [Go](./palettes.html?sample=go&engine=hljs&scheme=light), compare the keyword `if`, the built-in `len`, the type `string` and the function name `firstTitle`. Try [Python](./palettes.html?sample=python&engine=hljs&scheme=dark) and [SQL](./palettes.html?sample=sql&engine=hljs&scheme=light) to see how the same colors work in other grammars.
- Compare the same `em-lines=2-3` on [the three color palettes](./palettes.html?sample=emphasis&background=standard) and [both monochrome themes](./monochrome-highlight-compare.html?sample=emphasis&palette=usuzumi&background=standard). Check the comment and `const` on each background.
- [Monochrome](./monochrome-highlight-compare.html) compares highlight.js and Shiki with either monochrome stylesheet. Try [Japanese comments with a softer tone](./monochrome-highlight-compare.html?sample=comments&palette=usuzumi), [English comments](./monochrome-highlight-compare.html?sample=latin), [JSON keys](./monochrome-highlight-compare.html?sample=json) and [terminal output](./monochrome-highlight-compare.html?sample=shell). Check [line emphasis on a long sample](./index.html?case=reading&v=2&mode=shiki-mono&palette=usuzumi). The gallery is included in `npm run build:example:explorer`.
- [Line notes](./line-notes-sample.html) shows folded leaders, summaries, details, long tokens and independent range brackets. Serve over HTTP for the automatic placement switch. Compare the same short line with and without automatic placement. The 4ch checkbox updates the preview, Markdown and HTML. Use `{wrap wrap-indent=4}` for one fence or `wrapIndent: 4` for all wrapped blocks. Compare the [wrapping options](./index.html?case=wrap&v=1), including a local override of zero. The wide layout requires row subgrids, container queries and typed `attr()`. The `42.5em` threshold follows the wrapper’s font size. Try a 16px base for a 680px threshold and an 18px base for 765px. Rebuild with `npm run build:example:line-notes`.
- [Line emphasis and range notes](./line-notes-sample.html#emphasis) shows a note on 42–43 and a code background on 42–44. Switch to the rule or the number column and inspect the Markdown and HTML. Select **Number column** to compare bold, regular and tinted numbers or a tinted background. Switch to **Narrow column** to see the same notes below the code. The number variations and the option to hide the mark are preview-only. [The next example](./line-notes-sample.html#emphasis-plain) starts the emphasis inside a range without line numbers.
- [Provider matrix](./custom-highlight-provider-matrix.html) compares Shiki color, semantic and role modes and the highlight.js bridge against the corresponding markup. Rebuild with `npm run build:example:custom-highlight`.

## Reading the provider matrix

Open [the comparison page](./custom-highlight-provider-matrix.html) after rebuilding it. The table compares foreground color variables in the rf-color preset. Each language contributes equally to the mean. A dash excludes an unsupported language or an inapplicable comparison, such as highlight.js in the Shiki-only check.

- **Non-whitespace** is the default. It compares the foreground of non-whitespace UTF-16 code units.
- **All characters** includes spaces and line breaks. Shiki can merge whitespace into the next colored span in its default HTML.
- **Shiki · unmerged** compares every position against a second markup render with `mergeWhitespaces: false`. The displayed markup and API payloads retain their usual settings.

An underlined percentage links to a card with differences outside whitespace. Select a dotted token or expand its line entry to inspect the original scope, the assigned role or API scope, and the two colors. Line and column numbers start at one. The controls also work from the keyboard.

Run `npm run test:provider:matrix` to check the generated page against the preset CSS and Shiki tokens. Run `npm run test:provider:role:holdout` for independent samples, including embedded languages, nested expressions and a complete source module. Color agreement measures one theme. The holdout suite also checks specific roles directly.
