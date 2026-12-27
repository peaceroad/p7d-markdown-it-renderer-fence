import fs from 'fs'
import path from 'path'
import mdit from 'markdown-it'
import mditAttrs from '@peaceroad/markdown-it-attrs'
import highlightjs from 'highlight.js'
import { createHighlighter } from 'shiki'

import mditRendererFence, { renderCustomHighlightPayloadScript } from '../../index.js'

const __dirname = path.dirname(new URL(import.meta.url).pathname)
const isWindows = process.platform === 'win32'
const baseDir = isWindows ? __dirname.replace(/^\/+/, '').replace(/\//g, '\\') : __dirname

const fixtures = JSON.parse(fs.readFileSync(path.join(baseDir, 'provider-role-fixtures.json'), 'utf-8'))
const langs = Array.from(new Set(fixtures.map((f) => String(f.lang || '').trim()).filter(Boolean)))

const shikiHighlighter = await createHighlighter({
  themes: ['github-light'],
  langs,
})

const markdown = fixtures.map((fixture) => {
  const id = String(fixture.id || fixture.lang || 'sample')
  const lang = String(fixture.lang || '')
  const code = String(fixture.code || '')
  const body = code.endsWith('\n') ? code : code + '\n'
  return `## ${id}\n\`\`\`${lang}\n${body}\`\`\``
}).join('\n\n') + '\n'

const createMdShikiRole = () => mdit({ html: true, langPrefix: 'language-' })
  .use(mditAttrs)
  .use(mditRendererFence, {
    highlightRenderer: 'api',
    customHighlight: {
      provider: 'shiki',
      highlighter: shikiHighlighter,
      theme: 'github-light',
      includeScopeStyles: false,
      shikiScopeMode: 'role',
    },
  })

const createMdHljs = () => mdit({ html: true, langPrefix: 'language-' })
  .use(mditAttrs)
  .use(mditRendererFence, {
    highlightRenderer: 'api',
    customHighlight: {
      provider: 'hljs',
      includeScopeStyles: false,
      hljsHighlight: (code, lang) => {
        const target = (lang && highlightjs.getLanguage(lang)) ? lang : 'plaintext'
        return highlightjs.highlight(code, { language: target })
      },
    },
  })

const commonCss = `
    body { margin: 24px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    h1 { margin: 0 0 16px; }
    h2 { margin: 24px 0 8px; font-size: 20px; }
    pre { padding: 12px; border-radius: 8px; background: #f6f8fa; overflow: auto; margin: 0 0 12px; }
`

const shikiRoleCss = `
    ::highlight(hl-shiki-role-keyword) { color: #D73A49; }
    ::highlight(hl-shiki-role-number) { color: #005CC5; }
    ::highlight(hl-shiki-role-string) { color: #032F62; }
    ::highlight(hl-shiki-role-string-unquoted) { color: #032F62; }
    ::highlight(hl-shiki-role-literal) { color: #005CC5; }
    ::highlight(hl-shiki-role-comment) { color: #6A737D; }
    ::highlight(hl-shiki-role-meta-shebang) { color: #6A737D; }
    ::highlight(hl-shiki-role-punctuation) { color: #24292E; }
    ::highlight(hl-shiki-role-meta) { color: #24292E; }
    ::highlight(hl-shiki-role-text) { color: #24292E; }
    ::highlight(hl-shiki-role-type) { color: #005CC5; }
    ::highlight(hl-shiki-role-type-name) { color: #005CC5; }
    ::highlight(hl-shiki-role-type-primitive) { color: #005CC5; }
    ::highlight(hl-shiki-role-title-function) { color: #6F42C1; }
    ::highlight(hl-shiki-role-title-function-builtin) { color: #6F42C1; }
    ::highlight(hl-shiki-role-title-class) { color: #6F42C1; }
    ::highlight(hl-shiki-role-variable) { color: #24292E; }
    ::highlight(hl-shiki-role-variable-plain) { color: #24292E; }
    ::highlight(hl-shiki-role-variable-member) { color: #24292E; }
    ::highlight(hl-shiki-role-variable-property) { color: #24292E; }
    ::highlight(hl-shiki-role-variable-const) { color: #005CC5; }
    ::highlight(hl-shiki-role-variable-this) { color: #005CC5; }
    ::highlight(hl-shiki-role-variable-parameter) { color: #E36209; }
    ::highlight(hl-shiki-role-namespace) { color: #005CC5; }
    ::highlight(hl-shiki-role-tag) { color: #22863A; }
    ::highlight(hl-shiki-role-tag-delimiter) { color: #24292E; }
    ::highlight(hl-shiki-role-attribute) { color: #6F42C1; }
`

const hljsBucketCss = `
    ::highlight(hl-hljs-keyword) { color: #D73A49; }
    ::highlight(hl-hljs-number) { color: #005CC5; }
    ::highlight(hl-hljs-string) { color: #032F62; }
    ::highlight(hl-hljs-comment) { color: #6A737D; }
    ::highlight(hl-hljs-literal) { color: #005CC5; }
    ::highlight(hl-hljs-title-function) { color: #6F42C1; }
    ::highlight(hl-hljs-title-class) { color: #6F42C1; }
    ::highlight(hl-hljs-variable) { color: #24292E; }
    ::highlight(hl-hljs-variable-language) { color: #24292E; }
    ::highlight(hl-hljs-punctuation) { color: #24292E; }
    ::highlight(hl-hljs-tag) { color: #22863A; }
    ::highlight(hl-hljs-attr) { color: #6F42C1; }
    ::highlight(hl-hljs-attribute) { color: #6F42C1; }
`

const renderDemo = (title, css, md) => {
  const env = {}
  const blocksHtml = md.render(markdown, env)
  const payloadScript = renderCustomHighlightPayloadScript(env)
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
${commonCss}
${css}
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p id="runtime-status"></p>
  ${blocksHtml}
  ${payloadScript}
  <script src="../../example/assets/pre-highlight.js"></script>
  <script>
    window.applyPreHighlights({ useScopeStyles: false })
  </script>
</body>
</html>
`
}

const shikiHtml = renderDemo('Custom Highlight API Demo (Shiki Role Coverage)', shikiRoleCss, createMdShikiRole())
const hljsHtml = renderDemo('Custom Highlight API Demo (highlight.js Coverage)', hljsBucketCss, createMdHljs())

fs.writeFileSync(path.join(baseDir, 'demo-api-shiki-role-major.html'), shikiHtml)
fs.writeFileSync(path.join(baseDir, 'demo-api-hljs-major.html'), hljsHtml)

console.log('Generated demo-api-shiki-role-major.html')
console.log('Generated demo-api-hljs-major.html')
