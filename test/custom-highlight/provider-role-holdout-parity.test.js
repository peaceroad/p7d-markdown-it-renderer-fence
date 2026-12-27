import assert from 'node:assert/strict'
import fs from 'node:fs'
import mdit from 'markdown-it'
import mditAttrs from '@peaceroad/markdown-it-attrs'
import { createHighlighter } from 'shiki'

import mditRendererFence from '../../index.js'
import {
  rfColorShikiRoleScopeColorVars,
  rfColorShikiTheme,
  rfColorShikiThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
import { prewarmShikiHighlighter } from './shiki-prewarm.js'
import { compareColors, readPayload } from '../../example/src/provider-parity.js'

const fixturePath = new URL('./provider-role-holdout-fixtures.json', import.meta.url)
const fixtures = JSON.parse(fs.readFileSync(fixturePath, 'utf8'))

if (!Array.isArray(fixtures) || fixtures.length === 0) {
  throw new Error('role holdout fixtures are empty')
}

// Exercise a whole production module without duplicating its source in JSON.
fixtures.push({
  id: 'renderer-fence-option-validator',
  lang: 'javascript',
  code: fs.readFileSync(new URL('../../src/custom-highlight/option-validator.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n'),
})

const roleColors = new Map(Object.entries(rfColorShikiRoleScopeColorVars))

const baseline = process.argv.includes('--compare') ? await import('./shiki-role-baseline.js') : null
const cases = baseline ? [...fixtures, ...baseline.matrix] : fixtures
const langs = Array.from(new Set(cases.map(f => f.lang)))
const shikiHighlighter = await createHighlighter({
  themes: [rfColorShikiTheme],
  langs,
})
prewarmShikiHighlighter(shikiHighlighter, cases, rfColorShikiThemeName, { includeExplanation: true })

const createMd = (shikiScopeMode, includeScopeStyles) => {
  return mdit({ html: true, langPrefix: 'language-' })
    .use(mditAttrs)
    .use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight: {
        provider: 'shiki',
        highlighter: shikiHighlighter,
        theme: rfColorShikiThemeName,
        includeScopeStyles,
        shikiScopeMode,
      },
    })
}

const mdShikiColor = createMd('color', true)
const mdShikiRole = createMd('role', false)

const renderOnePayload = (md, lang, code) => {
  const normalizedCode = code.endsWith('\n') ? code : code + '\n'
  // The Markdown holdout contains fenced code of its own.
  const markdown = `~~~${lang}\n${normalizedCode}~~~\n`
  const env = {}
  md.render(markdown, env)
  const map = env.rendererFenceCustomHighlights || {}
  const ids = Object.keys(map)
  assert.strictEqual(ids.length, 1, `expected one payload block for ${lang}`)
  const payload = map[ids[0]]
  assert.equal(payload.textLength, normalizedCode.length, `${lang}: truncated input`)
  assert.ok(payload.ranges.length > 0, `${lang}: missing token ranges`)
  return { payload, normalizedCode }
}

const formatPct = (n) => `${(n * 100).toFixed(2)}%`

console.log('===========================================================')
console.log('custom-highlight-provider-role-holdout-parity')

const metricsRole = []

// Check actual roles at source offsets independently of shared palette colors.
const expectedRoles = {
  'jsx-list': [['className', 'attribute'], ['amp', 'literal']],
  'tsx-generics': [['aria-label', 'attribute'], ['strong', 'tag']],
  'vue-component': [
    ['import', 'keyword'], ['button', 'tag'], ['0.7', 'number'],
    [':disabled', 'attribute', 'disabled'], ['count > 9', 'variable-plain', 'count'],
    ['count > 9', 'number', '9'], ['{{ doubled }}', 'variable-plain', 'doubled'],
  ],
  'svelte-component': [['export', 'keyword'], ['each', 'keyword'], ['color', 'type']],
  'markdown-fences': [['const', 'keyword'], ['#345', 'punctuation', '#'], ['345', 'number']],
  'javascript-regexp': [['^', 'keyword'], ['|', 'keyword'], ['+', 'keyword']],
  'javascript-nested-templates': [['items.map', 'title-function', 'map'], ['item, i', 'variable-parameter', 'item'], ['#', 'string']],
  'bash-expansion': [['$*', 'literal'], ['$#', 'literal'], ['$$', 'literal'], ['$?', 'literal'], ['$@', 'variable-parameter'], ['$1', 'variable-parameter']],
  'html-embedded': [['button', 'tag'], ['const', 'keyword'], ['036', 'number']],
  'markdown-list-embedded': [
    ['1.', 'punctuation'], ['42', 'text'], ['false', 'text'], ['123', 'text'], ['`name`', 'text', 'name'],
    ['f"{', 'keyword', 'f'], ['user.name', 'attribute', 'name'], ['print', 'title-function-builtin'],
    ['text\nfalse', 'text', 'false'], ['true', 'literal'],
  ],
  'markdown-html-embedded': [
    ['`const`', 'text', 'const'], ['<article>123', 'text', '123'], ['amount = 123', 'number', '123'],
    ['color', 'type'], ['toFixed', 'title-function'],
  ],
  'vue-prose-expression': [['ready = true', 'literal', 'true'], ['"true"', 'string', 'true'], ['false', 'text'], ['123', 'text']],
  'svelte-prose-expression': [['>true<', 'text', 'true'], ['{true}', 'literal', 'true'], ['>123<', 'text', '123'], ['+ 123', 'number', '123']],
  'tsx-prose-expression': [['>123<', 'text', '123'], ['{123}', 'number', '123'], ['"false"', 'string', 'false'], [': false', 'literal', 'false']],
}

const checkRoles = (id, text, payload, checks) => {
  for (const [context, role, token = context] of checks) {
    const location = text.indexOf(context)
    assert.ok(location >= 0 && context.includes(token), `${id}: missing ${context}`)
    const start = location + context.indexOf(token)
    const range = payload.ranges.find(([, from, to]) => from <= start && to >= start + token.length)
    assert.ok(range, `${id}: missing range for ${token}`)
    assert.equal(payload.scopes[range[0]], 'hl-shiki-role-' + role, `${id}: ${token} in ${context}`)
  }
}

for (const id of Object.keys(expectedRoles)) assert.ok(fixtures.some(f => f.id === id), `Missing holdout: ${id}`)
for (const { id, lang, code } of cases) {
  const { payload: color, normalizedCode: text } = renderOnePayload(mdShikiColor, lang, code)
  const { payload: role } = renderOnePayload(mdShikiRole, lang, code)
  if (expectedRoles[id]) checkRoles(id, text, role, expectedRoles[id])
  assert.equal(role.scopeStyles, undefined, `${id}: role colors must come from CSS`)
  const reference = readPayload(color)
  const candidate = readPayload(role, roleColors)
  const p = compareColors({ text, colors: reference.colors }, candidate)
  baseline?.record(id, lang, text, candidate, p)
  if (id.startsWith('matrix-')) continue
  metricsRole.push(p)

  if (!baseline) console.log(`${id} (${lang}): role=${formatPct(p.nonWhitespace)} [all role=${formatPct(p.all)}]`)
}

// Minimal pairs isolate a literal separator from an accessor in the same string.
for (const [lang, code, checks] of [
  ['ruby', 'puts "#{user.name}.#{user.id}"', [
    ['user.name', 'punctuation', '.'], ['}.#', 'string', '.'],
  ]],
  ['python', 'label = f"{user.name}.{value}" or "none"', [
    ['"{', 'string', '"'], ['}"', 'string', '"'], ['user.name', 'punctuation', '.'],
    ['}.{', 'string', '.'], ['or', 'keyword'], ['"none', 'punctuation', '"'],
  ]],
  ['typescript', 'const ok = items.length > 0', [['length', 'variable-property']]],
  ['java', 'import java.util.*; int x = 2 * 3;', [['.*', 'literal', '*'], ['2 *', 'punctuation', '*']]],
]) {
  const { payload } = renderOnePayload(mdShikiRole, lang, code)
  checkRoles(lang, code, payload, checks)
}
shikiHighlighter.dispose()

const avg = (list, key) => list.reduce((acc, x) => acc + x[key], 0) / (list.length || 1)
const avgAll = avg(metricsRole, 'all')
const avgNw = avg(metricsRole, 'nonWhitespace')
const minNw = metricsRole.reduce((acc, x) => Math.min(acc, x.nonWhitespace), 1)

console.log(`summary: ${metricsRole.length} holdouts, role non-ws=${formatPct(avgNw)} all=${formatPct(avgAll)} min=${formatPct(minNw)}`)
// Role mode is a CSS-managed role classifier, not a full Shiki scope taxonomy
// clone. Gate the practical average near the 95% target, but do not require
// every language to reach 95% because some grammars expose coarse scopes.
assert.ok(avgNw >= 0.95, `holdout average role non-whitespace parity is too low: ${avgNw}`)
assert.ok(minNw >= 0.85, `holdout minimum role non-whitespace parity is too low: ${minNw}`)
baseline?.compareBaseline(process.argv.includes('--update'))
console.log('Test: custom-highlight-provider-role-holdout-parity >>>')
