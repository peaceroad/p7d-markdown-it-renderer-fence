const pages = [
  ['examples', 'index.html', 'Examples'],
  ['palettes', 'palettes.html', 'Palettes'],
  ['themes', 'monochrome-highlight-compare.html', 'Monochrome'],
  ['matrix', 'custom-highlight-provider-matrix.html', 'Provider matrix'],
  ['notes', 'line-notes-sample.html', 'Line notes'],
]

export const comparisonNav = current => `<nav class="comparison-nav" aria-label="Renderer Fence">
  <a class="home" href="./index.html">Renderer Fence</a>
  ${pages.map(([key, href, label]) =>
    `<a href="./${href}"${key === current ? ' aria-current="page"' : ''}>${label}</a>`).join('\n  ')}
</nav>`
