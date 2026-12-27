# Code and terminal themes

Choose one stylesheet for fenced code and terminal output. All five include line numbers, emphasis, wrapping and [line notes](#line-notes-preview). The renderer leaves stylesheet loading to the host page.

The palettes are still experimental. Future releases may include small adjustments to syntax colors, comment tones and backgrounds to improve contrast and readability.

| Preset | Package filename | Renderer | What to look for |
| --- | --- | --- | --- |
| 朱 · Syu | [`rf-color-syu.css`](rf-color-syu.css) | Markup and API | Vermilion keywords, ochre numbers |
| 琥珀 · Kohaku | [`rf-color-kohaku.css`](rf-color-kohaku.css) | Markup and API | Amber keywords, berry numbers |
| 瑠璃 · Ruri | [`rf-color-ruri.css`](rf-color-ruri.css) | Markup and API | Blue keywords, orange numbers, red-violet function names |
| 墨一色 | [`rf-monochrome.css`](rf-monochrome/index.css) | Markup | One ink, with weight and italics for structure |
| 薄墨 · Usuzumi | [`rf-monochrome-usuzumi.css`](rf-monochrome-usuzumi.css) | Markup | Softer comments on screen, one ink in print and terminal output |

## Load a preset

With a CSS bundler that resolves npm packages, replace the filename in this import to switch presets.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css";
```

For a plain HTML page, link to the file in the table and keep its relative imports intact. The package maps `theme/rf-monochrome.css` to [`rf-monochrome/index.css`](rf-monochrome/index.css).

- **Markup with highlight.js** uses the classes in the highlighted HTML. The complete stylesheets include the class rules.
- **Markup with Shiki** uses [`rfColorShikiTheme`](rf-color/README.md#markup-mode) for all three colors or [`rfMonochromeShikiTheme`](rf-monochrome/README.md#shiki-markup) for either monochrome preset. Register the matching theme with Shiki.
- **Custom Highlight API** uses the [color provider helpers](rf-color/README.md#custom-highlight-api-mode) and the [browser runtime](../docs/custom-highlight-styling-guide.md). With CSS-managed roles, changing palettes reuses the same ranges. Monochrome relies on font weight and italics in Markup.

To adjust one section, see [color and background overrides](rf-color/README.md#per-section-colors-and-backgrounds) or [monochrome comments and backgrounds](rf-monochrome/README.md#comment-tone-and-background).

## Use your own colors

If the site already styles code blocks, import just the layouts you need. A complete preset already includes both.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/line-number.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/line-notes.css";
```

[`line-number.css`](line-number.css) handles counters and the gutter. [`line-notes.css`](line-notes.css) handles references, the list and leaders. For the built-in block surface and [line emphasis](../README.md#line-emphasis) with just one highlighter, start with the family’s `base.css` and add its provider stylesheet. See the [color](rf-color/README.md#file-roles) and [monochrome](rf-monochrome/README.md#file-roles) file guides.

## Line notes (Preview)

The renderer emits a single ordered list after the code block. [The layout CSS](line-notes.css) positions the same notes beside the code when space permits.

- `@container rf-line-notes (min-width: 42.5em)` checks the wrapper’s width. The threshold is 680px at a local base of 16px and 765px at 18px.
- CSS Grid and `subgrid` let each note share the height of its code, including wrapped lines. The rule `grid-row: attr(data-pre-row type(<integer>))` takes the row from the note’s HTML. Each range occupies one shared row.
- `::before` and `::after` on the reference link draw a dot and leader after the final character, or a bracket and leader fitted to that range. Each bracket follows the longest line in its own range.

Set `--line-note-column-width` for the note column, `--line-note-inline-gap` for the space beside the code, `--line-note-border-color` for the stroke and `--line-note-label-color` for the marker. A per-note `width` caps the text within its column.

Narrow columns, unsupported layouts, overlapping ranges and `{notes=below}` keep the list below the code. If a tall note would stretch a row, the optional [`observeLineNotes` helper](../README.md#layout) can move the whole list below. See [why the layout uses CSS Grid](../docs/line-note-layout.md) for the trade-offs.
