import assert from 'assert'
import fs from 'fs'
import path from 'path'
import mdit from 'markdown-it'
import mditAttrs from 'markdown-it-attrs'
import { createHighlighter } from 'shiki'

import mditRendererFence from '../../index.js'
import {
  rfBasicShikiRoleScopeColorVars,
  rfBasicShikiTheme,
  rfBasicShikiThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
import { prewarmShikiHighlighter } from './shiki-prewarm.js'

const __dirname = path.dirname(new URL(import.meta.url).pathname)
const isWindows = process.platform === 'win32'
const testDir = isWindows ? __dirname.replace(/^\/+/, '').replace(/\//g, '\\') : __dirname
const fixturePath = path.join(testDir, 'provider-role-holdout-fixtures.json')
const fixtures = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))

if (!Array.isArray(fixtures) || fixtures.length === 0) {
  throw new Error('role holdout fixtures are empty')
}

const shikiRoleScopeColorMap = rfBasicShikiRoleScopeColorVars

const langs = Array.from(new Set(fixtures.map((f) => String(f.lang || '').trim()).filter(Boolean)))
const shikiHighlighter = await createHighlighter({
  themes: [rfBasicShikiTheme],
  langs,
})
prewarmShikiHighlighter(shikiHighlighter, fixtures, rfBasicShikiThemeName, { includeExplanation: true })

const createMd = (shikiScopeMode, includeScopeStyles) => {
  return mdit({ html: true, langPrefix: 'language-' })
    .use(mditAttrs)
    .use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight: {
        provider: 'shiki',
        highlighter: shikiHighlighter,
        theme: rfBasicShikiThemeName,
        includeScopeStyles,
        shikiScopeMode,
      },
    })
}

const mdShikiColor = createMd('color', true)
const mdShikiRole = createMd('role', false)

const renderOnePayload = (md, lang, code) => {
  const normalizedCode = String(code || '').endsWith('\n') ? String(code || '') : String(code || '') + '\n'
  const markdown = `\`\`\`${lang}\n${normalizedCode}\`\`\`\n`
  const env = {}
  md.render(markdown, env)
  const map = env.rendererFenceCustomHighlights || {}
  const ids = Object.keys(map)
  assert.strictEqual(ids.length, 1, `expected one payload block for ${lang}`)
  return { payload: map[ids[0]], normalizedCode }
}

const getScopeColor = (payload, scopeIdx, fallbackMap) => {
  if (!payload || !Array.isArray(payload.scopes) || scopeIdx < 0 || scopeIdx >= payload.scopes.length) return ''
  if (Array.isArray(payload.scopeStyles) && payload.scopeStyles[scopeIdx] && payload.scopeStyles[scopeIdx].color) {
    return String(payload.scopeStyles[scopeIdx].color || '').toUpperCase()
  }
  const scope = String(payload.scopes[scopeIdx] || '')
  return String((fallbackMap && fallbackMap[scope]) || '').toUpperCase()
}

const toColorMap = (payload, textLength, fallbackMap) => {
  const map = new Array(textLength).fill('')
  for (const tuple of payload.ranges || []) {
    if (!Array.isArray(tuple) || tuple.length < 3) continue
    const scopeIdx = tuple[0]
    const start = tuple[1]
    const end = tuple[2]
    if (!Number.isSafeInteger(scopeIdx) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) continue
    if (end <= start || start < 0 || end > textLength) continue
    const color = getScopeColor(payload, scopeIdx, fallbackMap)
    for (let i = start; i < end; i++) map[i] = color
  }
  return map
}

const isWhitespace = (ch) => ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t'

const calcParity = (reference, candidate, text) => {
  const len = Math.min(reference.length, candidate.length, text.length)
  let allTotal = 0
  let allSame = 0
  let nwTotal = 0
  let nwSame = 0
  for (let i = 0; i < len; i++) {
    const same = (reference[i] || '') === (candidate[i] || '')
    allTotal++
    if (same) allSame++
    if (!isWhitespace(text[i])) {
      nwTotal++
      if (same) nwSame++
    }
  }
  return {
    all: allTotal ? allSame / allTotal : 1,
    nonWhitespace: nwTotal ? nwSame / nwTotal : 1,
  }
}

const formatPct = (n) => `${(n * 100).toFixed(2)}%`

console.log('===========================================================')
console.log('custom-highlight-provider-role-holdout-parity')

const metricsRole = []

for (const fixture of fixtures) {
  const id = String(fixture.id || '')
  const lang = String(fixture.lang || '')
  const code = String(fixture.code || '')
  const c = renderOnePayload(mdShikiColor, lang, code)
  const kw = renderOnePayload(mdShikiRole, lang, code)

  assert.strictEqual(c.normalizedCode, kw.normalizedCode, `${id}: role normalized code mismatch`)
  assert.strictEqual(c.payload.textLength, kw.payload.textLength, `${id}: role textLength mismatch`)

  const text = c.normalizedCode
  const refMap = toColorMap(c.payload, text.length, null)
  const kwMap = toColorMap(kw.payload, text.length, shikiRoleScopeColorMap)
  const p = calcParity(refMap, kwMap, text)
  metricsRole.push(p)

  console.log(`${id} (${lang}): role=${formatPct(p.nonWhitespace)} [all role=${formatPct(p.all)}]`)
}

const avg = (list, key) => list.reduce((acc, x) => acc + x[key], 0) / (list.length || 1)
const avgAll = avg(metricsRole, 'all')
const avgNw = avg(metricsRole, 'nonWhitespace')
const minNw = metricsRole.reduce((acc, x) => Math.min(acc, x.nonWhitespace), 1)

console.log(`summary: role non-ws=${formatPct(avgNw)} all=${formatPct(avgAll)} min=${formatPct(minNw)}`)
// Role mode is a CSS-managed role classifier, not a full Shiki scope taxonomy
// clone. Gate the practical average near the 95% target, but do not require
// every language to reach 95% because some grammars expose coarse scopes.
assert.ok(avgNw >= 0.95, `holdout average role non-whitespace parity is too low: ${avgNw}`)
assert.ok(minNw >= 0.85, `holdout minimum role non-whitespace parity is too low: ${minNw}`)
console.log('Test: custom-highlight-provider-role-holdout-parity >>>')
