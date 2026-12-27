import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createExampleHighlighter } from '../../example/src/build-shiki.js'
import highlightjs from 'highlight.js'
import { rfColorShikiTheme, rfColorShikiRoleScopeColorVars } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
import { compareColors, decodeText, readMarkup, readPayload, readPresetColors } from '../../example/src/provider-parity.js'

const matrixPath = process.argv[2] || new URL('../../example/custom-highlight-provider-matrix.html', import.meta.url)
const html = fs.readFileSync(matrixPath, 'utf8').replace(/\r\n?/g, '\n')
const payloads = JSON.parse(html.match(/<script type="application\/json" id="pre-highlight-data">([\s\S]*?)<\/script>/)[1])
const preset = readPresetColors(html.match(/<style>([\s\S]*?)<\/style>/)[1])
for (const [name, color] of Object.entries(rfColorShikiRoleScopeColorVars)) {
  assert.equal(preset.api.get(name), color, `Missing or inconsistent role style for ${name}`)
}

const sections = [...html.matchAll(/<section class="lang-section" id="([^"]+)">([\s\S]*?)<\/section>/g)]
const langs = sections.map(([, lang]) => lang)
assert.equal(new Set(langs).size, 18, 'Expected the full provider matrix')
const modes = ['shiki-color', 'shiki-semantic', 'shiki-role', 'hljs']
assert.equal(Object.keys(payloads).length, modes.length * sections.length)
const shiki = await createExampleHighlighter({ themes: [rfColorShikiTheme], langs })

// The table, payloads, and inspector must all agree with the source positions.
const fmt = value => value == null ? '—' : (value * 100).toFixed(2) + '%'
const scores = metric => [fmt(metric?.nonWhitespace), fmt(metric?.all), fmt(metric?.unmerged)]
const tableScores = row => [...row.matchAll(/<span class="(?:nonWhitespace|all|unmerged)">([^<]+)<\/span>/g)].map(m => m[1])
const metrics = []
console.log('Provider matrix · non-whitespace / all / unmerged')
console.log('Language     ' + modes.map(mode => mode.padEnd(23)).join(' '))

for (const [, lang, section] of sections) {
  const shikiRef = readMarkup(section.split('<h3>Markup / shiki-inside</h3>')[1], preset)
  const hljsRef = readMarkup(section.split('<h3>Markup / highlight.js</h3>')[1], preset)
  const { text } = shikiRef
  assert.equal(hljsRef.text, text, lang)
  // Use raw tokens as an independent oracle for the extra codeToHtml pass.
  const raw = shiki.codeToTokens(text, { lang, theme: rfColorShikiTheme.name, includeExplanation: 'scopeName' })
  const colors = new Array(text.length).fill('var(--rf-code-fg)')
  const sourceScopes = []
  for (const line of raw.tokens) {
    for (const token of line) {
      assert.equal(text.slice(token.offset, token.offset + token.content.length), token.content)
      colors.fill(token.color.toLowerCase(), token.offset, token.offset + token.content.length)
      let position = token.offset
      for (const part of token.explanation) {
        for (let i = 0; i < part.content.length; i++) sourceScopes[position++] = part.scopes.at(-1)?.scopeName
      }
    }
  }
  const results = modes.map(mode => {
    const name = `${lang}-${mode}`
    const card = section.split(`id="${name}">`)[1].split('</article>')[0]
    const id = card.match(/data-pre-highlight="([^"]+)"/)[1]
    const payload = payloads[id]
    assert.equal(decodeText(card.match(/<code\b[^>]*>([\s\S]*?)<\/code>/)[1]), text, name)
    assert.equal(payload.lang, lang, id)
    assert.equal(payload.textLength, text.length, id)
    if (mode === 'hljs' && !highlightjs.getLanguage(lang)) {
      assert.equal(payload.ranges.length, 0, id)
      assert.match(card, /Plain text fallback/)
      return null
    }
    assert.ok(payload.ranges.length, id)
    const candidate = readPayload(payload, preset.api)
    const ref = mode === 'hljs' ? hljsRef : shikiRef
    const metric = compareColors(ref, candidate, mode === 'hljs' ? null : { text, colors })
    if (mode === 'shiki-color' || mode === 'shiki-semantic') assert.equal(metric.unmerged, 1, name)
    assert.ok(metric.nonWhitespace >= (mode === 'shiki-role' ? 0.98 : 1), name)
    const inspected = []
    for (const [, from, to, body] of card.matchAll(/data-start="(\d+)" data-end="(\d+)">([\s\S]*?)<\/details>/g)) {
      const start = Number(from)
      const end = Number(to)
      assert.equal(decodeText(body.match(/<code>(.*?)<\/code>/)[1]), text.slice(start, end), name)
      const source = mode === 'hljs' ? ref.scopes[start] : sourceScopes[start]
      assert.ok(body.includes(`<dt>Source scope</dt><dd>${source || 'Plain text'}</dd>`), name)
      const role = candidate.scopes[start].replace(/^hl-shiki-role-/, '')
      assert.ok(body.includes(`<dd>${role}</dd>`), name)
      for (const color of [ref.colors[start], candidate.colors[start]]) assert.ok(body.includes(`</span>${color}</dd>`), name)
      for (let i = start; i < end; i++) inspected.push(i)
    }
    assert.deepEqual(inspected, metric.offsets, name)
    return metric
  })
  const row = html.split(`<th scope="row"><a href="#${lang}">`)[1].split('</tr>')[0]
  assert.deepEqual(tableScores(row), results.flatMap(scores), lang)
  console.log(lang.padEnd(12), results.map(metric => scores(metric).join('/').padEnd(23)).join(' '))
  metrics.push(results)
}
shiki.dispose()

const means = modes.flatMap((mode, index) => ['nonWhitespace', 'all', 'unmerged'].map(key => {
  const values = metrics.map(row => row[index]?.[key]).filter(Number.isFinite)
  return values.length ? fmt(values.reduce((a, b) => a + b) / values.length) : '—'
}))
assert.deepEqual(tableScores(html.match(/<tr class="mean">.*?<\/tr>/)[0]), means)
console.log('Test: custom-highlight-provider-matrix >>>')
