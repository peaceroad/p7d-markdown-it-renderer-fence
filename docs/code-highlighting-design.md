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

## 3. Markup Mode

Markup mode is the default and should remain the recommended path for most users.

In markup mode:

1. the plugin normalizes fence attrs and language classes
2. the plugin calls `md.options.highlight(content, lang, langAttrs)`, matching markdown-it's fence callback shape
3. the highlighter may return escaped/tokenized code contents or a highlighter-owned `<pre><code>...</code>` wrapper
4. the plugin merges safe wrapper attrs when possible
5. line features are applied only when the output can be line-split safely

Design rules:

- Keep `md.options.highlight` as the highlighter boundary.
- Do not require a package-specific highlighter helper for normal markup mode.
- Treat `<samp>` as an output semantics decision, not as a syntax language. Use `sampLang` for site-wide terminal defaults and `{samp}` / `{code}` for per-fence overrides.
- If `useHighlightPre` passes through highlighter-owned `<pre><code>`, structural line features must be skipped.
- If the highlighted logical line count differs from the source logical line count, line-number controls, comment marks, and line notes must be skipped rather than mapped incorrectly.
- Attribute parsing should be conservative; unusual highlighter wrapper HTML should fall back safely.

Markup mode is the right choice when the output needs to work in static environments or when the host page already has highlighter CSS.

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

- a page wants text content to remain clean and span-free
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
- `role`: map Shiki scopes and token text to stable rf-basic role buckets

`role` mode is a CSS-managed role adapter, not a full replacement for Shiki's token taxonomy.
It should be judged by practical visual role parity, not by one-to-one upstream scope identity.

### highlight.js Provider

The highlight.js provider converts highlight.js output into API payload ranges.
It is a compatibility bridge for users who want API mode while using highlight.js.
HTML-string results are scanned conservatively with exact tag-name matching and decoded-text offsets; the bridge is not a general-purpose HTML parser.

If normal highlight.js HTML is enough, prefer markup mode.
That keeps highlight.js in its usual ownership model: markup classes plus CSS.

### Custom Provider

The custom provider is an escape hatch for precomputed ranges or application-specific highlighters.
It must still follow the same payload invariants: valid range bounds, valid scope indexes, and safe sanitized scope names.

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

The target is high practical parity, not 100% identical Shiki output for every token.
For the curated matrix samples, it is reasonable to keep each language around 98% or better non-whitespace parity when the correction is role-level and easy to explain.
The holdout regression gate can stay more conservative than that target: it should catch broad regressions with an average non-whitespace floor plus a minimum-language floor, because some grammars expose coarse or theme-specific scopes.
Forcing 100% everywhere would likely require cloning theme-specific and grammar-specific behavior, which would make the plugin heavier and more brittle.

## 7. Theme Policy

The optional preset theme is a convenience layer, not an implicit dependency.

Exports:

- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-number.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-notes.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css`

The theme should cover:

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
- Theme-neutral structural line CSS should have one package-owned source of truth and be imported by complete presets; examples may wrap those public files but must not become the implementation source.
- An internal shared CSS source under `theme/_shared/` is acceptable when public theme files
  import it and package dry-runs verify it is shipped. Consumers should import public theme
  paths such as `theme/rf-basic/base.css`, not private shared files.
- Header comments should identify the package/theme and license briefly; deeper rationale belongs in docs.

The theme JS helper is a render-side helper for provider options and Shiki theme data.
It does not replace the browser runtime apply step for API mode.

## 8. Line Features and Copy Semantics

Line features must preserve safe mapping from source lines to rendered lines.

Important behavior:

- `line-notes` / `notes` are immediate sidecar fences.
- Sidecar notes render outside `<code>` / `<samp>` to keep copied code cleaner.
- Malformed sidecar fences fail closed and remain literal code blocks.
- Line features are skipped when highlighter output line counts do not match source line counts.
- `useHighlightPre` passthrough disables structural line splitting by design.
- `comment-mark` should avoid extra scans unless the feature is enabled and line splitting is safe.

This conservative behavior is better than visually plausible but semantically wrong annotations.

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
- concrete preset theme imports and color rationale: [rf-basic Theme README](../theme/rf-basic/README.md)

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
npm run test:provider:matrix
npm test
```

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

## 12. Future Direction

The best long-term direction is:

1. keep markup mode simple and stable
2. keep API mode explicit about runtime responsibilities
3. make the optional theme good enough to stand beside common Shiki/highlight.js themes for rf-basic use cases
4. improve Shiki role parity through measured, role-level rules rather than unbounded keyword growth
5. maintain provider contract tests and holdout fixtures as the source of truth for practical compatibility

Large algorithm rewrites are justified only when they simplify these responsibilities or clearly improve correctness/performance across realistic documents.
If a change mostly chases a matrix percentage by adding brittle language-specific exceptions, it should stay out of the default implementation.
