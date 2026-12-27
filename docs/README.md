# Documentation

This directory contains the long-form documentation for
`@peaceroad/markdown-it-renderer-fence`.

The top-level [README](../README.md) is intentionally a quick-start and API
surface overview. Keep details here unless they are needed for first use.

## Files

- [Code Highlighting Design](code-highlighting-design.md)
  - mode selection
  - [resolving `code` or `samp` before rendering](code-highlighting-design.md#resolving-a-fence-tag-before-rendering)
  - renderer/provider/runtime/theme responsibility boundaries
  - Shiki role-mode policy
  - theme packaging policy
  - line-feature and performance trade-offs
- [Why Line Notes Use CSS Grid](line-note-layout.md)
  - the move from CSS Anchor Positioning to shared rows
  - wrapping, independent brackets and spacing around tall notes
- [Custom Highlight Styling Guide](custom-highlight-styling-guide.md)
  - API-mode color sources
  - recommended Shiki/highlight.js profiles
  - runtime apply and light/dark behavior
  - preset CSS usage

Start with the [theme guide](../theme/README.md) to choose a stylesheet, use a standalone layout or understand the [placement of line notes](../theme/README.md#line-notes-preview). Each family has its own setup and design notes.

- [rf-color Theme](../theme/rf-color/README.md)
- [rf-monochrome Theme](../theme/rf-monochrome/README.md)

Repository examples are described in [example/README.md](../example/README.md).

## Documentation ownership

- Put runnable first-use snippets in the top-level README.
- Put operational API-mode guidance in the styling guide.
- Put durable design policy and maintenance trade-offs in the design document.
- Keep preset selection and shared layout guidance in the theme guide. Put palette and file details in each family README.
- Keep examples in `example/` and the package independent of them.
