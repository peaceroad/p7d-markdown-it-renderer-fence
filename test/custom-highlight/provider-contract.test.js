import assert from 'assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mdit from 'markdown-it'
import mditAttrs from 'markdown-it-attrs'
import highlightjs from 'highlight.js'
import { createHighlighter } from 'shiki'

import mditRendererFence, {
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
} from '../../index.js'
import {
  createRfBasicHighlightjsCustomHighlightOptions,
  createRfBasicShikiCustomHighlightOptions,
  createRfBasicShikiRoleCustomHighlightOptions,
  rfBasicShikiRoleScopeColorVars,
  rfBasicShikiTheme,
  rfBasicShikiThemeName,
  rfBasicSyntaxCssVars,
  rfBasicThemeName,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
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

const presetCssPath = path.join(__dirname, '../../theme/rf-basic/index.css')
const presetCss = readCssWithImports(presetCssPath)
const monochromeCssPath = path.join(__dirname, '../../theme/rf-monochrome/index.css')
const monochromeCss = readCssWithImports(monochromeCssPath)

assert.strictEqual(rfBasicThemeName, 'rf-basic', 'theme export should expose stable preset name')
assert.strictEqual(rfBasicShikiThemeName, rfBasicThemeName, 'Shiki theme name should match preset name')
assert.strictEqual(rfBasicShikiTheme.name, rfBasicThemeName, 'Shiki theme object name should match preset name')
assert.strictEqual(rfMonochromeThemeName, 'rf-monochrome', 'monochrome theme export should expose stable preset name')
assert.strictEqual(rfMonochromeShikiThemeName, rfMonochromeThemeName, 'monochrome Shiki theme name should match preset name')
assert.strictEqual(rfMonochromeShikiTheme.name, rfMonochromeThemeName, 'monochrome Shiki theme object name should match preset name')
assert.strictEqual(rfBasicSyntaxCssVars.keyword, 'var(--rf-syntax-keyword)', 'syntax var map should expose keyword CSS var')
assert.ok(rfBasicShikiRoleScopeColorVars['hl-shiki-role-keyword'], 'role scope color map should include hl-shiki-role-keyword')
assert.ok(presetCss.includes('::highlight(hl-shiki-role-keyword)'), 'preset CSS should style Shiki role keyword highlight scope')
assert.ok(presetCss.includes('::highlight(hl-hljs-keyword)'), 'preset CSS should style highlight.js keyword highlight scope')
assert.ok(presetCss.includes('.hljs-keyword'), 'preset CSS should style highlight.js markup classes')
assert.ok(presetCss.includes('pre:has(> samp)'), 'preset CSS should include samp block styling')
assert.ok(presetCss.includes('[data-pre-start] .pre-line'), 'preset CSS should include line-number layout')
assert.ok(presetCss.includes('.pre-wrapper-line-notes .pre-line-note'), 'preset CSS should include line-notes layout')
assert.ok(presetCss.includes('color-scheme: var(--rf-code-color-scheme)'), 'preset CSS should scope UA color scheme to code surfaces')
for (const rootBlock of presetCss.matchAll(/:root\s*\{([\s\S]*?)\}/g)) {
  assert.ok(!/^\s*color-scheme\s*:/m.test(rootBlock[1]), 'preset CSS should not set document-wide color-scheme')
}
assert.ok(monochromeCss.includes('.hljs-keyword'), 'monochrome CSS should style highlight.js keyword classes')
assert.ok(monochromeCss.includes('.hljs-title.function_'), 'monochrome CSS should explicitly neutralize highlight.js function title classes')
assert.ok(monochromeCss.includes('--rf-monochrome-strong-font-weight: 700'), 'monochrome CSS should expose structural font weight')
assert.ok(monochromeCss.includes('font-weight: var(--rf-monochrome-strong-font-weight, 700)'), 'monochrome CSS should use the structural font-weight variable')
assert.ok(monochromeCss.includes('--rf-monochrome-normal-font-weight: 400'), 'monochrome CSS should expose normal font weight')
assert.ok(monochromeCss.includes('font-weight: var(--rf-monochrome-normal-font-weight, 400)'), 'monochrome CSS should keep method-like titles at the configurable normal weight')
assert.ok(monochromeCss.includes('--rf-monochrome-comment-font-style: italic'), 'monochrome CSS should default comments to italic')
assert.ok(monochromeCss.includes('--rf-monochrome-meta-font-style: normal'), 'monochrome CSS should keep metadata distinct from italic comments by default')
assert.ok(monochromeCss.includes('font-style: var(--rf-monochrome-comment-font-style, italic)'), 'monochrome CSS should allow CJK-heavy sites to disable italic comments')
assert.ok(monochromeCss.includes('.hljs-comment:lang(ja)'), 'monochrome CSS should normalize highlight.js comments for inherited Japanese language')
assert.ok(monochromeCss.includes('span[style*="font-style"][style*="italic"]:lang(ja)'), 'monochrome CSS should normalize Shiki comment italics for inherited Japanese language')
assert.ok(!monochromeCss.includes('text-decoration'), 'monochrome CSS should avoid underline by default')
assert.strictEqual(createRfMonochromeShikiTheme({ name: 'mono-x' }).name, 'mono-x', 'monochrome Shiki theme factory should allow a custom name')
assert.strictEqual(packageJson.exports['./theme'], undefined, 'package should not expose an ambiguous theme JS helper entry')
assert.ok(packageJson.exports['./theme/rf-basic'], 'package should expose the rf-basic JS helper entry')
assert.ok(packageJson.exports['./theme/rf-basic.css'], 'package should expose the complete preset CSS entry')
assert.ok(packageJson.exports['./theme/rf-basic/*'], 'package should expose rf-basic split theme files via a pattern')
assert.ok(packageJson.exports['./theme/line-number.css'], 'package should expose theme-neutral line-number CSS')
assert.ok(packageJson.exports['./theme/line-notes.css'], 'package should expose theme-neutral line-notes CSS')
assert.ok(packageJson.exports['./theme/rf-monochrome'], 'package should expose the rf-monochrome JS helper entry')
assert.ok(packageJson.exports['./theme/rf-monochrome.css'], 'package should expose the complete monochrome CSS entry')
assert.ok(packageJson.exports['./theme/rf-monochrome/*'], 'package should expose rf-monochrome split theme files via a pattern')
assert.strictEqual(packageJson.exports['./theme/renderer-fence.css'], undefined, 'package should not expose unreleased legacy theme aliases')
assert.strictEqual(packageJson.exports['./theme/renderer-fence/*'], undefined, 'package should not expose unreleased legacy theme patterns')

{
  const highlighter = { codeToTokens: () => [] }
  const roleOptions = createRfBasicShikiRoleCustomHighlightOptions({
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
    rfBasicSyntaxCssVars[role],
    `var(${cssVar})`,
    `syntax var map should expose ${role} CSS var`,
  )
  assert.ok(presetCss.includes(cssVar), `preset CSS should define or use ${cssVar}`)
}

for (const [scopeName, colorVar] of Object.entries(rfBasicShikiRoleScopeColorVars)) {
  assert.ok(presetCss.includes(`::highlight(${scopeName})`), `preset CSS should style ${scopeName}`)
  assert.ok(presetCss.includes(colorVar), `preset CSS should include color var ${colorVar} for ${scopeName}`)
}

const shikiHighlighter = await createHighlighter({
  themes: [rfBasicShikiTheme],
  langs: ['javascript', 'typescript', 'python', 'json'],
})
prewarmShikiHighlighter(shikiHighlighter, [
  { lang: 'javascript', code: 'const a = 1\nconsole.log(a)\n' },
  { lang: 'typescript', code: 'type User = { id: number }\nconst u: User = { id: 1 }\n' },
  { lang: 'python', code: 'def inc(x):\n    return x + 1\n' },
  { lang: 'json', code: '{ "ok": true, "n": 1 }\n' },
], rfBasicShikiThemeName, { includeExplanation: true })

const monochromeHighlighter = await createHighlighter({
  themes: [rfMonochromeShikiTheme],
  langs: ['javascript'],
})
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

const mdShikiColor = createMd(createRfBasicShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  shikiScopeMode: 'color',
}))

const mdShikiSemantic = createMd(createRfBasicShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  includeScopeStyles: false,
  shikiScopeMode: 'semantic',
}))

const mdShikiRole = createMd(createRfBasicShikiCustomHighlightOptions({
  highlighter: shikiHighlighter,
  includeScopeStyles: false,
  shikiScopeMode: 'role',
}))

const mdHljs = createMd(createRfBasicHighlightjsCustomHighlightOptions({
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
  md.render(markdown, env)
  const map = env.rendererFenceCustomHighlights || {}
  const ids = Object.keys(map)
  assert.strictEqual(ids.length, 1, `expected one payload block for ${lang}`)
  return { payload: map[ids[0]], text: normalized }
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

console.log('Test: custom-highlight-provider-contract >>>')
