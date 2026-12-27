import assert from 'assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mdit from 'markdown-it'
import mditAttrs from '@peaceroad/markdown-it-attrs'
import highlightjs from 'highlight.js'
import { createHighlighter } from 'shiki'

import mditRendererFence, {
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
} from '../../index.js'
import {
  createRfColorHighlightjsCustomHighlightOptions,
  createRfColorShikiCustomHighlightOptions,
  createRfColorShikiRoleCustomHighlightOptions,
  rfColorShikiRoleScopeColorVars,
  rfColorShikiTheme,
  rfColorShikiThemeName,
  rfColorSyntaxCssVars,
  rfColorThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
import {
  createRfMonochromeShikiTheme,
  rfMonochromeShikiTheme,
  rfMonochromeShikiThemeName,
  rfMonochromeThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome'
import { prewarmShikiHighlighter } from './shiki-prewarm.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const packageJsonPath = path.join(__dirname, '../../package.json')
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
const readCssWithImports = (filePath, seen = new Set()) => {
  const normalizedPath = path.resolve(filePath)
  if (seen.has(normalizedPath)) return ''
  seen.add(normalizedPath)
  const css = fs.readFileSync(normalizedPath, 'utf8')
  return css.replace(/@import\s+["']([^"']+)["'];/g, (_match, importPath) => {
    return readCssWithImports(path.resolve(path.dirname(normalizedPath), importPath), seen)
  })
}

const presetCssPath = path.join(__dirname, '../../theme/rf-color/index.css')
const presetCss = readCssWithImports(presetCssPath)
const monochromeCssPath = path.join(__dirname, '../../theme/rf-monochrome/index.css')
const monochromeCss = readCssWithImports(monochromeCssPath)

assert.strictEqual(rfColorThemeName, 'rf-color', 'theme export should expose stable preset name')
assert.strictEqual(rfColorShikiThemeName, rfColorThemeName, 'Shiki theme name should match preset name')
assert.strictEqual(rfColorShikiTheme.name, rfColorThemeName, 'Shiki theme object name should match preset name')
assert.strictEqual(rfMonochromeThemeName, 'rf-monochrome', 'monochrome theme export should expose stable preset name')
assert.strictEqual(rfMonochromeShikiThemeName, rfMonochromeThemeName, 'monochrome Shiki theme name should match preset name')
assert.strictEqual(rfMonochromeShikiTheme.name, rfMonochromeThemeName, 'monochrome Shiki theme object name should match preset name')
assert.strictEqual(rfColorSyntaxCssVars.keyword, 'var(--rf-syntax-keyword)', 'syntax var map should expose keyword CSS var')
assert.ok(rfColorShikiRoleScopeColorVars['hl-shiki-role-keyword'], 'role scope color map should include hl-shiki-role-keyword')
assert.ok(presetCss.includes('::highlight(hl-shiki-role-keyword)'), 'preset CSS should style Shiki role keyword highlight scope')
assert.ok(presetCss.includes('::highlight(hl-hljs-keyword)'), 'preset CSS should style highlight.js keyword highlight scope')
assert.ok(presetCss.includes('.hljs-keyword'), 'preset CSS should style highlight.js markup classes')
assert.ok(presetCss.includes('pre:has(> samp)'), 'preset CSS should include samp block styling')
assert.ok(presetCss.includes('[data-pre-start] .pre-line'), 'preset CSS should include line-number layout')
assert.ok(presetCss.includes('.pre-wrapper-line-notes .pre-line-note'), 'preset CSS should include line-notes layout')
assert.ok(presetCss.includes('color-scheme: var(--rf-code-color-scheme)'), 'preset CSS should scope UA color scheme to code surfaces')
for (const css of [presetCss, monochromeCss]) {
  assert.ok(css.includes('@container rf-line-notes'))
  assert.ok(css.includes('grid-template-rows: subgrid'))
  assert.doesNotMatch(css, /position-anchor:|anchor\(right\)/)
  for (const [scope, feature] of [['pre-lines-emphasis', 'emphasis'], ['pre-line-comment', 'comment']]) {
    const variable = '--rf-line-' + feature + '-bg'
    const defaults = [...css.matchAll(new RegExp(variable + ':\\s*([^;]+);', 'g'))].map(match => match[1])
    assert.deepStrictEqual(defaults, ['transparent'], variable + ' should be opt-in on all surfaces')
    assert.ok(css.split('.' + scope + ' {')[1]?.split('}')[0].includes('background-color: var(' + variable + ')'))
  }
  assert.match(css, /\.pre-lines-emphasis\s*\{[^}]*border-inline-start:/)
  assert.match(css, /\[data-pre-start\]:where\(:has\(\.pre-line\)\) \.pre-lines-emphasis\s*\{\s*display: block;/)
  assert.match(css, /\[data-pre-start\]:where\(:has\(\.pre-line\)\)\s*\{\s*white-space: normal;/)
  assert.doesNotMatch(css, /text-shadow\s*:|::highlight\(hl-pre-lines-emphasis/, 'use only the shared wrapper for line emphasis')
  for (const suffix of ['', '-v-light', '-v-dark']) {
    const selector = `::highlight(hl-pre-line-comment${suffix})`
    const declarations = css.split(selector)[1]?.split('}')[0]
    assert.ok(declarations?.includes('background-color: var(--rf-line-comment-bg)'), selector)
    assert.match(declarations, /\scolor: var\(--rf-syntax-comment\)/)
  }
}
assert.ok(presetCss.includes('::highlight(hl-hljs-meta-prompt)'))
for (const rootBlock of presetCss.matchAll(/:root\s*\{([\s\S]*?)\}/g)) {
  assert.ok(!/^\s*color-scheme\s*:/m.test(rootBlock[1]), 'preset CSS should not set document-wide color-scheme')
}
assert.ok(monochromeCss.includes('.hljs-keyword'), 'monochrome CSS should style highlight.js keyword classes')
assert.match(monochromeCss, /@media print\s*\{[^}]*--rf-samp-fg: #000;/, 'print terminals should remain readable without backgrounds')
assert.ok(monochromeCss.includes('.hljs-title.function_'), 'monochrome CSS should explicitly neutralize highlight.js function title classes')
assert.ok(monochromeCss.includes('--rf-monochrome-strong-font-weight: 700'), 'monochrome CSS should expose structural font weight')
assert.ok(monochromeCss.includes('font-weight: var(--rf-monochrome-strong-font-weight, 700)'), 'monochrome CSS should use the structural font-weight variable')
assert.ok(monochromeCss.includes('--rf-monochrome-normal-font-weight: 400'), 'monochrome CSS should expose normal font weight')
assert.ok(monochromeCss.includes('font-weight: var(--rf-monochrome-normal-font-weight, 400)'), 'monochrome CSS should keep method-like titles at the configurable normal weight')
assert.ok(monochromeCss.includes('--rf-monochrome-comment-font-style: italic'), 'monochrome CSS should default comments to italic')
assert.ok(monochromeCss.includes('--rf-monochrome-meta-font-style: normal'), 'monochrome CSS should keep metadata distinct from italic comments by default')
assert.ok(monochromeCss.includes('font-style: var(--rf-monochrome-comment-font-style, italic)'), 'monochrome CSS should allow CJK-heavy sites to disable italic comments')
assert.ok(monochromeCss.includes('.hljs-comment:lang(ja)'), 'monochrome CSS should normalize highlight.js comments for inherited Japanese language')
assert.ok(monochromeCss.includes('span[style*="--rf-monochrome-comment"]:is(:lang(ja), :lang(zh), :lang(ko))'), 'monochrome CSS should normalize Shiki comment italics for inherited Japanese language')
assert.doesNotMatch(monochromeCss, /text-decoration[^;]*underline/, 'monochrome CSS should avoid underline by default')
assert.strictEqual(createRfMonochromeShikiTheme({ name: 'mono-x' }).name, 'mono-x', 'monochrome Shiki theme factory should allow a custom name')
assert.strictEqual(packageJson.exports['./theme'], undefined, 'package should not expose an ambiguous theme JS helper entry')
assert.ok(packageJson.exports['./theme/rf-color'], 'package should expose the rf-color JS helper entry')
assert.deepStrictEqual(
  Object.keys(packageJson.exports).filter(name => name.startsWith('./theme/rf-') && name.endsWith('.css')).sort(),
  ['rf-color-kohaku', 'rf-color-ruri', 'rf-color-syu', 'rf-monochrome-usuzumi', 'rf-monochrome'].map(name => './theme/' + name + '.css'),
  'expose exactly the five complete preset stylesheets',
)
assert.ok(packageJson.exports['./theme/rf-color/*'], 'package should expose rf-color split theme files via a pattern')
assert.ok(packageJson.exports['./theme/line-number.css'], 'package should expose theme-neutral line-number CSS')
assert.ok(packageJson.exports['./theme/line-notes.css'], 'package should expose theme-neutral line-notes CSS')
assert.ok(packageJson.exports['./theme/rf-monochrome'], 'package should expose the rf-monochrome JS helper entry')
assert.ok(packageJson.exports['./theme/rf-monochrome/*'], 'package should expose rf-monochrome split theme files via a pattern')
assert.strictEqual(packageJson.exports['./theme/renderer-fence.css'], undefined, 'package should not expose unreleased legacy theme aliases')
assert.strictEqual(packageJson.exports['./theme/renderer-fence/*'], undefined, 'package should not expose unreleased legacy theme patterns')

{
  const highlighter = { codeToTokens: () => [] }
  const roleOptions = createRfColorShikiRoleCustomHighlightOptions({
    highlighter,
    includeScopeStyles: true,
    shikiScopeMode: 'color',
    transport: 'inline-script',
  })
  assert.strictEqual(roleOptions.provider, 'shiki', 'role helper should select the Shiki provider')
  assert.strictEqual(roleOptions.highlighter, highlighter, 'role helper should forward the highlighter')
  assert.strictEqual(roleOptions.shikiScopeMode, 'role', 'role helper should enforce role mode')
  assert.strictEqual(roleOptions.includeScopeStyles, false, 'role helper should enforce CSS-managed styles')
  assert.strictEqual(roleOptions.transport, 'inline-script', 'role helper should preserve unrelated overrides')
}

const canonicalThemeRoles = [
  'keyword',
  'string',
  'number',
  'comment',
  'type',
  'title',
  'variable',
  'literal',
  'tag',
  'attribute',
  'punctuation',
  'meta',
]

for (const role of canonicalThemeRoles) {
  const cssVar = `--rf-syntax-${role}`
  assert.strictEqual(
    rfColorSyntaxCssVars[role],
    `var(${cssVar})`,
    `syntax var map should expose ${role} CSS var`,
  )
  assert.ok(presetCss.includes(cssVar), `preset CSS should define or use ${cssVar}`)
}

for (const [scopeName, colorVar] of Object.entries(rfColorShikiRoleScopeColorVars)) {
  assert.ok(presetCss.includes(`::highlight(${scopeName})`), `preset CSS should style ${scopeName}`)
  assert.ok(presetCss.includes(colorVar), `preset CSS should include color var ${colorVar} for ${scopeName}`)
}

const shikiHighlighter = await createHighlighter({
  themes: [rfColorShikiTheme, 'github-dark'],
  langs: ['javascript', 'typescript', 'python', 'json', 'rust'],
})
prewarmShikiHighlighter(shikiHighlighter, [
  { lang: 'javascript', code: 'const a = 1\nconsole.log(a)\n' },
  { lang: 'typescript', code: 'type User = { id: number }\nconst u: User = { id: 1 }\n' },
  { lang: 'python', code: 'def inc(x):\n    return x + 1\n' },
  { lang: 'json', code: '{ "ok": true, "n": 1 }\n' },
], rfColorShikiThemeName, { includeExplanation: true })

const monochromeHighlighter = await createHighlighter({
  themes: [rfMonochromeShikiTheme],
  langs: ['javascript', 'bash', 'typescript', 'css', 'yaml', 'json', 'rust'],
})
for (const [lang, input] of [['javascript', '#!/usr/bin/env node\n// note'], ['bash', '#!/bin/bash\n# note']]) {
  const [shebang, comment] = monochromeHighlighter.codeToHtml(input, { lang, theme: rfMonochromeShikiThemeName }).split('\n')
  assert.doesNotMatch(shebang, /font-style:italic|font-weight:bold/, lang)
  assert.match(comment, /font-style:italic/, lang)
}
// Inspect the token containing each source offset. Shiki can coalesce
// adjacent tokens with identical settings, especially in a single-ink theme.
for (const [lang, source, strong, regular] of [
  ['javascript', 'const book = new Book()', ['const', 'new'], ['=']],
  ['typescript', 'const small = (n: number) => n < 10', ['const', 'number'], [':', '=>', '<']],
  ['json', '{"pages": 120, "draft": false}', ['pages', 'draft'], ['120', 'false', ':']],
  ['yaml', 'draft: false', ['draft'], [':', 'false']],
  ['css', '.book { gap: 1rem }', ['gap'], ['rem', ':']],
  ['rust', 'fn id(s: &str) -> &str { s }', ['fn'], [':', '&', '->']],
]) {
  const [line] = monochromeHighlighter.codeToTokens(source, { lang, theme: rfMonochromeShikiThemeName }).tokens
  for (const part of [...strong, ...regular]) {
    const offset = source.indexOf(part)
    const token = line.find(t => t.offset <= offset && offset < t.offset + t.content.length)
    assert.ok(token, lang + ' ' + part)
    assert.equal(Boolean(token.fontStyle & 2), strong.includes(part), lang + ' ' + part + ' weight')
  }
}
const monochromeHtml = monochromeHighlighter.codeToHtml('const x = "hi" // note', {
  lang: 'javascript',
  theme: rfMonochromeShikiThemeName,
})
const monochromeMethodHtml = monochromeHighlighter.codeToHtml('class A {\n  constructor() {}\n  ok() { const value = 1; return value }\n}', {
  lang: 'javascript',
  theme: rfMonochromeShikiThemeName,
})
assert.ok(monochromeHtml.includes('color:currentColor'), 'monochrome Shiki theme should use inherited text color')
assert.ok(monochromeHtml.includes('font-weight:bold'), 'monochrome Shiki theme should make structural syntax bold')
assert.ok(monochromeHtml.includes('font-style:italic'), 'monochrome Shiki theme should make comments italic')
assert.ok(!monochromeHtml.includes('text-decoration'), 'monochrome Shiki theme should avoid underline by default')
assert.ok(monochromeMethodHtml.includes('font-weight:bold">  constructor'), 'monochrome Shiki theme may keep constructor-like storage tokens structural and bold')
assert.ok(monochromeMethodHtml.includes('font-weight:bold">const'), 'monochrome Shiki theme should keep declarations inside methods bold')
assert.ok(monochromeMethodHtml.includes('font-weight:bold">return'), 'monochrome Shiki theme should keep control keywords bold')

{
  const noBoldTheme = createRfMonochromeShikiTheme({
    name: 'mono-regular-structure',
    structuralFontStyle: '',
  })
  const noBoldHighlighter = await createHighlighter({
    themes: [noBoldTheme],
    langs: ['javascript'],
  })
  const noBoldHtml = noBoldHighlighter.codeToHtml('const value = 1', {
    lang: 'javascript',
    theme: 'mono-regular-structure',
  })
  assert.ok(!noBoldHtml.includes('font-weight:bold'), 'monochrome Shiki theme should allow regular-weight structural tokens')
}

{
  const noItalicCommentTheme = createRfMonochromeShikiTheme({
    name: 'mono-cjk-comments',
    commentFontStyle: '',
  })
  const noItalicCommentHighlighter = await createHighlighter({
    themes: [noItalicCommentTheme],
    langs: ['javascript'],
  })
  const noItalicCommentHtml = noItalicCommentHighlighter.codeToHtml('// 日本語コメント', {
    lang: 'javascript',
    theme: 'mono-cjk-comments',
  })
  assert.match(noItalicCommentHtml, /<pre[^>]+--rf-monochrome-bg/)
  assert.match(noItalicCommentHtml, /<span[^>]+--rf-monochrome-comment/)
  assert.ok(!noItalicCommentHtml.includes('font-style:italic'), 'monochrome Shiki theme should allow non-italic comments for CJK-heavy samples')
}

const createMd = (customHighlight) => {
  return mdit({ html: true, langPrefix: 'language-' })
    .use(mditAttrs)
    .use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight,
    })
}

const mdShikiColor = createMd(createRfColorShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  shikiScopeMode: 'color',
}))

const mdShikiSemantic = createMd(createRfColorShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  includeScopeStyles: false,
  shikiScopeMode: 'semantic',
}))

const mdShikiRole = createMd(createRfColorShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  includeScopeStyles: false,
  shikiScopeMode: 'role',
}))

const mdHljs = createMd(createRfColorHighlightjsCustomHighlightOptions({
  hljs: highlightjs,
}))

const mdCustom = createMd({
  provider: 'custom',
  getRanges: (code) => ({
    ranges: [
      { scope: 'unsafe.scope name', start: 0, end: Math.min(5, code.length), style: { color: '#ff0000', fontWeight: '700' } },
      { scope: 'n2', start: Math.max(0, code.length - 3), end: code.length },
    ],
  }),
})

const mdCustomIndexed = createMd({
  provider: 'custom',
  getRanges: () => ({
    scopes: ['keyword', 'string'],
    scopeStyles: [
      { color: '#111111' },
      { textDecoration: 'underline' },
    ],
    ranges: [
      [0, 0, 5],
      [1, 6, 9],
    ],
  }),
})

const scopeNameReg = /^[A-Za-z_][A-Za-z0-9_-]*$/
const allowedStyleKeys = new Set(['color', 'backgroundColor', 'textDecoration', 'textShadow'])

const renderPayload = (md, lang, code) => {
  const normalized = String(code || '').endsWith('\n') ? String(code || '') : String(code || '') + '\n'
  const markdown = `\`\`\`${lang}\n${normalized}\`\`\`\n`
  const env = {}
  const html = md.render(markdown, env)
  const map = env.rendererFenceCustomHighlights || {}
  const ids = Object.keys(map)
  assert.strictEqual(ids.length, 1, `expected one payload block for ${lang}`)
  return { payload: map[ids[0]], text: normalized, html }
}

// A change in grammar can move a type to the keyword color in both modes.
// Check the intended role and its markup color at the source offset.
{
  const source = 'fn show(s: &str, n: i32) { let ok: bool = true; }'
  const { payload } = renderPayload(mdShikiRole, 'rust', source)
  const [tokens] = shikiHighlighter.codeToTokens(source, { lang: 'rust', theme: rfColorShikiThemeName }).tokens
  for (const part of ['str', 'i32', 'bool', 'fn', 'let']) {
    const role = 'hl-shiki-role-' + (part === 'fn' || part === 'let' ? 'keyword' : 'type-name')
    const start = source.indexOf(part)
    const range = payload.ranges.find(([, from, to]) => from <= start && to >= start + part.length)
    assert.equal(payload.scopes[range?.[0]], role, part)
    const token = tokens.find(t => t.offset <= start && start < t.offset + t.content.length)
    assert.equal(token?.color, rfColorShikiRoleScopeColorVars[role], part)
  }
}

const validatePayloadContract = (label, payload, text) => {
  assert.ok(payload && typeof payload === 'object', `${label}: payload is required`)
  assert.strictEqual(payload.v, customHighlightPayloadSchemaVersion, `${label}: schema version mismatch`)
  assert.ok(customHighlightPayloadSupportedVersions.includes(payload.v), `${label}: unsupported payload version`)
  assert.strictEqual(payload.offsetEncoding, 'utf16', `${label}: offsetEncoding must be utf16`)
  assert.strictEqual(payload.newline, 'lf', `${label}: newline must be lf`)
  assert.strictEqual(payload.textLength, text.length, `${label}: textLength mismatch`)
  assert.ok(Array.isArray(payload.scopes), `${label}: scopes must be array`)
  assert.ok(Array.isArray(payload.ranges), `${label}: ranges must be array`)

  const seenScopes = new Set()
  for (let i = 0; i < payload.scopes.length; i++) {
    const scope = payload.scopes[i]
    assert.strictEqual(typeof scope, 'string', `${label}: scope must be string at ${i}`)
    assert.ok(scope.length > 0, `${label}: scope should not be empty at ${i}`)
    assert.ok(scopeNameReg.test(scope), `${label}: invalid scope name format "${scope}"`)
    assert.ok(!seenScopes.has(scope), `${label}: duplicate scope name "${scope}"`)
    seenScopes.add(scope)
  }

  if (payload.scopeStyles !== undefined) {
    assert.ok(Array.isArray(payload.scopeStyles), `${label}: scopeStyles must be array when present`)
    assert.strictEqual(payload.scopeStyles.length, payload.scopes.length, `${label}: scopeStyles length mismatch`)
    for (let i = 0; i < payload.scopeStyles.length; i++) {
      const style = payload.scopeStyles[i]
      if (!style) continue
      assert.ok(typeof style === 'object', `${label}: scopeStyles entry must be object/null at ${i}`)
      for (const key of Object.keys(style)) {
        assert.ok(allowedStyleKeys.has(key), `${label}: unsupported style key "${key}"`)
        assert.strictEqual(typeof style[key], 'string', `${label}: style value must be string for ${key}`)
      }
    }
  }

  for (let i = 0; i < payload.ranges.length; i++) {
    const tuple = payload.ranges[i]
    assert.ok(Array.isArray(tuple), `${label}: range tuple must be array at ${i}`)
    assert.ok(tuple.length >= 3, `${label}: range tuple length must be >= 3 at ${i}`)
    const scopeIdx = tuple[0]
    const start = tuple[1]
    const end = tuple[2]
    assert.ok(Number.isSafeInteger(scopeIdx), `${label}: invalid scope index at ${i}`)
    assert.ok(scopeIdx >= 0 && scopeIdx < payload.scopes.length, `${label}: scope index out of bounds at ${i}`)
    assert.ok(Number.isSafeInteger(start) && Number.isSafeInteger(end), `${label}: start/end must be integers at ${i}`)
    assert.ok(start >= 0 && end > start && end <= payload.textLength, `${label}: invalid range bounds at ${i}`)
  }
}

const samples = [
  { lang: 'javascript', code: 'const a = 1\nconsole.log(a)' },
  { lang: 'typescript', code: 'type User = { id: number }\nconst u: User = { id: 1 }' },
  { lang: 'python', code: 'def inc(x):\n    return x + 1' },
  { lang: 'json', code: '{ "ok": true, "n": 1 }' },
]

const providers = [
  { name: 'shiki-color', md: mdShikiColor, scopePrefix: 'hl-shiki-' },
  { name: 'shiki-semantic', md: mdShikiSemantic, scopePrefix: 'hl-shiki-' },
  { name: 'shiki-role', md: mdShikiRole, scopePrefix: 'hl-shiki-role-' },
  { name: 'hljs', md: mdHljs, scopePrefix: 'hl-hljs-' },
]

console.log('===========================================================')
console.log('custom-highlight-provider-contract')

for (const provider of providers) {
  for (const sample of samples) {
    const rendered = renderPayload(provider.md, sample.lang, sample.code)
    const label = `${provider.name}:${sample.lang}`
    validatePayloadContract(label, rendered.payload, rendered.text)
    for (const scope of rendered.payload.scopes) {
      assert.ok(scope.startsWith(provider.scopePrefix), `${label}: unexpected scope prefix "${scope}"`)
    }
  }
}

{
  const md = createMd({ provider: 'custom', getRanges: () => [] })
  const { payload, html } = renderPayload(md, 'js {em-lines="2-3" comment-mark="#"}', '😀\n # a\n\n# b')
  assert.ok(html.includes('>😀\n<span class="pre-lines-emphasis"> # a\n\n</span># b\n</code>'))
  assert.deepStrictEqual(payload.scopes, ['hl-pre-lines-emphasis', 'hl-pre-line-comment'])
  assert.deepStrictEqual(payload.ranges, [[0, 3, 8], [1, 3, 7], [1, 9, 12]])

  const samp = renderPayload(md, 'samp {em-lines="1,3"}', '<&😀\nplain\n\n')
  assert.ok(samp.html.includes('><span class="pre-lines-emphasis">&lt;&amp;😀\n</span>plain\n<span class="pre-lines-emphasis">\n</span></samp>'))
  assert.deepStrictEqual(samp.payload.ranges, [[0, 0, 4]], 'a blank line gets a wrapper without an empty range')
}

{
  for (const scopes of [['a b', 'a.b', 'a-b-2'], ['a-b-2', 'a b', 'a.b']]) {
    const md = createMd({
      provider: 'custom',
      getRanges: () => scopes.map((scope, i) => [scope, i, i + 1]),
    })
    const { payload, text } = renderPayload(md, 'js', 'abc')
    validatePayloadContract('custom:scope-name-collisions', payload, text)
  }
}

{
  let classifierStyle
  const md = createMd({
    provider: 'shiki',
    shikiScopeMode: 'role',
    includeScopeStyles: false,
    highlighter: {
      codeToTokens: () => [[{ content: 'const', scope: 'source.javascript', color: '#abc', fontStyle: 4 }]],
    },
    shikiRoleClassifier(_scope, _token, { style }) {
      classifierStyle = style
    },
    fallbackOn: [],
  })
  const { payload } = renderPayload(md, 'constructor', 'const')
  assert.deepStrictEqual(classifierStyle, { color: '#abc', textDecoration: 'underline' })
  assert.deepStrictEqual(payload.scopes, ['hl-shiki-role-keyword'])
  assert.strictEqual(payload.scopeStyles, undefined)
}

for (const defaultVariant of [undefined, 'dark']) {
  const calls = []
  const md = createMd({
    provider: 'shiki',
    highlighter: {
      codeToTokens(code, options) {
        calls.push(options.theme)
        return shikiHighlighter.codeToTokens(code, options)
      },
    },
    theme: { light: rfColorShikiThemeName, dark: 'github-dark', default: defaultVariant },
    shikiScopeMode: 'role',
    includeScopeStyles: false,
    fallbackOn: [],
  })
  const { payload } = renderPayload(md, 'javascript', 'const n = 1')
  assert.deepStrictEqual(calls, [defaultVariant === 'dark' ? 'github-dark' : rfColorShikiThemeName])
  assert.ok(payload.scopes.includes('hl-shiki-role-keyword'))
  assert.strictEqual(payload.scopeStyles, undefined)
  assert.strictEqual(payload.variants, undefined)
}

// The HTML bridge must honor attribute boundaries and decoded UTF-16 offsets.
{
  const md = createMd({
    provider: 'hljs',
    fallbackOn: [],
    hljsHighlight: () => '<pre><code>&#X1F600;<span\tdata-class="wrong" title="a > b" CLASS="hljs-keyword">if</span><br/>'
      + '<span title=" class=bogus" class="hljs-string">&#34;x&#x22;</span></code></pre>',
  })
  const { payload } = renderPayload(md, 'js', '😀if\n"x"')
  assert.deepStrictEqual(payload.scopes, ['hl-hljs-keyword', 'hl-hljs-string'])
  assert.deepStrictEqual(payload.ranges, [[0, 2, 4], [1, 5, 8]])
}

// Only the built-in providers use defaultLang. Preserve the author's
// language (including its absence) in the HTML and payload.
for (const provider of ['shiki', 'hljs', 'custom']) {
  const calls = []
  const md = createMd({
    provider, defaultLang: 'js', fallbackOn: [],
    highlighter: { codeToTokens(code, { lang }) { calls.push(lang); return [[{ content: code }]] } },
    hljsHighlight(code, lang) { calls.push(lang); return code },
    getRanges(code, lang) { calls.push(lang); return [] },
  })
  const unnamed = renderPayload(md, '', 'abc')
  assert.doesNotMatch(unnamed.html, /language-js/)
  assert.strictEqual(unnamed.payload.lang, '')
  assert.strictEqual(renderPayload(md, 'ts', 'abc').payload.lang, 'ts')
  assert.deepStrictEqual(calls, [provider === 'custom' ? '' : 'js', 'ts'])
}

// Sharing a name is enough only when all the normalized style fields agree.
{
  const styles = [
    { color: '#123' }, { color: '#123', backgroundColor: '#fff' }, null,
    { textDecoration: 'underline' }, { textShadow: '0 0 1px' },
  ]
  const order = [0, 1, 2, 3, 4, 2, 1, 0, 0]
  const getRanges = () => order.map((idx, i) => ['--3.value--', i, i + 1, { ...styles[idx], unused: i }])
  const md = createMd({ provider: 'custom', getRanges, scopePrefix: '!--test.--', fallbackOn: [] })
  const { payload } = renderPayload(md, 'js', '123456789')
  assert.deepStrictEqual(payload.scopeStyles, styles)
  assert.deepStrictEqual(payload.scopes, styles.map((_, i) => 'test-x-3-value' + (i ? '-' + (i + 1) : '')))
  assert.deepStrictEqual(payload.ranges, [
    [0, 0, 1], [1, 1, 2], [2, 2, 3], [3, 3, 4], [4, 4, 5], [2, 5, 6], [1, 6, 7], [0, 7, 9],
  ])
}

// Both custom ranges and the highlight.js range bridge honor the style policy.
for (const provider of ['custom', 'hljs']) {
  const render = (result, includeScopeStyles) => {
    const md = createMd({
      provider, includeScopeStyles, fallbackOn: [],
      [provider === 'hljs' ? 'hljsHighlight' : 'getRanges']: () => result,
    })
    return renderPayload(md, 'js', 'ab').payload
  }
  const indexed = render({
    scopes: ['token'],
    scopeStyles: [{ color: '#abc' }],
    ranges: [[0, 0, 1], { scope: 0, start: 1, end: 2, style: { textDecoration: 'underline' } }],
  }, true)
  assert.deepStrictEqual(indexed.scopeStyles, [{ color: '#abc' }, { textDecoration: 'underline' }], provider)
  assert.deepStrictEqual(indexed.ranges, [[0, 0, 1], [1, 1, 2]], provider)
  let rangeReads = 0
  let scopeReads = 0
  let colorReads = 0
  const lazy = render({
    scopes: Object.defineProperty([], 0, { get() { scopeReads++; return 'token' } }),
    scopeStyles: [{ get color() { colorReads++; return '#abc' } }],
    get ranges() { rangeReads++; return [[0, 0, 1]] },
    get _emitter() { assert.fail('explicit ranges must take priority') },
  }, true)
  assert.deepEqual(lazy.scopes, ['hl-token'])
  assert.deepEqual(lazy.scopeStyles, [{ color: '#abc' }])
  assert.equal(rangeReads, 1)
  assert.equal(scopeReads, 1)
  assert.equal(colorReads, 1)
  const direct = render([['token', 0, 1, { color: '#abc' }]], true)
  assert.deepStrictEqual(direct.scopeStyles, [{ color: '#abc' }], provider)

  const cssOnly = render({
    get scopeStyles() { assert.fail('unused scope styles') },
    ranges: [
      { scope: 'token', start: 0, end: 1, get style() { assert.fail('unused inline style') } },
      ['token', 1, 2, { color: '#123' }],
    ],
  }, false)
  assert.deepStrictEqual(cssOnly.ranges, [[0, 0, 2]], provider)
  assert.strictEqual(cssOnly.scopeStyles, undefined, provider)
  for (const index of [-1, 1, 0.5, NaN]) {
    const result = { scopes: ['token'], ranges: [[index, 0, 1]] }
    assert.throws(() => render(result, false), /Invalid scope index/, provider)
    result.ranges = [{ scope: index, start: 0, end: 1 }]
    assert.throws(() => render(result, true), /Invalid scope index/, provider)
  }
  assert.throws(() => render({ scopes: [null], ranges: [[0, 0, 1]] }, false), /Invalid scope index/)
  assert.deepEqual(render({ scopes: [], ranges: [['token', 0, 1]] }, false).scopes, ['hl-token'])
}

{
  const calls = []
  const md = createMd({
    provider: 'shiki',
    theme: { light: 'same', dark: 'same', default: 'dark' },
    shikiRoleLangAliases: { get js() { assert.fail('non-role mode must not resolve aliases') } },
    highlighter: {
      codeToTokens(code, options) {
        calls.push(options.theme)
        return [[{ content: 'x', color: '#123' }]]
      },
    },
    fallbackOn: [],
  })
  const { payload, html } = renderPayload(md, 'js {em-lines=1}', 'x')
  assert.ok(html.includes('><span class="pre-lines-emphasis">x\n</span></code>'))
  assert.deepStrictEqual(calls, ['same'])
  assert.strictEqual(payload.defaultVariant, 'dark')
  assert.deepStrictEqual(payload.variants, { dark: {}, light: {} })
  assert.deepStrictEqual(payload.ranges, [[0, 0, 1], [1, 0, 1]])
}

{
  const rendered = renderPayload(mdCustom, 'javascript', 'const x = 1')
  validatePayloadContract('custom:javascript', rendered.payload, rendered.text)
  assert.ok(rendered.payload.scopes.some((name) => name.includes('unsafe-scope-name')), 'custom scope should be sanitized')
}

{
  const rendered = renderPayload(mdCustomIndexed, 'javascript', 'const x = "hi"')
  validatePayloadContract('custom-indexed:javascript', rendered.payload, rendered.text)
  assert.ok(rendered.payload.scopes.includes('hl-keyword'), 'indexed custom provider should resolve numeric scope names')
  assert.ok(rendered.payload.scopes.includes('hl-string'), 'indexed custom provider should resolve all numeric scope names')
  const keywordIdx = rendered.payload.scopes.indexOf('hl-keyword')
  const stringIdx = rendered.payload.scopes.indexOf('hl-string')
  assert.strictEqual(rendered.payload.scopeStyles[keywordIdx].color, '#111111', 'indexed custom provider should preserve array scopeStyles')
  assert.strictEqual(rendered.payload.scopeStyles[stringIdx].textDecoration, 'underline', 'indexed custom provider should preserve array textDecoration style')
}

// Test offsets without and with Shiki offsets, including a non-BMP code point,
// a mixed token and whitespace the author may want to style explicitly.
{
  const code = 'x \t🌱\n  x \u00a0\n'
  const lines = [
    [{ content: 'x', scope: 'variable.other.js' }, { content: ' \t' }, { content: '🌱', scope: 'string.quoted.js' }],
    [{ content: '  ' }, { content: 'x ', scope: 'variable.other.js' }, { content: '\u00a0' }],
  ]
  const options = createRfColorShikiRoleCustomHighlightOptions({ highlighter: { codeToTokens: () => lines } })
  const compact = { ...options, shikiRoleSkipWhitespace: true }
  const get = opt => renderPayload(createMd(opt), 'javascript', code).payload
  const full = get(options)
  const smaller = get(compact)
  const spans = p => p.ranges.map(([index, start, end]) => [p.scopes[index], start, end])
  assert.deepEqual(spans(smaller), spans(full).filter(([, start, end]) => !/^[ \t]+$/.test(code.slice(start, end))))
  assert.deepEqual(smaller.ranges.map(([, start, end]) => code.slice(start, end)), ['x', '🌱', 'x ', '\u00a0'])
  validatePayloadContract('compact role', smaller, code)
  for (const value of [false, 1, 'true']) assert.deepEqual(get({ ...options, shikiRoleSkipWhitespace: value }), full)
  for (const override of [{ includeScopeStyles: true }, { shikiScopeMode: 'color' }, { shikiScopeMode: 'semantic' }]) {
    assert.deepEqual(get({ ...compact, ...override }), get({ ...options, ...override }))
  }
  const calls = []
  const custom = get({ ...compact, shikiRoleClassifier: (raw, token) => {
    calls.push(token.content)
    return token.content.trim() ? null : 'space'
  } })
  assert.deepEqual(calls, lines.flat().map(tok => tok.content))
  assert.ok(custom.scopes.includes('hl-shiki-role-space'))

  const invalid = createMd({ ...compact, fallbackOn: [], highlighter: {
    codeToTokens: () => [[{ content: ' ', offset: 300 }]],
  } })
  assert.throws(() => invalid.render('~~~js\nx\n~~~'), /Invalid range/)
}

// A provider may supply offsets for only some tokens. Check the source slices
// across a blank row, an omitted trailing space and a surrogate pair.
{
  const code = 'foo \n\n🌱bar'
  const tokens = [[{ content: 'foo', offset: 0 }], [], [{ content: '🌱' }, { content: 'bar', offset: 8 }]]
  let tokenReads = 0
  const highlighter = { codeToTokens: () => ({ get tokens() { tokenReads++; return tokens } }) }
  const md = createMd({ highlighter, fallbackOn: [] })
  const { payload } = renderPayload(md, 'js', code)
  assert.deepEqual(payload.ranges.map(([, a, b]) => code.slice(a, b)), ['foo', '🌱bar'])
  assert.equal(tokenReads, 1)
  for (const offset of [0, 7, -1, NaN, 8.5]) {
    tokens[2][1].offset = offset
    assert.throws(() => renderPayload(md, 'js', code), /Invalid range/)
  }
  for (const options of [
    { highlighter },
    { provider: 'custom', getRanges: () => ({ scopes: ['token'], ranges: [[7, 0, 1]] }) },
  ]) {
    const env = {}
    const html = createMd(options).render('~~~js\n' + code + '\n~~~', env)
    assert.doesNotMatch(html, /data-pre-highlight/)
    assert.ok(html.includes(code))
    assert.deepEqual(env.rendererFenceCustomHighlights, {})
  }
}

{
  // A cache hit needs all scope candidates. Custom hooks can distinguish
  // identical-looking tokens and must run on each occurrence.
  const lines = [[
    { content: 'x', scopes: ['string.quoted.example', 'source.example'] },
    { content: 'x', scopes: ['comment.example', 'source.example'] },
    { content: 'x', scopes: ['comment.example', 'source.example'] },
    { content: 'x', scopes: ['string.quoted.example', 'source.example'] },
  ]]
  const options = createRfColorShikiRoleCustomHighlightOptions({ highlighter: { codeToTokens: () => lines } })
  const get = opt => renderPayload(createMd(opt), 'example', 'xxxx').payload
  const result = get(options)
  assert.deepEqual(result.scopes, ['hl-shiki-role-string', 'hl-shiki-role-comment'])
  assert.deepEqual(result.ranges, [[0, 0, 1], [1, 1, 3], [0, 3, 4]])
  let calls = 0
  const resolved = get({ ...options, shikiRoleLangResolver: () => { calls++ } })
  assert.equal(calls, 4)
  assert.deepEqual(result, resolved)
  const classified = get({ ...options, shikiRoleClassifier: () => 'custom-' + ++calls })
  assert.equal(calls, 8)
  assert.equal(classified.ranges.length, 4)
}

{
  const code = 'const count = 12\n  console.log(count)\n'
  const input = `~~~javascript {em-lines="2"}\n${code}~~~\n`
  const opts = createRfColorShikiRoleCustomHighlightOptions({ highlighter: shikiHighlighter, shikiRoleSkipWhitespace: true })
  const md = createMd(opts)
  const env = {}
  const html = md.render(input, env)
  const compact = env.rendererFenceCustomHighlights['hl-1']
  const inline = createMd({ ...opts, transport: 'inline-script' }).render(input)
  assert.ok(html.includes('>const count = 12\n<span class="pre-lines-emphasis">  console.log(count)\n</span></code>'))
  assert.ok(inline.startsWith(html))
  const json = inline.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(json), compact)
  const normalEnv = {}
  assert.equal(mdShikiRole.render(input, normalEnv), html)
  const normal = normalEnv.rendererFenceCustomHighlights['hl-1']
  assert.ok(json.length < JSON.stringify(normal).length)
  assert.ok(compact.scopes.includes('hl-pre-lines-emphasis'))
  const mapped = p => p.ranges.map(([idx, start, end]) => [p.scopes[idx], start, end])
  assert.deepEqual(mapped(compact), mapped(normal).filter(([, a, b]) => !/^[ \t]+$/.test(code.slice(a, b))))
}

console.log('Test: custom-highlight-provider-contract >>>')
