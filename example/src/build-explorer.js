import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js'
import { createExampleHighlighter } from './build-shiki.js'
import rendererFence from '@peaceroad/markdown-it-renderer-fence'
import { rfColorShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
import { rfMonochromeShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome'
import { prewarmShikiHighlighter } from '../../test/custom-highlight/shiki-prewarm.js'
import { createTopics } from './recipes.js'
import { buildPalettePage } from './build-palettes.js'

const modes = ['shiki', 'hljs', 'plain', 'shiki-mono', 'hljs-mono', 'plain-mono', 'shiki-api', 'hljs-api']
const langs = ['javascript', 'typescript', 'python', 'sql', 'css', 'bash', 'shellsession', 'html']
const highlighter = await createExampleHighlighter({
  langs,
  themes: [rfColorShikiTheme, rfMonochromeShikiTheme, 'github-light', 'github-dark'],
})
const topics = createTopics(highlighter)
prewarmShikiHighlighter(highlighter, langs.map(lang => ({ lang })), rfColorShikiTheme.name)

const hljsHighlight = (code, lang) =>
  hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : 'plaintext' })

// Keep the displayed options and the actual arguments to .use() together.
function argumentsFor(mode, { customHighlight, ...options }) {
  const [engine, kind] = mode.split('-')
  const theme = kind === 'mono' ? 'rf-monochrome' : 'rf-color'
  const highlight = engine === 'shiki'
    ? (code, lang) => highlighter.codeToHtml(code, { lang: lang || 'text', theme })
    : (code, lang) => hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : ''
  const markdown = {}
  if (kind === 'api') {
    const defaults = {
      shiki: { provider: 'shiki', highlighter, theme, shikiScopeMode: 'role', includeScopeStyles: false },
      hljs: { provider: 'hljs', includeScopeStyles: false, ...(!customHighlight?.highlight && { hljsHighlight }) },
    }
    options.highlightRenderer = 'api'
    options.customHighlight = { ...defaults[engine], ...customHighlight }
    if (customHighlight?.fallback === 'markup') markdown.highlight = highlight
  } else if (engine !== 'plain') {
    markdown.highlight = highlight
  }
  return { markdown, options, theme, engine }
}

// Serialize only the trusted example definitions, never functions supplied by a visitor.
function literal(value, pad = '') {
  if (value === highlighter) return 'highlighter'
  if (value === console.log) return 'console.log'
  if (typeof value === 'function') return String(value).replace(/\r\n?/g, '\n').replace(/\n/g, '\n' + pad)
  if (!value || typeof value !== 'object' || Array.isArray(value)) return JSON.stringify(value)
  const entries = Object.entries(value)
  if (!entries.length) return '{}'
  const indent = pad + '  '
  return '{\n' + entries.map(([key, item]) =>
    indent + key + ': ' + literal(item, indent)
  ).join(',\n') + '\n' + pad + '}'
}

function setupFor({ markdown, options, theme, engine }, id) {
  const pkg = '@peaceroad/markdown-it-renderer-fence'
  const code = [
    "import MarkdownIt from 'markdown-it'",
    `import rendererFence from '${pkg}'`,
    `// Load ${pkg}/theme/${theme === 'rf-color' ? 'rf-color-syu' : theme}.css in your page.`,
  ]
  if (engine === 'shiki') {
    const preset = theme === 'rf-color' ? 'rfColorShikiTheme' : 'rfMonochromeShikiTheme'
    const pair = typeof options.customHighlight?.theme === 'object'
    code.push(
      "import { createHighlighter } from 'shiki'",
      `import { ${preset} } from '${pkg}/theme/${theme}'`, '',
      ...(markdown.highlight ? [`const theme = '${theme}'`] : []),
      'const highlighter = await createHighlighter({',
      `  langs: ${JSON.stringify(langs)},`,
      `  themes: [${preset}${pair ? ", 'github-light', 'github-dark'" : ''}]`,
      '})',
    )
  } else if (engine === 'hljs' || markdown.highlight) {
    code.push("import hljs from 'highlight.js'")
  }
  code.push('', `const md = new MarkdownIt(${literal(markdown)})`, `  .use(rendererFence, ${literal(options, '  ')})`,
    '', 'const env = {}', 'const html = md.render(source, env)')
  if (options.customHighlight && id !== 'fallback') {
    const inline = options.customHighlight.transport === 'inline-script'
    code.push('', '// In the browser, after inserting html:', `// import { applyCustomHighlights } from '${pkg}/custom-highlight-runtime'`)
    if (!inline) code.push('// Pass env.rendererFenceCustomHighlights to the browser as payloadMap.')
    code.push(inline ? '// applyCustomHighlights(document)' : '// applyCustomHighlights(document, { payloadMap })')
  }
  if (id === 'notes' && options.lineNoteComments !== false) {
    code.push('', '// Optional in the browser, after inserting the HTML',
      `// import { observeLineNotes } from '${pkg}/line-notes-runtime'`,
      '// const stop = observeLineNotes(document)',
      '// Call stop() before replacing the content.')
  }
  return code.join('\n')
}

const setups = new Map()
const outputs = new Map()
function intern(map, value) {
  if (!map.has(value)) map.set(value, map.size)
  return map.get(value)
}

let count = 0
function render(id, variant, mode) {
  const { source, throws } = variant
  const args = argumentsFor(mode, variant.options)
  const setup = intern(setups, setupFor(args, id))
  const { markdown, options } = args
  let decision
  if (options.onFenceDecision) {
    options.onFenceDecision = data => {
      decision = { ...data }
      if (data.timings) decision.timings = Object.keys(data.timings)
    }
  }
  const env = {}
  const md = new MarkdownIt(markdown).use(rendererFence, options)
  count++
  if (throws) {
    assert.throws(() => md.render(source, env), /Provider unavailable/)
    return { setup, error: 'Error: Provider unavailable' }
  }
  const html = md.render(source, env)
  const payload = env.rendererFenceCustomHighlights
  const expected = mode.endsWith('-api') && id !== 'fallback'
  assert.equal(html.includes('data-pre-highlight='), expected, id + ' / ' + mode)
  assert.match(html, /<(code|samp)\b/)
  if (expected && options.customHighlight.transport !== 'inline-script') {
    const [block] = Object.values(payload)
    assert.ok(Array.isArray(block.ranges) && block.textLength > 0, id + ' / ' + mode)
    if (id === 'reading' || id === 'custom') assert.ok(block.ranges.length)
  }
  if ((id === 'notes' && options.lineNoteComments !== false) || id === 'language' || id === 'terminal-notes' || source.includes('\n```notes')) {
    assert.match(html, /<ol class="pre-line-note-layer"/, source + ' / ' + mode)
    assert.doesNotMatch(html, /\[note(?:-start|-end)?(?::[\w-]+)?\]/)
    if (source.includes('notes=below')) assert.match(html, /data-pre-line-notes-layout="list"/)
    if (source.includes(' [note:titles]')) assert.match(html, /data-pre-detail-count="2"/)
  }
  if (id === 'grammar') {
    assert.equal(html.includes('pre-line-note-layer'), !!options.lineNoteComments.highlighter)
  }
  if (id === 'terminal-notes') {
    assert.match(html, /<samp\b[^>]*data-pre-line-notes="true"/)
  }
  if (id === 'terminal' || id === 'output') {
    const script = source.startsWith('```bash\n') && !options.sampLang || source.startsWith('```shell {code}')
    assert.ok(html.includes(script ? '<code ' : '<samp '), source)
  }
  if (id === 'diagnostics') {
    assert.ok(decision)
    if (options.lineNoteComments) {
      assert.deepEqual(decision.lineNotes, { status: 'skipped', reason: 'invalid-target', line: 2 })
      assert.match(html, /\[note\]/)
    }
  }
  return { setup, output: intern(outputs, html), payload, decision }
}

// Show the changed setting next to the choice, even for visually identical outputs.
function setting({ source, options, hint }) {
  if (hint) return hint
  const pairs = Object.entries(options.customHighlight || options)
  if (!pairs.length) return source.split('\n', 1)[0].slice(3).trim()
  return pairs.map(([key, value]) => {
    if (typeof value === 'function') return key + '()'
    if (key === 'lineNoteComments' && typeof value === 'object') return 'lineNoteComments: { highlighter }'
    return key + ': ' + JSON.stringify(value)
  }).join(', ')
}

const examples = topics.map(({ variants, modes: available = modes, ...topic }) => ({
  ...topic,
  variants: variants.map(variant => ({
    label: variant.label,
    setting: setting(variant),
    source: variant.source,
    renders: Object.fromEntries(available.map(mode => [mode, render(topic.id, variant, mode)])),
  })),
}))
for (const mono of [false, true]) {
  const renderers = {}
  for (const engine of ['hljs', 'shiki']) {
    const { markdown, options } = argumentsFor(engine + (mono ? '-mono' : ''), {})
    renderers[engine] = new MarkdownIt(markdown).use(rendererFence, options)
  }
  const page = mono ? 'monochrome-highlight-compare.html' : 'palettes.html'
  await save(page, await buildPalettePage(highlighter, renderers, mono))
}
highlighter.dispose()
assert.equal(new Set(examples.map(item => item.id)).size, examples.length)

async function save(name, text) {
  const url = new URL(`../${name}`, import.meta.url)
  if (process.argv.includes('--check')) {
    assert.ok((await readFile(url, 'utf8')).replace(/\r\n?/g, '\n') === text, `Run npm run build:example:explorer to refresh ${name}`)
  } else {
    await writeFile(url, text)
  }
}

// A classic script also works when index.html is opened directly from disk.
const rows = values => Array.from(values, value => JSON.stringify(value)).join(',\n')
const banner = 'Generated by build-explorer.js. Edit the sources instead.'
await save('assets/explorer-data.js', `// ${banner}
window.fenceExamples = {
  topics: [
${rows(examples)}
  ],
  setups: [
${rows(setups.keys())}
  ],
  outputs: [
${rows(outputs.keys())}
  ]
}
`)

// Reuse the package palette when the viewer overrides the OS preference.
const core = (await readFile(new URL('../../theme/_shared/rf-core.css', import.meta.url), 'utf8')).replace(/\r\n?/g, '\n')
const palettes = [...core.split('@media print')[0].matchAll(/:root\s*\{([^}]+)\}/g)]
assert.equal(palettes.length, 2)
await save('assets/appearance.css', `/* ${banner} */
` + palettes.map(([, body], i) => `:root[data-scheme="${i ? 'dark' : 'light'}"] {${body.trimEnd()}
}
`).join(''))
console.log(`${examples.length} topics, ${count} renders, ${outputs.size} unique HTML outputs.`)
