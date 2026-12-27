# Renderer Fence examples

Open [index.html](index.html) from a checkout. The pages are pre-rendered and work from disk without installing dependencies. Keep the repository layout intact. The [theme guide](../theme/README.md) covers the stylesheets shipped on npm.

| Open | What to compare |
| --- | --- |
| [Option explorer](index.html) | Markdown, options, HTML and API data for the same example |
| [Color palettes](palettes.html) | 朱, 琥珀 and 瑠璃 side by side with Shiki and highlight.js |
| [Monochrome](monochrome-highlight-compare.html) | 墨一色 and 薄墨, including CJK comments and terminal output |
| [Line notes](line-notes-sample.html) | Right-hand leaders, the narrow list, wrapping, captions and line emphasis |
| [Provider matrix](custom-highlight-provider-matrix.html) | Differences between Markup and API foreground colors by language |

## What to try

In the explorer, press `/` to search for an option, alias or topic in English or Japanese. Press Enter for the first match. Pick a variant, then change the renderer or column width.

- **Line emphasis** — Compare the [code background](index.html?case=emphasis), [number column](index.html?case=emphasis&v=4) and [vertical rule](index.html?case=emphasis&v=5). Try [numbering from 42](index.html?case=numbers&v=1) and [skipping or resetting a number](index.html?case=sequence).
- **Line notes (Preview)** — Compare [comments](index.html?case=notes), [named references](index.html?case=notes&v=1), [numeric definitions](index.html?case=notes&v=2) and [a summary with a detail](index.html?case=notes&v=4). Switch to the 390px column or [force the list below](index.html?case=notes&v=6). Check [an ordinary comment and a blank line](index.html?case=notes&v=5) with **Copy code**.
- **Terminal output** — Compare a [Bash script and a transcript](index.html?case=terminal), then try [terminal features](index.html?case=output) and [notes in plain `samp`, `shell` and `console`](index.html?case=terminal-notes). The `# … [note]` syntax also works without Shiki.
- **Fence attributes** — Open the HTML tab to compare [attributes on `pre`](index.html?case=attributes&tab=html), [the previous placement on `code`](index.html?case=attributes&v=3&tab=html) and [a terminal transcript](index.html?case=attributes&v=4&tab=html). Switch engines to see which classes the highlighter adds.
- **Generated output** — Inspect [inline styles](index.html?case=styles&tab=html), [API line features](index.html?case=strategy), [payload transport](index.html?case=transport) and [provider failure](index.html?case=fallback). [Shiki whitespace](index.html?case=whitespace&tab=payload) shows range counts for the active variant and compact JSON size across all variants, excluding transport wrappers.

**Setup** includes the imports, options and render call for an ES module. Load the CSS separately. **Decision** shows timing field names to keep builds reproducible. **Copy code** reads `textContent`, preserving blank lines and excluding note labels. **Copy link** records the selected view. A local file link points to your checkout.

## Detailed comparisons

- In [line emphasis and range notes](line-notes-sample.html#emphasis), the bracket ends at 43 and the background continues through 44. Switch to **Narrow column** to see the same notes below. The extra number treatments and **Hide mark** are preview controls. [The next example](line-notes-sample.html#emphasis-plain) has no line numbers.
- In [line notes](line-notes-sample.html), change the base size from 16px to 18px. The threshold for side notes moves from 680px to 765px. Try the 4ch checkbox and inspect the Markdown and HTML. Use `{wrap wrap-indent=4}` for one fence or `wrapIndent: 4` for all wrapped blocks. [Compare wrapping options](index.html?case=wrap&v=1), including a local override of zero.
- Compare [color emphasis](palettes.html?sample=emphasis&background=standard) and [monochrome emphasis](monochrome-highlight-compare.html?sample=emphasis&palette=usuzumi&background=standard) on the standard surface. The galleries also offer soft gray and pure white or black. Try [Japanese comments](monochrome-highlight-compare.html?sample=comments&palette=usuzumi), [English comments](monochrome-highlight-compare.html?sample=latin) and [a long TypeScript module](index.html?case=reading&v=2&mode=shiki-mono&palette=usuzumi).
- In [Go with highlight.js](palettes.html?sample=go&engine=hljs&scheme=light), compare `if`, `len`, `string` and `firstTitle`. Check [Python](palettes.html?sample=python&engine=hljs&scheme=dark) and [SQL](palettes.html?sample=sql&engine=hljs&scheme=light) in the same palettes. HCL uses Shiki only.

## Reading the provider matrix

The [matrix](custom-highlight-provider-matrix.html) compares each API mode with the same highlighter’s Markup output. Each supported language has equal weight. A dash marks an unavailable comparison. A matching foreground can still represent different token roles.

- **Non-whitespace** compares foregrounds on non-whitespace UTF-16 code units.
- **All characters** includes line breaks and spaces. Shiki can merge whitespace into the next colored span.
- **Shiki · unmerged** compares all positions with another Markup render using `mergeWhitespaces: false`. The displayed samples retain their usual settings.

Select an underlined percentage to find a difference outside whitespace. Select a dotted token to see its scope, role and colors. Line and column numbers start at one.

## Rebuilding

Run these commands from the repository root after installing the development dependencies.

```sh
npm run build:example
npm run test:example
npm run test:provider:matrix
```

- [src/](src/) contains the Node build scripts and sample inputs. Edit [recipes.js](src/recipes.js) for options, [build-explorer.js](src/build-explorer.js) for setup, [build-palettes.js](src/build-palettes.js) for short samples and [provider-samples.js](src/provider-samples.js) for full language samples. [build-shiki.js](src/build-shiki.js) lifts the tokenizer time limit only for the trusted build inputs.
- [assets/](assets/) contains the browser CSS and scripts. `npm run build:example:explorer` generates `assets/explorer-data.js`, `assets/appearance.css` and both galleries. `npm run test:example` rebuilds those four outputs in memory and checks them against the checkout.
- To rebuild one comparison, run `npm run build:example:line-notes` for [line notes](src/build-line-notes-sample.js) or `npm run build:example:custom-highlight` for the [matrix](src/build-custom-highlight-compare.js). The matrix audit checks the embedded colors and tokens. Use `npm run test:provider:role:holdout` for independent samples.
- [index.html](index.html) is hand-written. [line-number-sample.html](line-number-sample.html) and [samp-sample.html](samp-sample.html) redirect old bookmarks to the explorer.

## Browser checks

Serve the **repository root** over HTTP. With Python 3, run `python -m http.server 8000 --bind 127.0.0.1` at the root and open `http://127.0.0.1:8000/example/`.

Use [the explorer](index.html) to exercise the package runtime or [line notes](line-notes-sample.html) to test automatic placement of tall notes. Direct file previews use [a small helper](assets/pre-highlight.js) for the CSS Custom Highlight API and CSS alone for note layout. The examples stay outside the npm package.

For layout and runtime tests, open [the explorer test](../test/example-browser.test.html), [line notes test](../test/line-notes-browser.test.html) and [Custom Highlight API test](../test/custom-highlight/runtime-browser.test.html) over HTTP. Each page should report **Passed**.
