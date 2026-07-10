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

const javascriptSampleCode = `#!/usr/bin/env node
/**
 * Greets a user.
 * @param {string} user - user name
 * @returns {string}
 */
class Greeter {
  constructor(name = "cat") {
    this.name = name
  }

  hello(user) {
    const count = 3
    return \`\${this.name}:\${user}:\${count}\`
  }
}

// Comments become italic in monochrome mode.
const greeter = new Greeter("codex")
console.log(greeter.hello("reader"), /cat|dog/.test("cat"))
`

const shellSampleCode = `$ pwd
/home/user/project
$ name="\${1:-world}"
$ if [[ -n "$name" ]]; then echo "hello $name"; fi
hello world
# setup
export NODE_ENV=test
`

const javascriptMarkdown = `\`\`\`javascript
${javascriptSampleCode}\`\`\`
`

const shellMarkdown = `\`\`\`shell
${shellSampleCode}\`\`\`
`

const createHljsMarkdown = () => MarkdownIt({
  html: true,
  langPrefix: 'language-',
  highlight: (code, lang) => {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(code, { language: lang }).value
      } catch {}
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

const hljsMarkdown = createHljsMarkdown()
const renderSampleSet = (md) => `<h3>JavaScript source</h3>
${md.render(javascriptMarkdown)}
<h3>Shell session / samp</h3>
${md.render(shellMarkdown)}`

const cards = [
  {
    id: 'hljs-color',
    title: 'highlight.js / markup / default color',
    className: 'card card--color card--hljs-color',
    note: 'CSS color roles from the rf-basic preset.',
    html: renderSampleSet(hljsMarkdown),
  },
  {
    id: 'hljs-monochrome',
    title: 'highlight.js / markup / monochrome',
    className: 'card card--mono card--hljs-mono',
    note: 'Source code uses the shared code surface plus bold/italic cues; samp terminal snippets suppress token emphasis.',
    html: renderSampleSet(hljsMarkdown),
  },
  {
    id: 'shiki-color',
    title: 'Shiki / markup / default color',
    className: 'card card--color card--shiki-color',
    note: 'Shiki markup using the rf-basic CSS-variable theme.',
    html: renderSampleSet(createShikiMarkdown(highlighter, rfBasicShikiThemeName)),
  },
  {
    id: 'shiki-monochrome',
    title: 'Shiki / markup / monochrome',
    className: 'card card--mono card--shiki-mono',
    note: 'Shiki uses the shared code surface plus font styles; samp terminal snippets suppress token emphasis.',
    html: renderSampleSet(createShikiMarkdown(highlighter, rfMonochromeShikiThemeName)),
  },
]

const baseCss = readCssWithImports('theme/rf-basic/base.css')
const shikiMarkupCss = readCssWithImports('theme/rf-basic/markup/shiki.css')
const highlightJsCss = readCssWithImports('theme/rf-basic/markup/highlightjs.css')
const monochromeCss = scopeCss([
  readCssWithImports('theme/rf-monochrome/markup/highlightjs.css'),
  readCssWithImports('theme/rf-monochrome/markup/shiki.css'),
].join('\n'), '.card--mono')

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Renderer Fence Monochrome Highlight Compare</title>
<style>
${baseCss}
${shikiMarkupCss}
${highlightJsCss}
${monochromeCss}

body {
  margin: 0;
  padding: 2rem;
  color: oklch(22% 0.006 255);
  background: oklch(98.5% 0 0);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

h1 {
  margin: 0 0 0.5rem;
  font-size: 1.6rem;
}

.summary {
  max-width: 72rem;
  margin: 0 0 1.5rem;
  color: oklch(38% 0.01 255);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(32rem, 1fr));
  gap: 1rem;
}

.card {
  min-width: 0;
  padding: 1rem;
  background: white;
  border: 1px solid oklch(88% 0.006 255);
  border-radius: 0.75rem;
}

.card h2 {
  margin: 0;
  font-size: 1rem;
}

.card h3 {
  margin: 1rem 0 0.35rem;
  font-size: 0.82rem;
  color: oklch(38% 0.01 255);
}

.card h3:first-of-type {
  margin-top: 0.75rem;
}

.card p {
  margin: 0.35rem 0 0.75rem;
  color: oklch(42% 0.008 255);
}

.card pre {
  max-height: none;
  font-size: 0.92rem;
  line-height: 1.55;
}

@media print {
  body,
  .card,
  .card pre {
    color: CanvasText;
    background: Canvas;
  }

  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
</head>
<body>
<h1>Renderer Fence Monochrome Highlight Compare</h1>
<p class="summary">The same markdown fence rendered through highlight.js and Shiki in markup mode. The monochrome source-code examples use the same code surface as the color preset plus bold/italic only; terminal-style samp examples intentionally suppress token emphasis to avoid command/output ambiguity.</p>
<main class="grid">
${cards.map((card) => `<section id="${card.id}" class="${card.className}">
  <h2>${escapeHtml(card.title)}</h2>
  <p>${escapeHtml(card.note)}</p>
  ${card.html}
</section>`).join('\n')}
</main>
</body>
</html>
`

fs.writeFileSync(path.join(__dirname, 'monochrome-highlight-compare.html'), html)
console.log('Generated monochrome-highlight-compare.html')
