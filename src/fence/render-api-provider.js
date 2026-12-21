import {
  classifyShikiScopeRole,
  getShikiRawScopeName,
  normalizeShikiRoleLangAliasMap,
  resolveShikiRoleLangForFence,
} from '../custom-highlight/shiki-role.js'
import {
  escapeHtmlAttr,
  getCustomHighlightPayloadMap,
  renderCustomHighlightPayloadScript as renderPayloadScriptUtil,
} from '../custom-highlight/payload-utils.js'
import {
  styleToHighlightCss,
} from '../custom-highlight/runtime-utils.js'
import {
  validateCustomHighlightOptions,
} from '../custom-highlight/option-validator.js'
import {
  sanitizeHighlightName,
} from '../custom-highlight/scope-name.js'
import {
  commentLineClass,
  lineStartsWithAfterIndent,
  normalizeLineRanges,
  scanLogicalLines,
} from './render-shared.js'
import { createRangesFromHljsResult } from '../custom-highlight/hljs.js'
import {
  customHighlightDataEnvKey,
  customHighlightDataScriptId,
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
  fallbackOnDefault,
} from './render-api-constants.js'

const highlightNameUnsafeReg = /[^A-Za-z0-9_-]+/g

const defaultCustomHighlightOpt = {
  provider: 'shiki',
  getRanges: null,
  fallback: 'plain',
  fallbackOn: fallbackOnDefault,
  transport: 'env',
  idPrefix: 'hl-',
  lineFeatureStrategy: 'hybrid',
  scopePrefix: 'hl',
  includeScopeStyles: true,
  shikiScopeMode: 'auto',
  shikiRoleSkipWhitespace: false,
  shikiRoleClassifier: null,
  shikiRoleLangResolver: null,
  shikiRoleLangAliases: null,
}

const normalizeCustomHighlightProvider = (provider) => {
  if (provider === 'custom') return 'custom'
  if (provider === 'hljs') return 'hljs'
  return 'shiki'
}

const normalizeShikiScopeMode = (mode) => {
  const key = String(mode || '').trim().toLowerCase()
  if (!key) return null
  if (key === 'role') return 'role'
  if (key === 'semantic') return 'semantic'
  if (key === 'color') return 'color'
  if (key === 'auto') return 'auto'
  return null
}

const normalizeThemeName = (name) => {
  if (typeof name !== 'string') return ''
  return name.trim()
}

const normalizeCustomHighlightTheme = (theme) => {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    return normalizeThemeName(theme) || null
  }
  const light = normalizeThemeName(theme.light)
  const dark = normalizeThemeName(theme.dark)
  if (!light || !dark) return light || dark || null
  const defaultKey = String(theme.default || '').trim().toLowerCase()
  return { light, dark, default: defaultKey === 'dark' ? 'dark' : 'light' }
}

const buildShikiInternalLangAliasMap = (highlighter) => {
  if (!highlighter || typeof highlighter.getLoadedLanguages !== 'function' || typeof highlighter.getLanguage !== 'function') {
    return null
  }
  let loaded
  try {
    loaded = highlighter.getLoadedLanguages()
  } catch (e) {
    return null
  }
  if (!Array.isArray(loaded) || loaded.length === 0) return null
  const rawMap = {}
  for (let i = 0; i < loaded.length; i++) {
    const rawName = String(loaded[i] || '')
    if (!rawName) continue
    let canonical = rawName
    try {
      const langDef = highlighter.getLanguage(rawName)
      if (langDef && typeof langDef.name === 'string' && langDef.name) canonical = langDef.name
    } catch (e) {}
    rawMap[rawName] = canonical
  }
  return normalizeShikiRoleLangAliasMap(rawMap)
}

const includesFallbackReason = (fallbackOn, reason) => {
  return (Array.isArray(fallbackOn) ? fallbackOn : fallbackOnDefault).includes(reason)
}

const normalizeCustomHighlightOpt = (opt, md) => {
  const rawOpt = (opt && typeof opt === 'object') ? opt : {}
  const next = Object.assign({}, defaultCustomHighlightOpt, rawOpt)
  next.provider = normalizeCustomHighlightProvider(next.provider)
  next.fallback = (next.fallback === 'markup') ? 'markup' : 'plain'
  next.transport = (next.transport === 'inline-script') ? 'inline-script' : 'env'
  next.lineFeatureStrategy = (next.lineFeatureStrategy === 'disable') ? 'disable' : 'hybrid'
  next.idPrefix = String(next.idPrefix || 'hl-')
  next.scopePrefix = next.scopePrefix == null ? 'hl' : String(next.scopePrefix)
  next.includeScopeStyles = next.includeScopeStyles !== false
  next.shikiScopeMode = normalizeShikiScopeMode(next.shikiScopeMode) || 'auto'
  next.theme = normalizeCustomHighlightTheme(next.theme)
  next._fallbackOnProviderError = includesFallbackReason(next.fallbackOn, 'provider-error')
  if (typeof next.shikiRoleClassifier !== 'function') next.shikiRoleClassifier = null
  if (typeof next.shikiRoleLangResolver !== 'function') next.shikiRoleLangResolver = null

  const role = next.shikiScopeMode === 'role'
  next.shikiRoleSkipWhitespace = next.shikiRoleSkipWhitespace === true &&
    next.provider === 'shiki' && role && !next.includeScopeStyles && !next.shikiRoleClassifier
  // Custom and highlight.js callbacks receive the normalized option object.
  if (role || next.provider !== 'shiki') {
    next.shikiRoleLangAliases = normalizeShikiRoleLangAliasMap(next.shikiRoleLangAliases)
  }
  if (next.provider === 'custom') {
    next._customGetRanges = next.getRanges
  } else if (next.provider === 'hljs') {
    if (typeof next.hljsHighlight === 'function') next._hljsHighlightFn = next.hljsHighlight
    else if (typeof next.highlight === 'function') next._hljsHighlightFn = next.highlight
    else next._hljsHighlightFn = md.options.highlight
  } else {
    if (role) next._shikiInternalLangAliasMap = buildShikiInternalLangAliasMap(next.highlighter)
    const pair = typeof next.theme === 'object' ? next.theme : null
    // CSS-managed output needs a tokenizer theme but no second payload.
    next._themeVariants = next.includeScopeStyles ? pair : null
    const theme = pair ? pair[pair.default] : next.theme
    const base = {}
    if (theme) base.theme = theme
    if (role || next.shikiScopeMode === 'semantic') base.includeExplanation = 'scopeName'
    next._shikiTokenOptionBase = base
  }

  validateCustomHighlightOptions(rawOpt, next)
  return next
}

const uniqueHighlightName = (base, usedMap) => {
  let count = usedMap.get(base)
  if (count === undefined) {
    usedMap.set(base, 1)
    return base
  }
  let name
  do {
    name = `${base}-${++count}`
  } while (usedMap.has(name))
  usedMap.set(base, count)
  usedMap.set(name, 1)
  return name
}

const normalizeScopeStyle = (style) => {
  if (!style || typeof style !== 'object') return null
  const next = {}
  let hasValue = false
  if (typeof style.color === 'string' && style.color) {
    next.color = style.color
    hasValue = true
  }
  if (typeof style.backgroundColor === 'string' && style.backgroundColor) {
    next.backgroundColor = style.backgroundColor
    hasValue = true
  }
  if (typeof style.textDecoration === 'string' && style.textDecoration) {
    next.textDecoration = style.textDecoration
    hasValue = true
  }
  if (typeof style.textShadow === 'string' && style.textShadow) {
    next.textShadow = style.textShadow
    hasValue = true
  }
  return hasValue ? next : null
}

// Styles reach the payload only after normalization to these four properties.
const sameStyle = (a, b) => a === b || (a && b &&
  a.color === b.color && a.backgroundColor === b.backgroundColor &&
  a.textDecoration === b.textDecoration && a.textShadow === b.textShadow)

const sameArray = (a, b, equal) => {
  if (a === b) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (equal ? !equal(a[i], b[i]) : a[i] !== b[i]) return false
  }
  return true
}

const getShikiTokenStyle = (token) => {
  const color = typeof token.color === 'string' && token.color
  const underline = Number.isFinite(token.fontStyle) && (token.fontStyle & 4)
  if (!color && !underline) return null
  const style = color ? { color } : {}
  if (underline) style.textDecoration = 'underline'
  return style
}

const toShikiTokenLines = (result) => {
  if (!result) return null
  if (Array.isArray(result)) return result
  if (Array.isArray(result.tokens)) return result.tokens
  return null
}

const hasShikiOffsets = (tokenLines) => {
  for (let i = 0; i < tokenLines.length; i++) {
    const line = tokenLines[i]
    if (!Array.isArray(line)) continue
    for (let t = 0; t < line.length; t++) {
      const tok = line[t]
      if (tok && Number.isFinite(tok.offset)) return true
    }
  }
  return false
}

const getShikiScopeName = (tok, lang, style, opt, preResolvedRoleLang, roleCache) => {
  const scopeMode = opt.shikiScopeMode
  if (scopeMode === 'role') {
    const rawScope = getShikiRawScopeName(tok)
    if (opt.shikiRoleClassifier) {
      try {
        const customName = opt.shikiRoleClassifier(rawScope, tok, { lang, style, scopeMode })
        if (customName != null && customName !== '') return 'shiki-role-' + String(customName)
      } catch (e) {}
    }
    return 'shiki-role-' + classifyShikiScopeRole(rawScope, tok, lang, opt, preResolvedRoleLang, roleCache)
  }

  // Only color mode prefers the color over an available semantic scope.
  const color = typeof tok.color === 'string' && tok.color
  if (scopeMode !== 'color' || !color) {
    const rawScope = getShikiRawScopeName(tok)
    if (rawScope) return 'shiki-' + rawScope
  }
  if (color) {
    const colorKey = color.toLowerCase().replace(highlightNameUnsafeReg, '-')
    const fs = Number.isFinite(tok.fontStyle) ? `-f${tok.fontStyle}` : ''
    return `shiki-${colorKey}${fs}`
  }
  return `shiki-${lang || 'plain'}`
}

const createRangesFromShikiTokens = (lang, tokenLines, opt, text) => {
  if (!Array.isArray(tokenLines)) throw new Error('Invalid shiki token payload')
  const entries = []
  const hasOffsets = hasShikiOffsets(tokenLines)
  const roleMode = opt.shikiScopeMode === 'role'
  const needTokenStyle = opt.includeScopeStyles || (roleMode && opt.shikiRoleClassifier)
  // The built-in classifier is deterministic within one fence. User hooks
  // can depend on offsets, style or external state and must run per token.
  const roleCache = roleMode && !opt.shikiRoleClassifier && !opt.shikiRoleLangResolver ? new Map() : null
  let preResolvedRoleLang = ''
  if (roleMode && !opt.shikiRoleLangResolver) {
    preResolvedRoleLang = resolveShikiRoleLangForFence(lang, opt)
  }
  let cursor = 0
  for (let i = 0; i < tokenLines.length; i++) {
    const line = tokenLines[i]
    if (!Array.isArray(line)) throw new Error('Invalid shiki token line')
    for (let t = 0; t < line.length; t++) {
      const tok = line[t]
      if (!tok || typeof tok !== 'object') continue
      const content = String(tok.content || '')
      if (!content) continue
      const hasOffset = Number.isFinite(tok.offset)
      const start = hasOffset ? tok.offset : cursor
      const end = start + content.length
      cursor = end
      // Never discard a bad offset, mixed token or an actual source character.
      if (opt.shikiRoleSkipWhitespace && /^[ \t]+$/.test(content) &&
          start >= 0 && Number.isSafeInteger(start) && text.startsWith(content, start)) continue
      const style = needTokenStyle ? getShikiTokenStyle(tok) : null
      const scope = getShikiScopeName(tok, lang, style, opt, preResolvedRoleLang, roleCache)
      entries.push({ scope, start, end, style })
    }
    if (!hasOffsets && i < tokenLines.length - 1) cursor += 1
  }
  return entries
}

const normalizeCustomProviderRanges = (result, includeStyles) => {
  const direct = Array.isArray(result)
  const ranges = direct ? result : result?.ranges
  if (!Array.isArray(ranges)) throw new Error('custom getRanges must return ranges')
  const scopes = !direct && Array.isArray(result.scopes) ? result.scopes : null
  const styles = includeStyles && !direct ? result.scopeStyles : null
  const scopeStyles = styles && typeof styles === 'object' ? styles : null
  const entries = []
  for (const range of ranges) {
    let scope
    let scopeIndex = null
    let start
    let end
    let style
    if (Array.isArray(range)) {
      scope = range[0]
      start = range[1]
      end = range[2]
      if (includeStyles) style = range[3]
    } else if (range && typeof range === 'object') {
      scope = range.scope
      start = range.start
      end = range.end
      if (includeStyles) style = range.style
    } else {
      continue
    }
    if (Number.isSafeInteger(scope)) scopeIndex = scope
    if (scopeIndex != null && scopes && scopes[scopeIndex] != null) scope = scopes[scopeIndex]
    if (scope == null) continue
    if (!style && scopeStyles) {
      if (scopeIndex != null && Array.isArray(scopeStyles)) style = scopeStyles[scopeIndex]
      else style = scopeStyles[String(scope)]
    }
    entries.push({ scope: String(scope), start, end, style })
  }
  return entries
}

const buildApiPayload = (entries, text, lang, engine, scopePrefix, includeScopeStyles = true) => {
  const scopes = []
  const ranges = []
  const scopeStyles = includeScopeStyles ? [] : null
  let hasScopeStyles = false
  const scopeIndexes = new Map()
  let variants
  const usedScopeNames = new Map()
  const textLength = text.length
  for (const entry of entries) {
    if (!entry) continue
    const start = Number(entry.start)
    const end = Number(entry.end)
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > textLength) {
      throw new Error(`Invalid range [${entry.start}, ${entry.end}]`)
    }
    const style = includeScopeStyles ? normalizeScopeStyle(entry.style) : null
    // Usually each name has one style. Only key a second lookup by style
    // when the same name actually appears with a different presentation.
    let indexes = scopeIndexes
    let key = entry.scope
    let scopeIndex = indexes.get(key)
    if (scopeIndex !== undefined && scopeStyles && !sameStyle(scopeStyles[scopeIndex], style)) {
      indexes = variants ??= new Map()
      key = JSON.stringify([scopeIndex, style])
      scopeIndex = indexes.get(key)
    }
    if (scopeIndex === undefined) {
      const baseName = sanitizeHighlightName(entry.scope, scopePrefix)
      const scopeName = uniqueHighlightName(baseName, usedScopeNames)
      scopeIndex = scopes.length
      scopes.push(scopeName)
      if (scopeStyles) {
        scopeStyles.push(style)
        if (style) hasScopeStyles = true
      }
      indexes.set(key, scopeIndex)
    }
    const previousRange = ranges.length ? ranges[ranges.length - 1] : null
    if (previousRange && previousRange[0] === scopeIndex && previousRange[2] === start) {
      previousRange[2] = end
    } else {
      ranges.push([scopeIndex, start, end])
    }
  }
  const payload = {
    v: customHighlightPayloadSchemaVersion,
    engine,
    lang: lang || '',
    offsetEncoding: 'utf16',
    newline: 'lf',
    textLength,
    scopes,
    ranges,
  }
  if (scopeStyles && hasScopeStyles) payload.scopeStyles = scopeStyles
  return payload
}

const pushLineFeatureRanges = (entries, context) => {
  const { token, emphasisValue, commentMarkValue } = context
  const content = token.content
  const comments = commentMarkValue && content.includes(commentMarkValue)
  if (!emphasisValue && !comments) return

  // Collect both features in one pass, preserving emphasis-before-comment order.
  const offsets = emphasisValue ? [] : null
  const commentEntries = offsets && comments ? [] : entries
  scanLogicalLines(content, (start, end) => {
    if (offsets) offsets.push(start, end)
    if (comments && end > start && lineStartsWithAfterIndent(content, start, end, commentMarkValue)) {
      commentEntries.push({ scope: commentLineClass, start, end })
    }
  })
  if (!offsets) return
  // The structural wrapper and the v1 ranges share the same merged line runs.
  const ranges = normalizeLineRanges(emphasisValue, offsets.length / 2)
  context.apiEmphasisRanges = ranges
  for (const [first, last] of ranges) {
    const start = offsets[2 * (first - 1)]
    const end = offsets[2 * last - 1]
    if (end > start) entries.push({ scope: 'pre-lines-emphasis', start, end })
  }
  if (comments) {
    for (const entry of commentEntries) entries.push(entry)
  }
}

const buildShikiTokenOption = (chOpt, targetLang, themeOverride = '') => {
  const option = { lang: targetLang, ...chOpt._shikiTokenOptionBase }
  if (themeOverride) option.theme = themeOverride
  return option
}

const getApiProviderEntries = (token, lang, chOpt, md, env, themeOverride) => {
  if (chOpt.provider === 'custom') {
    const context = { token, md, env, option: chOpt }
    const getRanges = chOpt._customGetRanges
    if (typeof getRanges !== 'function') throw new Error('customHighlight.getRanges must be a function')
    const result = getRanges(token.content, lang, context)
    if (result && typeof result.then === 'function') throw new Error('customHighlight.getRanges must be synchronous')
    return normalizeCustomProviderRanges(result, chOpt.includeScopeStyles)
  }
  if (chOpt.provider === 'hljs') {
    const context = { token, md, env, option: chOpt }
    const highlightFn = chOpt._hljsHighlightFn
    if (typeof highlightFn !== 'function') {
      throw new Error('customHighlight.hljsHighlight (or customHighlight.highlight / md.options.highlight) must be a function when provider=hljs')
    }
    const resolvedLang = lang || chOpt.defaultLang || ''
    let result
    try {
      result = highlightFn(token.content, resolvedLang, context)
    } catch (err) {
      if (resolvedLang && resolvedLang !== 'plaintext') {
        result = highlightFn(token.content, 'plaintext', context)
      } else {
        throw err
      }
    }
    if (result && typeof result.then === 'function') throw new Error('customHighlight hljs provider must be synchronous')
    if (Array.isArray(result) || Array.isArray(result?.ranges)) {
      return normalizeCustomProviderRanges(result, chOpt.includeScopeStyles)
    }
    return createRangesFromHljsResult(result, resolvedLang, token.content)
  }

  if (!chOpt.highlighter || typeof chOpt.highlighter.codeToTokens !== 'function') {
    throw new Error('customHighlight.highlighter.codeToTokens must be a function when provider=shiki')
  }

  const resolvedLang = lang || chOpt.defaultLang || 'text'
  let tokenResult
  try {
    tokenResult = chOpt.highlighter.codeToTokens(token.content, buildShikiTokenOption(chOpt, resolvedLang, themeOverride))
  } catch (err) {
    if (resolvedLang !== 'text') {
      tokenResult = chOpt.highlighter.codeToTokens(token.content, buildShikiTokenOption(chOpt, 'text', themeOverride))
    } else {
      throw err
    }
  }
  if (tokenResult && typeof tokenResult.then === 'function') throw new Error('customHighlight highlighter provider must be synchronous')
  const tokenLines = toShikiTokenLines(tokenResult)
  return createRangesFromShikiTokens(resolvedLang, tokenLines, chOpt, token.content)
}

const buildApiPayloadVariantRecord = (variantPayload, basePayload) => {
  const record = {}
  if (!sameArray(variantPayload.scopes, basePayload.scopes)) record.scopes = variantPayload.scopes
  const { ranges } = variantPayload
  if (!sameArray(ranges, basePayload.ranges, sameArray)) {
    record.ranges = ranges
  }
  if (!sameArray(variantPayload.scopeStyles, basePayload.scopeStyles, sameStyle)) {
    record.scopeStyles = variantPayload.scopeStyles ?? []
  }
  return record
}

const createShikiDualThemePayloadForFence = (context, chOpt, md, env) => {
  const { token, lang } = context
  const themeVariants = chOpt._themeVariants
  const lineFeatureEntries = []
  if (chOpt.lineFeatureStrategy !== 'disable') {
    pushLineFeatureRanges(lineFeatureEntries, context)
  }
  const buildVariantPayload = (themeName) => {
    const entries = getApiProviderEntries(token, lang, chOpt, md, env, themeName)
    for (const entry of lineFeatureEntries) entries.push(entry)
    return buildApiPayload(entries, token.content, lang, chOpt.provider, chOpt.scopePrefix, true)
  }
  const light = buildVariantPayload(themeVariants.light)
  const dark = themeVariants.dark === themeVariants.light ? light : buildVariantPayload(themeVariants.dark)
  const defaultVariant = themeVariants.default
  const isDark = defaultVariant === 'dark'
  const payload = isDark ? dark : light
  const other = isDark ? light : dark
  payload.defaultVariant = defaultVariant
  payload.variants = {
    [defaultVariant]: {},
    [isDark ? 'light' : 'dark']: other === payload ? {} : buildApiPayloadVariantRecord(other, payload),
  }
  return payload
}

const createApiPayloadForFence = (context, chOpt, md, env) => {
  const { token, lang } = context
  if (chOpt.provider === 'shiki' && chOpt._themeVariants) {
    return createShikiDualThemePayloadForFence(context, chOpt, md, env)
  }
  const entries = getApiProviderEntries(token, lang, chOpt, md, env)
  if (chOpt.lineFeatureStrategy !== 'disable') {
    pushLineFeatureRanges(entries, context)
  }
  return buildApiPayload(entries, token.content, lang, chOpt.provider, chOpt.scopePrefix, chOpt.includeScopeStyles)
}

const renderCustomHighlightPayloadScript = (env, scriptId = customHighlightDataScriptId) => {
  return renderPayloadScriptUtil(env, scriptId, customHighlightDataEnvKey)
}

const renderCustomHighlightScopeStyleTag = (env, styleTagId = 'pre-highlight-scope-style') => {
  const map = getCustomHighlightPayloadMap(env, customHighlightDataEnvKey)
  const keys = Object.keys(map)
  if (!keys.length) return ''
  const styleId = escapeHtmlAttr(styleTagId || 'pre-highlight-scope-style')
  const used = new Set()
  const cssLines = []
  for (const blockId of keys) {
    const payload = map[blockId]
    if (!payload || !Array.isArray(payload.scopes) || !Array.isArray(payload.scopeStyles)) continue
    for (let i = 0; i < payload.scopes.length; i++) {
      const scopeName = payload.scopes[i]
      if (!scopeName) continue
      const runtimeName = sanitizeHighlightName(scopeName)
      if (used.has(runtimeName)) continue
      const css = styleToHighlightCss(payload.scopeStyles[i])
      if (!css) continue
      used.add(runtimeName)
      cssLines.push(`::highlight(${runtimeName}){${css};}`)
    }
  }
  if (!cssLines.length) return ''
  return `<style id="${styleId}">\n${cssLines.join('\n')}\n</style>`
}

export {
  createApiPayloadForFence,
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
  normalizeCustomHighlightOpt,
  renderCustomHighlightPayloadScript,
  renderCustomHighlightScopeStyleTag,
  includesFallbackReason,
}
