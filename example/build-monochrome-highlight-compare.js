import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import hljs from 'highlight.js'
import MarkdownIt from 'markdown-it'
import { createHighlighter } from 'shiki'

import rendererFenceMarkup from '@peaceroad/markdown-it-renderer-fence/markup-highlight'
import {
  rfBasicShikiTheme,
  rfBasicShikiThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
import {
  rfMonochromeShikiTheme,
  rfMonochromeShikiThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')

const readCssWithImports = (relativePath, seen = new Set()) => {
  const filePath = path.resolve(repoRoot, relativePath)
  if (seen.has(filePath)) return ''
  seen.add(filePath)
  const css = fs.readFileSync(filePath, 'utf8')
  return css.replace(/@import\s+["']([^"']+)["'];/g, (_match, importPath) => {
    const nextPath = path.relative(repoRoot, path.resolve(path.dirname(filePath), importPath))
    return readCssWithImports(nextPath, seen)
  })
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

const scopeCss = (css, scope) => {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (match, selectorText, body) => {
    const trimmed = selectorText.trim()
    if (!trimmed || trimmed.startsWith('@')) return match
    const scopedSelector = trimmed
      .split(',')
      .map((selector) => {
        const normalizedSelector = selector.trim()
        if (normalizedSelector === ':root') return scope
        if (normalizedSelector.startsWith(':root ')) {
          return `${scope}${normalizedSelector.slice(5)}`
        }
        return `${scope} ${normalizedSelector}`
      })
      .join(',\n')
    return `${scopedSelector} {${body}}`
  })
}

const javascriptMarkdown = `~~~javascript {wrap}
#!/usr/bin/env node
class Book {
  /**
   * @param {string} title - book title
   * @param {number} pages - page count
   */
  constructor(title, pages = 120) {
    this.title = title
    this.pages = pages
  }

  label() {
    const unit = this.pages === 1 ? "page" : "pages"
    return \`\${this.title} · \${this.pages} \${unit}\`
  }
}

const book = new Book("The Night Train")
if (/train|rail/i.test(book.title)) console.log(book.label())
~~~
`

const japaneseMarkdown = `~~~javascript {wrap start=1 em-lines=2-3 comment-mark="//"}
function formatPrice(value) {
  // 消費税を含めて円単位に丸める
  const total = Math.round(value * 1.1)
  return total + "円"
}
~~~
`

const shellMarkdown = `~~~shell {wrap}
$ node reading-list.js
The Night Train · 120 pages
$ if [ -f notes.txt ]; then echo "Saved"; fi
Saved
~~~
`

const createHljsMarkdown = () => MarkdownIt({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value
    }
    return escapeHtml(code)
  },
}).use(rendererFenceMarkup)

const createShikiMarkdown = (highlighter, theme) => MarkdownIt({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    return highlighter.codeToHtml(code, {
      lang: lang || 'text',
      theme,
    })
  },
}).use(rendererFenceMarkup)

const highlighter = await createHighlighter({
  themes: [
    rfBasicShikiTheme,
    rfMonochromeShikiTheme,
  ],
  langs: ['javascript', 'bash'],
})

const renderSamples = md => `<h3>JavaScript</h3>
${md.render(javascriptMarkdown)}
<h3>Line emphasis and Japanese comments</h3>
<div lang="ja">${md.render(japaneseMarkdown)}</div>
<h3>Terminal output</h3>
${md.render(shellMarkdown)}`

const hljsSamples = renderSamples(createHljsMarkdown())
const cards = [
  ['hljs-color', 'highlight.js', rfBasicShikiThemeName, hljsSamples],
  ['hljs-monochrome', 'highlight.js', rfMonochromeShikiThemeName, hljsSamples],
  ['shiki-color', 'Shiki', rfBasicShikiThemeName, renderSamples(createShikiMarkdown(highlighter, rfBasicShikiThemeName))],
  ['shiki-monochrome', 'Shiki', rfMonochromeShikiThemeName, renderSamples(createShikiMarkdown(highlighter, rfMonochromeShikiThemeName))],
]
highlighter.dispose()

// Load the shared rules once. Scope only the markup presets that differ.
const seen = new Set()
const baseCss = readCssWithImports('theme/rf-basic/base.css', seen)
const colorCss = scopeCss([
  readCssWithImports('theme/rf-basic/markup/shiki.css'),
  readCssWithImports('theme/rf-basic/markup/highlightjs.css'),
].join('\n'), '.card--color')
const monochromeCss = scopeCss(readCssWithImports('theme/rf-monochrome/index.css', seen), '.card--mono')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Renderer Fence · Markup themes</title>
<style>
${baseCss}
${colorCss}
${monochromeCss}

:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body {
  margin: 0 auto;
  padding: clamp(14px, 3vw, 44px);
  max-width: 1440px;
  font: 15px/1.5 system-ui, sans-serif;
  color: var(--rf-code-fg);
  background: light-dark(#f3f5f6, #101315);
}
h1, h2, h3, p { margin: 0; }
h1 { font-size: clamp(24px, 3vw, 36px); letter-spacing: -.035em; }
p { margin: .35rem 0 1.5rem; color: var(--rf-code-muted); }
a { color: var(--rf-accent); text-underline-offset: .2em; }
.grid { display: grid; gap: 1.25rem; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.card {
  min-width: 0;
  padding: clamp(12px, 1.5vw, 20px);
  background: light-dark(#fff, #1d2023);
  border: 1px solid var(--rf-code-border);
  border-radius: .8rem;
}
h2 { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: .25rem; font-size: 1.2rem; }
h2 span { font-size: .95rem; font-weight: 500; color: var(--rf-code-muted); }
h3 { margin: 1.1rem 0 .4rem; font-size: .88rem; font-weight: 550; color: var(--rf-code-muted); }
.card pre { font-size: .925rem; padding: .8rem 1rem; }
@media (max-width: 65rem) {
  .grid { grid-template-columns: minmax(0, 1fr); }
}
@media print {
  :root { color-scheme: light; }
  body { padding: 0; }
  .grid { display: block; }
  .card { break-inside: avoid; padding: 0; border: none; margin-bottom: 1rem; }
  .card pre { font-size: 9pt; }
}
</style>
</head>
<body>
<h1>Renderer Fence themes</h1>
<p>Compare the same fences in color and monochrome. Both presets follow your system appearance.
<a href="./custom-highlight-provider-matrix.html">Compare API output</a></p>
<main class="grid">
${cards.map(([id, engine, theme, samples]) => `<section id="${id}" class="card ${theme === rfMonochromeShikiThemeName ? 'card--mono' : 'card--color'}">
  <h2>${theme} <span>${engine}</span></h2>
  ${samples}
</section>`).join('\n')}
</main>
</body>
</html>
`

fs.writeFileSync(path.join(__dirname, 'monochrome-highlight-compare.html'), html)
console.log('Generated monochrome-highlight-compare.html')
