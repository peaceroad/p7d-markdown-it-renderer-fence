import assert from 'node:assert/strict'
import fs from 'node:fs'
import hljs from 'highlight.js'
import MarkdownIt from 'markdown-it'
import rendererFence from '../../index.js'
import { createRfColorHighlightjsCustomHighlightOptions } from '../../theme/rf-color/index.js'
import { readMarkup, readPayload, readPresetColors } from '../../example/src/provider-parity.js'

const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8')
const preset = readPresetColors(['api', 'markup'].map(mode =>
  read(`../../theme/rf-color/${mode}/highlightjs.css`)).join('\n'))

const createMd = (highlight, options = {}) => MarkdownIt().use(rendererFence, {
  highlightRenderer: 'api',
  customHighlight: createRfColorHighlightjsCustomHighlightOptions({
    hljs, hljsHighlight: highlight, fallbackOn: [], ...options,
  }),
})
const render = (md, lang, code) => {
  const env = {}
  const html = md.render(`~~~~${lang}\n${code}\n~~~~\n`, env)
  return { html, payload: env.rendererFenceCustomHighlights?.['hl-1'] }
}
const objectMd = createMd()
const highlight = (code, language) => hljs.highlight(code, { language }).value
const htmlMd = createMd(highlight)
const markupMd = MarkdownIt({ highlight }).use(rendererFence)

const samples = [
  ['typescript', 'class Tree extends Node {}'],
  ['go', 'func count(titles []string) int { return len(titles) }'],
  ['javascript', '/** @param {string} name */\nfunction greet(name) { return console.log(/\\w+/.test(name), "😀<&") }'],
  ['css', '#menu > .item[data-kind="hot"]:hover { color: red }'],
  ['markdown', '# Title\n\n- **Bold** and _emphasis_ with `code`\n  [link](https://example.com)\n\n> Quote'],
  ['shell {code}', '$ echo "hello"'],
  ['gml', 'var a = "hello\\n"'],
  ['diff', '@@ -1 +1 @@\n- before\n+ after'],
]
for (const fixture of ['provider-role-fixtures.json', 'provider-role-holdout-fixtures.json']) {
  for (const { lang, code } of JSON.parse(read('./' + fixture))) {
    if (hljs.getLanguage(lang)) samples.push([lang, code.trimEnd()])
  }
}

for (const [lang, code] of samples) {
  const full = render(objectMd, lang, code)
  const html = render(htmlMd, lang, code)
  assert.deepEqual(html, full, lang + ' HTML and emitter must produce identical scopes and offsets')
  const reference = readMarkup(render(markupMd, lang, code).html, preset)
  assert.equal(reference.text, code + '\n', lang)
  const result = readPayload(full.payload, preset.api)
  assert.deepEqual(result.colors, reference.colors, lang + ' markup and API foregrounds')
}

const names = payload => payload.ranges.map(([id, start, end]) => [payload.scopes[id], start, end])
const ts = 'class Tree extends Node {}'
const expected = [
  ['hl-hljs-keyword', 0, 5], ['hl-hljs-title-class', 6, 10],
  ['hl-hljs-keyword', 11, 18], ['hl-hljs-title-class-inherited', 19, 23],
]
assert.deepEqual(names(render(objectMd, 'ts', ts).payload), expected)
const value = hljs.highlight(ts + '\n', { language: 'typescript' }).value
const from = (result, code = ts) => render(createMd(() => result), 'ts', code).payload
for (const rootNode of [undefined, {}, { children: [] }, { children: ['class ', null] },
  { children: [{ kind: 'title', children: [ts] }] },
  { children: [{ scope: 'wrong', children: ['class'] }, ' changed'] }]) {
  assert.deepEqual(names(from({ _emitter: { rootNode }, value })), expected)
}
assert.deepEqual(names(from({ value })), expected)
const fullResult = hljs.highlight(ts + '\n', { language: 'typescript' })
assert.deepEqual(names(from({ _emitter: fullResult._emitter, get value() { assert.fail('unneeded HTML') } })), expected)
assert.throws(() => from({ _emitter: { rootNode: {} } }), /emitter/)
assert.deepEqual(names(from({ ranges: [['direct', 0, 5]], get _emitter() { assert.fail('unused emitter') } })),
  [['hl-direct', 0, 5]])
assert.equal(preset.markup.get('.hljs-keyword'), 'var(--rf-syntax-keyword)')
assert.equal(preset.markup.get('.hljs-built_in'), 'var(--rf-syntax-type)')
assert.equal(preset.api.get('hl-hljs-built_in'), 'var(--rf-syntax-type)')
assert.equal(preset.api.get('hl-hljs-built-in'), 'var(--rf-syntax-type)')
assert.equal(preset.api.get('hl-hljs-title-class-inherited'), 'var(--rf-syntax-title)')
assert.equal(preset.api.get('hl-hljs-regexp'), 'var(--rf-syntax-string)')
assert.equal(preset.api.get('hl-hljs-selector-attr'), 'var(--rf-syntax-attribute)')
assert.equal(preset.api.get('hl-hljs-strong'), 'var(--rf-code-fg)')
assert.deepEqual(names(from({ value: '<span class="extra hljs-title function_ invoke__ extra">go</span>' }, 'go')),
  [['hl-hljs-title-function-invoke', 0, 2]])
assert.deepEqual(names(from('<span class="hljs-title class__ other">A</span>', 'A')), [['hl-hljs-title', 0, 1]])
assert.deepEqual(names(from('<span class="hljs-title class_ other inherited__">A</span>', 'A')),
  [['hl-hljs-title-class', 0, 1]])
assert.deepEqual(names(from('<span class="hljs-title function_">a<span>b</span>c</span>', 'abc')),
  [['hl-hljs-title-function', 0, 3]])
assert.deepEqual(names(from('<span class="hljs-built_in">echo</span>', 'echo')), [['hl-hljs-built_in', 0, 4]])
assert.deepEqual(names(from(hljs.highlight('plain\n', { language: 'plaintext' }), 'plain')), [])
assert.deepEqual(names(from('', 'plain')), [])
assert.deepEqual(names(from([], 'plain')), [])
for (const bad of [undefined, null, {}, { value: 42 }]) {
  assert.throws(() => from(bad), /highlight\.js must return/)
  for (const fallback of ['plain', 'markup']) {
    const events = []
    const md = MarkdownIt({ highlight }).use(rendererFence, {
      highlightRenderer: 'api',
      onFenceDecision: event => events.push(event),
      customHighlight: { provider: 'hljs', fallback, hljsHighlight: () => bad },
    })
    const { html, payload } = render(md, 'js', 'const x = 1')
    assert.equal(payload, undefined)
    assert.equal(html.includes('hljs-keyword'), fallback === 'markup')
    assert.equal(events.length, 1)
    assert.equal(events[0].reason, 'provider-error')
    assert.equal(events[0].fallback, fallback)
  }
}

// In-bounds offsets can still select different source characters. Respect the
// existing provider-error policy and discard all ranges from a failed attempt.
for (const transform of [s => s.trimStart(), s => s.replace('value', 'other')]) {
  for (const asHtml of [false, true]) {
    const highlight = code => {
      const result = hljs.highlight(transform(code), { language: 'javascript' })
      return asHtml ? result.value : result
    }
    const code = '  const value = 1'
    assert.throws(() => render(createMd(highlight), 'js', code), /highlight\.js.*source/i)
    const plain = render(createMd(highlight, { fallbackOn: ['provider-error'] }), 'js', code)
    assert.equal(plain.payload, undefined)
    assert.ok(plain.html.includes('>' + code + '\n</code>'))
  }
}

// Cache capacity must not affect classification or leak across languages.
const many = Array.from({ length: 150 }, (_, i) => '<span class="hljs-title sub' + i + '_">z</span>').join('')
const crowded = names(from(many, 'z'.repeat(150)))
assert.deepEqual(crowded.at(-1), ['hl-hljs-title-sub149', 149, 150])
const perLang = createMd(() => '<span class="hljs">x</span>')
for (const lang of ['js', 'ts']) {
  assert.deepEqual(names(render(perLang, lang, 'x').payload), [['hl-hljs-' + lang, 0, 1]])
}

// The same bad payload can use a separate, valid markup fallback.
const fallback = MarkdownIt({ highlight }).use(rendererFence, {
  highlightRenderer: 'api',
  customHighlight: { provider: 'hljs', fallback: 'markup', hljsHighlight: () => value },
})
const recovered = render(fallback, 'js', 'const a = 1')
assert.equal(recovered.payload, undefined)
assert.match(recovered.html, /<span class="hljs-keyword">const<\/span>/)
console.log(`highlight.js · ${samples.length} markup, object and HTML comparisons passed`)
