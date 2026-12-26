import { comparisonNav } from './comparison-nav.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'node:url'
import mdit from 'markdown-it'
import mditAttrs from '@peaceroad/markdown-it-attrs'
import highlightjs from 'highlight.js'
import { createExampleHighlighter } from './build-shiki.js'
import { prewarmShikiHighlighter } from '../test/custom-highlight/shiki-prewarm.js'
import { samples } from './provider-samples.js'
import { compareColors, readMarkup, readPayload, readPresetColors } from './provider-parity.js'

import mditRendererFence, { renderCustomHighlightPayloadScript } from '@peaceroad/markdown-it-renderer-fence'
import {
  createRfColorHighlightjsCustomHighlightOptions,
  createRfColorShikiCustomHighlightOptions,
  createRfColorShikiRoleCustomHighlightOptions,
  rfColorShikiTheme,
  rfColorShikiThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const baseDir = fileURLToPath(new URL('.', import.meta.url))

const langs = samples.map((item) => item.lang)
const shikiHighlighter = await createExampleHighlighter({
  themes: [rfColorShikiTheme],
  langs,
})

// Warm each grammar before capturing the markup used as the color reference.
prewarmShikiHighlighter(shikiHighlighter, samples, rfColorShikiThemeName)

const readCssWithImports = (filePath, seen = new Set()) => {
  const normalizedPath = path.resolve(filePath)
  if (seen.has(normalizedPath)) return ''
  seen.add(normalizedPath)
  const css = fs.readFileSync(normalizedPath, 'utf-8')
  return css.replace(/@import\s+["']([^"']+)["'];/g, (_match, importPath) => {
    const nextPath = path.resolve(path.dirname(normalizedPath), importPath)
    return readCssWithImports(nextPath, seen)
  })
}

const exampleThemeCssPath = path.join(baseDir, '..', 'theme', 'rf-color', 'index.css')
const exampleThemeCss = readCssWithImports(exampleThemeCssPath)

const preset = readPresetColors(exampleThemeCss)

const createMd = (customHighlightOptions) => mdit({ html: true, langPrefix: 'language-' })
  .use(mditAttrs)
  .use(mditRendererFence, {
    highlightRenderer: 'api',
    customHighlight: customHighlightOptions,
  })

const createMarkupMdShikiInside = (options = {}) => mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => shikiHighlighter.codeToHtml(code, {
    lang: lang || 'text',
    theme: rfColorShikiThemeName,
    structure: 'inline',
    ...options,
  }).replace(/<br\s*\/?>/g, '\n'),
})
  .use(mditRendererFence)
  .use(mditAttrs)

const markupShiki = createMarkupMdShikiInside()
// Only this extra reference disables merging. Keep the displayed markup at Shiki defaults.
const unmergedShiki = createMarkupMdShikiInside({ mergeWhitespaces: false })
const markupHljs = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    const language = highlightjs.getLanguage(lang) ? lang : 'plaintext'
    return `<span class="hljs">${highlightjs.highlight(code, { language }).value}</span>`
  },
})
  .use(mditRendererFence)
  .use(mditAttrs)

const shikiOptions = { highlighter: shikiHighlighter }
const apiVariants = [
  {
    id: 'shiki-color',
    label: 'Shiki/color',
    note: 'The payload carries a style for each color.',
    options: createRfColorShikiCustomHighlightOptions({ ...shikiOptions, shikiScopeMode: 'color' }),
  },
  {
    id: 'shiki-semantic',
    label: 'Shiki/semantic',
    note: 'The payload pairs grammar scopes with styles.',
    options: createRfColorShikiCustomHighlightOptions({ ...shikiOptions, shikiScopeMode: 'semantic' }),
  },
  {
    id: 'shiki-role',
    label: 'Shiki/role',
    note: 'The preset CSS assigns colors to language-independent roles.',
    options: createRfColorShikiRoleCustomHighlightOptions(shikiOptions),
  },
  {
    id: 'hljs',
    label: 'highlight.js',
    note: 'The preset CSS assigns colors to highlight.js scopes.',
    options: createRfColorHighlightjsCustomHighlightOptions({ hljs: highlightjs }),
  },
]

const payloadMap = {}
const renderApi = (lang, markdown, variant) => {
  const idPrefix = `ex-${lang}-sample-${variant.id}-`
  const env = {}
  const html = createMd({ ...variant.options, idPrefix }).render(markdown, env).trim()
  const payload = env.rendererFenceCustomHighlights?.[idPrefix + '1']
  if (!payload) throw new Error(`Missing payload for ${idPrefix}`)
  payloadMap[idPrefix + '1'] = payload
  return { html, payload }
}

const { escapeHtml } = markupShiki.utils
const percent = (ratio) => ratio === null ? '—' : (ratio * 100).toFixed(2) + '%'

// A themed token may contain several TextMate scopes, e.g. a property and
// the trailing space. Keep each explanation's exact span for the inspector.
const sourceScopes = ({ code, lang }) => {
  const { tokens } = shikiHighlighter.codeToTokens(code, {
    lang, theme: rfColorShikiThemeName, includeExplanation: 'scopeName',
  })
  const scopes = new Array(code.length)
  for (const line of tokens) {
    for (const token of line) {
      let start = token.offset
      for (const part of token.explanation) {
        const end = start + part.content.length
        scopes.fill(part.scopes.at(-1)?.scopeName || '', start, end)
        start = end
      }
    }
  }
  return scopes
}

const renderDifferences = (id, offsets, reference, candidate, originalScopes) => {
  const { text, colors } = reference
  const groups = []
  for (const i of offsets) {
    const last = groups.at(-1)
    if (last?.end === i && originalScopes[i] === originalScopes[i - 1] &&
        candidate.scopes[i] === candidate.scopes[i - 1] && colors[i] === colors[i - 1]) {
      last.end++
    } else {
      groups.push({ start: i, end: i + 1 })
    }
  }
  const swatch = color => `<span class="swatch" style="background-color:${escapeHtml(color)}"></span>${escapeHtml(color)}`
  return groups.map(({ start, end }) => {
    const line = text.slice(0, start).split('\n').length
    const column = start - text.lastIndexOf('\n', start - 1)
    const scope = candidate.scopes[start]
    const role = scope.startsWith('hl-shiki-role-')
    return `<details class="difference" id="${id}-${start}" data-start="${start}" data-end="${end}">
    <summary>Line ${line}, column ${column} · <code>${escapeHtml(text.slice(start, end))}</code></summary>
    <dl>
      <dt>Source scope</dt><dd>${escapeHtml(originalScopes[start] || 'Plain text')}</dd>
      <dt>${role ? 'Role' : 'API scope'}</dt><dd>${escapeHtml(role ? scope.slice('hl-shiki-role-'.length) : scope || 'Plain text')}</dd>
      <dt>Markup</dt><dd>${swatch(colors[start])}</dd>
      <dt>API</dt><dd>${swatch(candidate.colors[start])}</dd>
    </dl>
  </details>`
  }).join('\n')
}

const referenceCard = (title, html) => `<article class="variant-card variant-card--markup">
  <h3>Markup / ${title}</h3>
  <p>Reference colors from the rendered spans.</p>
  ${html}
</article>`

const rows = samples.map(sample => {
  const { lang, title, code } = sample
  const markdown = `~~~${lang}\n${code}~~~\n`
  const shikiHtml = markupShiki.render(markdown).trim()
  const hljsHtml = markupHljs.render(markdown).trim()
  const shiki = readMarkup(shikiHtml, preset)
  const unmerged = readMarkup(unmergedShiki.render(markdown), preset)
  const hljs = readMarkup(hljsHtml, preset)
  if (shiki.text !== code || hljs.text !== code) throw new Error(`Markup changed ${lang} source`)
  const metrics = {}
  const cards = [referenceCard('shiki-inside', shikiHtml)]
  let scopes
  for (const variant of apiVariants) {
    const { id, label, note } = variant
    const isHljs = id === 'hljs'
    if (isHljs) cards.push(referenceCard('highlight.js', hljsHtml))
    const { html, payload } = renderApi(lang, markdown, variant)
    const supported = !isHljs || highlightjs.getLanguage(lang)
    if (supported && !payload.ranges.length) throw new Error(`Missing highlights for ${lang}/${id}`)
    const reference = isHljs ? hljs : shiki
    const candidate = readPayload(payload, preset.api)
    const metric = supported
      ? compareColors(reference, candidate, isHljs ? null : unmerged)
      : null
    metrics[id] = metric
    const cardId = `${lang}-${id}`
    let details = ''
    if (metric?.offsets.length) {
      if (!isHljs) scopes ??= sourceScopes(sample)
      details = renderDifferences(cardId, metric.offsets, reference, candidate, isHljs ? hljs.scopes : scopes)
    }
    const scores = metric
      ? `<strong>${percent(metric.nonWhitespace)} non-whitespace</strong> · ${percent(metric.all)} all${isHljs ? '' : ` · ${percent(metric.unmerged)} unmerged`}`
      : 'Plain text fallback · no grammar'
    cards.push(`<article class="variant-card variant-card--api" id="${cardId}">
  <h3>API / ${label}</h3>
  <p>${note}</p>
  <p class="parity-note">${scores}</p>
  ${html}${details ? '\n  ' + details : ''}
</article>`)
  }
  const section = `<section class="lang-section" id="${lang}">
  <h2>${title} <a class="back" href="#results">Back to results ↑</a></h2>
  <div class="variant-grid">
${cards.join('\n')}
  </div>
</section>`
  return { lang, title, metrics, section }
})
shikiHighlighter.dispose()

const measures = ['nonWhitespace', 'all', 'unmerged']
const mean = (id, key) => {
  const values = rows.map(row => row.metrics[id]?.[key]).filter(Number.isFinite)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}
const metricCell = (variant, row) => {
  const { id } = variant
  const metric = row?.metrics[id]
  const values = measures.map(key => {
    const value = row ? metric?.[key] ?? null : mean(id, key)
    return `<span class="${key}">${percent(value)}</span>`
  }).join('')
  const diff = metric?.offsets.length
  return diff
    ? `<td><a class="diff-link" href="#${row.lang}-${id}" title="Inspect ${diff} differing non-whitespace characters">${values}</a></td>`
    : `<td>${values}</td>`
}
const parityTableHtml = `<div class="parity-table-wrap">
  <table class="parity-table">
    <thead><tr><th scope="col">Language</th>${apiVariants.map(v => `<th scope="col">${v.label}</th>`).join('')}</tr></thead>
    <tbody>
      <tr class="mean"><th scope="row">Mean</th>${apiVariants.map(v => metricCell(v)).join('')}</tr>
      ${rows.map(row => `<tr><th scope="row"><a href="#${row.lang}">${row.title}</a></th>${apiVariants.map(v => metricCell(v, row)).join('')}</tr>`).join('\n      ')}
    </tbody>
  </table>
</div>`

const payloadScript = renderCustomHighlightPayloadScript({ rendererFenceCustomHighlights: payloadMap }, 'pre-highlight-data')

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Custom Highlight API Provider Matrix</title>
  <style>
${exampleThemeCss}

    :root { color-scheme: light dark; --ink: light-dark(#172533, #e5edf2); --muted: light-dark(#475866, #cddbe5); --paper: light-dark(#fff, #172129); --rule: light-dark(#d6e0e5, #35454e); --accent: light-dark(#005a51, #8af1e0); --tint: light-dark(#e6f4f0, #183833); --diff: light-dark(#913800, #ffd199); }
    * { box-sizing: border-box; }
    body { margin: 0 auto; max-width: 1600px; padding: clamp(14px, 3vw, 44px); color: var(--ink); background: light-dark(#f6f8f9, #10181e); font: 15px/1.5 system-ui, sans-serif; }
    h1, h2, h3, p { margin: 0 0 8px; }
    h1 { font-size: clamp(24px, 3vw, 36px); letter-spacing: -.035em; }
    h2 { display: flex; justify-content: space-between; align-items: baseline; margin-top: 2rem; font-size: 22px; }
    h3 { font-size: 16px; }
    p { color: var(--muted); }
    a { color: var(--accent); text-underline-offset: 3px; }
    a:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .back, #runtime-status { font-size: 13px; font-weight: 500; }
    #results { margin-block: 1.25rem; }
    fieldset { display: flex; gap: .5rem; flex-wrap: wrap; padding: 0; margin: 0; border: none; }
    legend { padding: 0; margin-bottom: .5rem; font-size: 17px; font-weight: 650; }
    label { display: flex; align-items: center; gap: .35rem; cursor: pointer; padding: .4em .8em; border: 1px solid var(--rule); border-radius: 7px; background: var(--paper); font-weight: 550; }
    label:has(input:checked) { color: var(--accent); border-color: currentColor; background: var(--tint); }
    input { margin: 0; accent-color: var(--accent); }
    #results p { margin-block: .75rem; font-size: 14px; }
    .all, .unmerged, #results:has(#all:checked, #unmerged:checked) .nonWhitespace { display: none; }
    #results:has(#all:checked) .all, #results:has(#unmerged:checked) .unmerged { display: inline; }
    .parity-table-wrap { overflow: auto; border: 1px solid var(--rule); border-radius: 10px; }
    .parity-table { width: 100%; border-spacing: 0; background: var(--paper); font-size: 14px; font-variant-numeric: tabular-nums; }
    th, td { text-align: right; padding: 6px 16px; white-space: nowrap; }
    th:first-child { text-align: left; position: sticky; left: 0; background: var(--paper); }
    tbody :is(th, td) { border-top: 1px solid var(--rule); }
    .mean > :is(th, td) { font-weight: 700; background: var(--tint); color: var(--accent); }
    tbody th a { text-decoration: none; }
    tbody th a:hover { text-decoration: underline; }
    .diff-link { font-weight: 650; color: var(--diff); }
    .variant-grid { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .variant-card { background: var(--paper); border: 1px solid var(--rule); border-radius: 10px; padding: 16px; scroll-margin-top: 1rem; min-width: 0; }
    .variant-card:target { outline: 2px solid var(--diff); }
    .variant-card p { font-size: 13px; }
    .parity-note strong { color: var(--accent); }
    .variant-card pre { padding: 12px; overflow: auto; font-size: 13px; }
    .variant-card pre a { color: inherit; text-decoration: none; border-bottom: 2px dotted var(--diff); }
    .difference { border-top: 1px solid var(--rule); padding-top: .5rem; margin-top: .5rem; font-size: 14px; }
    summary { cursor: pointer; color: var(--diff); font-weight: 600; }
    dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .4rem 1rem; margin-bottom: 0; }
    dt { color: var(--muted); }
    dd { margin: 0; overflow-wrap: anywhere; font: 13px/1.55 ui-monospace, monospace; }
    .swatch { display: inline-block; inline-size: .85em; block-size: .85em; margin-right: .5em; border-radius: 50%; }
    @media (max-width: 860px) {
      .variant-grid { grid-template-columns: minmax(0, 1fr); }
      th, td { padding: 6px 10px; }
      .parity-table { font-size: 13px; }
    }
  </style>
<link rel="stylesheet" href="./comparison-nav.css">
</head>
<body>
${comparisonNav('matrix')}
  <h1>Custom Highlight API Provider Matrix</h1>
  <p>Compare foreground colors from the rf-color preset across ${rows.length} languages. Each API column uses its own highlighter’s markup as the reference.</p>
  <div id="results">
    <fieldset>
      <legend>Color match</legend>
      <label><input type="radio" name="metric" id="visible" checked> Non-whitespace</label>
      <label><input type="radio" name="metric" id="all"> All characters</label>
      <label><input type="radio" name="metric" id="unmerged"> Shiki · unmerged</label>
    </fieldset>
    <p><span class="nonWhitespace">Compare the color of each non-whitespace character. A role can be meaningful even when its color differs.</span>
    <span class="all">Includes spaces and line breaks. Shiki’s default markup can give spaces the color of the next token.</span>
    <span class="unmerged">Check all characters against a second Shiki render with <code>mergeWhitespaces: false</code>. The samples below retain the default markup.</span>
    Each supported language has equal weight. A dash means the comparison is unavailable.</p>
    ${parityTableHtml}
    <p>Select an underlined percentage to find differences outside whitespace. Select a dotted token to see its scope and colors. Columns count UTF-16 code units.</p>
  </div>
  <p id="runtime-status"></p>
${rows.map(row => row.section).join('\n\n')}
${payloadScript}
  <script src="./pre-highlight.js"></script>
  <script>
    // Add links before creating live highlight ranges. Start at the end so
    // offsets into the first text node remain valid for earlier differences.
    for (const detail of Array.from(document.querySelectorAll('.difference')).reverse()) {
      const text = detail.closest('article').querySelector('pre > code').firstChild
      const range = document.createRange()
      range.setStart(text, Number(detail.dataset.start))
      range.setEnd(text, Number(detail.dataset.end))
      const link = document.createElement('a')
      link.href = '#' + detail.id
      link.title = 'Inspect scope and colors'
      link.addEventListener('click', event => {
        event.preventDefault()
        detail.open = true
        detail.querySelector('summary').focus()
      })
      range.surroundContents(link)
    }
    window.applyPreHighlights({ useScopeStyles: true, dataScriptId: 'pre-highlight-data', statusId: 'runtime-status' })
  </script>
</body>
</html>
`

const htmlPath = path.join(baseDir, 'custom-highlight-provider-matrix.html')
fs.writeFileSync(htmlPath, html)

const runtimeSrc = path.join(baseDir, '..', 'test', 'custom-highlight', 'pre-highlight.js')
const runtimeDest = path.join(baseDir, 'pre-highlight.js')
fs.copyFileSync(runtimeSrc, runtimeDest)

console.log('Generated custom-highlight-provider-matrix.html')
console.log('Copied pre-highlight.js')
