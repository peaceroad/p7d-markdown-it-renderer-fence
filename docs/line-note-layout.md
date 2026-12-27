# Why line notes use CSS Grid

A reader should be able to follow a line of code to its note even after the code wraps or the font changes. The difficult case is two consecutive lines with notes, especially when the first note needs more space than its code.

## What changed from CSS Anchor Positioning

Here is the case in the [current syntax](../README.md#line-notes-preview) with `lineNoteComments: true`. Lines 42 and 43 each have a note.

~~~md
```js {start=41}
const raw = read(file)
const book = parseBook(raw) // Read the record and normalize the author names before sorting. [note]
const title = book.title    // Use the display title. [note]
```
~~~

The first implementation gave each target an `anchor-name` and placed its note with `position-anchor`, `anchor(top)` and `anchor(right)`. This put a short note neatly beside its target. Each note was absolutely positioned. If one grew taller, the next stayed at its own anchor. [CSS Anchor Positioning](https://www.w3.org/TR/css-anchor-position-1/) and [CSS Positioned Layout](https://www.w3.org/TR/css-position-3/#abspos-layout) describe this behavior.

The renderer counted explicit lines in each note to predict collisions and reserve space below the block. Both notes above count as one line. Under the old layout, a first note that wrapped onto three lines could cover the note beside line 43. Only the browser knows the final column width and font metrics.

In `be5147f` we replaced this estimate with shared grid rows. The browser can now account for both pieces of text when laying out the next row. [CSS Grid Level 2](https://www.w3.org/TR/css-grid-2/#subgrids) defines how subgrid items contribute to the size of their parent tracks.

## One list, two layouts

The [renderer](../src/fence/render-line-notes.js) emits a `pre` followed by one ordered list. A reference links to its note and the note links back. The code stays selectable and `textContent` excludes note text and markers.

- **Below the block.** The list is the default. It also handles overlapping numeric ranges, an explicit `{notes=below}` and browsers missing the CSS required for side notes.
- **Beside the code.** A container query checks the local width at `42.5em`. The code and list share rows through `subgrid`. Typed `attr()` reads the row assignments from the HTML. The renderer supplies logical positions and leaves pixel measurements to the browser.

For a single line, the reference follows the last wrapped character. Its pseudo-elements draw the dot and leader. For a range, the [layout planner](../src/fence/line-note-layout.js) groups the whole range into one outer row. A grid inside that row fits the bracket to the longest line in that range. A long line elsewhere in the block leaves the bracket in place.

When emphasis covers part of a range, a column subgrid lets the background extend to the end of the leader without changing where the code wraps. Making the range a separate size container would [isolate its counter increments](https://www.w3.org/TR/css-contain-2/#containment-style) from later lines.

## When a note is taller than its code

Suppose the note for line 42 wraps onto three lines while its code fits on one. The shared row grows to three lines. The code and the note align at the bottom, so the two extra lines of space appear **between lines 41 and 42**. Line 43 still follows line 42 at the usual distance. The notes stay separate.

- For a long explanation, put a short summary before `[note:name]` and the detail in the following `notes` fence. Only the summary needs to fit beside the code.
- For a dense listing, use `{notes=below}` to preserve the spacing of the code at every width.
- For automatic placement, [`observeLineNotes`](../src/entry/line-notes-runtime.js) compares each visible side note or summary with its own target after layout. If any is too tall, it moves the entire list below that block. It rechecks on width changes and font loads. The same DOM nodes, links and highlight ranges survive the switch.

See the [sizing and runtime options](../README.md#layout), the [layout CSS](../theme/line-notes.css) and the [HTML and copy contract](code-highlighting-design.md#8-line-features-and-copy-semantics).
