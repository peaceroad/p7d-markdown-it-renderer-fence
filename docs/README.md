# Documentation

This directory contains the long-form documentation for
`@peaceroad/markdown-it-renderer-fence`.

The top-level [README](../README.md) is intentionally a quick-start and API
surface overview. Keep details here unless they are needed for first use.

## Files

- [Code Highlighting Design](code-highlighting-design.md)
  - mode selection
  - renderer/provider/runtime/theme responsibility boundaries
  - Shiki role-mode policy
  - theme packaging policy
  - line-feature and performance trade-offs
- [Custom Highlight Styling Guide](custom-highlight-styling-guide.md)
  - API-mode color sources
  - recommended Shiki/highlight.js profiles
  - runtime apply and light/dark behavior
  - preset CSS usage

Theme-specific documentation lives next to each packaged theme:

- [rf-basic Theme](../theme/rf-basic/README.md)
- [rf-monochrome Theme](../theme/rf-monochrome/README.md)

Repository examples are described in [example/README.md](../example/README.md).

## Documentation ownership

- Put runnable first-use snippets in the top-level README.
- Put operational API-mode guidance in the styling guide.
- Put durable design policy and maintenance trade-offs in the design document.
- Put palette/file-role details in each theme README.
- Keep generated example pages under `example/`; do not treat them as package
  implementation dependencies.
