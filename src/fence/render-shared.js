import {
  appendStyleValue,
  createAttrComparator,
  escapeHtmlAttr,
  getInfoAttr,
  getLangFromClassAttr,
  mergeAttrSets,
  parseNonNegativeInteger,
  uniqueClasses,
} from '../utils/attr-utils.js'
import {
  getTokenLineNotes,
  installLineNotesCoreRule,
  parseNamedNotes,
} from './line-notes.js'
import { resolveCommentNotes } from './comment-notes.js'
import { createNoteLabel, renderAnnotatedFence, renderUnplacedNotes } from './render-line-notes.js'
import { renderFenceLines } from './render-lines.js'

const fenceTransportKey = '__rendererFenceTransport'
const emphasisStyles = new Set(['auto', 'background', 'numbers', 'rule'])
const lineFeatures = Object.freeze([
  'setLineNumber', 'line-number-skip', 'line-number-set', 'setEmphasizeLines', 'emphasisStyle',
  'lineEndSpanThreshold', 'comment-mark', 'line-notes',
])
// Repeating the group captures just the final one. Braces inside a quoted
// value belong to the value, including a literal "} {".
const infoAttrsReg = /^[^{\s]*\s*(?:\{((?:[^{}"']|"[^"]*"|'[^']*')*)\}\s*)+$/
const originalInfoKey = Symbol('rendererFenceOriginalInfo')
const infoSpaceReg = /\s/
const infoAttrBoundaryReg = /[\s{]/
const tagAttrHint = /samp|code/
const preWrapStyle = 'white-space: pre-wrap; overflow-wrap: anywhere;'
const fenceAttrAliases = {
  __proto__: null,
  start: 'data-pre-start',
  'pre-start': 'data-pre-start',
  'line-number-start': 'data-pre-start',
  'em-lines': 'data-pre-emphasis',
  'emphasize-lines': 'data-pre-emphasis',
  'comment-mark': 'data-pre-comment-mark',
  'line-number-skip': 'data-pre-line-number-skip',
  'pre-line-number-skip': 'data-pre-line-number-skip',
  'line-number-set': 'data-pre-line-number-set',
  'pre-line-number-set': 'data-pre-line-number-set',
}
const lineAttrs = new Set([
  ...Object.values(fenceAttrAliases),
  'data-pre-emphasis-style', 'data-pre-line-notes', 'data-pre-line-numbers',
])

const getNowMs = () => {
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') return performance.now()
  return Date.now()
}

const roundTimingMs = (value) => {
  return Math.round(value * 1000) / 1000
}

const addTimingMs = (timings, key, value) => {
  if (!timings || !key || !Number.isFinite(value) || value <= 0) return
  timings[key] = (timings[key] || 0) + value
}

const finalizeFenceTimings = (timings, startedAtMs) => {
  if (!timings || !Number.isFinite(startedAtMs)) return null
  const totalMs = getNowMs() - startedAtMs
  const out = {}
  if (timings.attrNormalizeMs) out.attrNormalizeMs = roundTimingMs(timings.attrNormalizeMs)
  if (timings.highlightMs) out.highlightMs = roundTimingMs(timings.highlightMs)
  if (timings.providerMs) out.providerMs = roundTimingMs(timings.providerMs)
  if (timings.lineSplitMs) out.lineSplitMs = roundTimingMs(timings.lineSplitMs)
  out.totalMs = roundTimingMs(totalMs > 0 ? totalMs : 0)
  return out
}

const createCommonFenceOptions = (md, option, normalizeProvider) => {
  const opt = {
    attrsOrder: ['class', 'id', 'data-*', 'style'],
    fenceAttrsOnPre: true,
    setHighlight: true,
    setLineNumber: true,
    setEmphasizeLines: true,
    emphasisStyle: null,
    omitInlineStyles: false,
    setPreWrapStyle: true,
    wrapIndent: null,
    useHighlightPre: false,
    lineNoteComments: false,
    lineNoteLabel: null,
    onFenceDecision: null,
    onFenceDecisionTiming: false,
    sampLang: 'shell,console',
    langPrefix: md.options.langPrefix || 'language-',
  }
  // The markup entry must not evaluate options owned by the API provider.
  if (option) {
    if (Object.hasOwn(option, 'setInlineStyle')) {
      throw new TypeError('setInlineStyle was removed. Use omitInlineStyles: true to omit renderer-generated styles.')
    }
    for (const key of Object.keys(option)) {
      if (Object.hasOwn(opt, key)) opt[key] = option[key]
    }
  }
  opt.fenceAttrsOnPre = opt.fenceAttrsOnPre !== false
  opt.omitInlineStyles = opt.omitInlineStyles === true
  if (opt.omitInlineStyles) opt.setPreWrapStyle = false
  if (opt.wrapIndent != null) opt.wrapIndent = parseNonNegativeInteger(opt.wrapIndent)
  if (opt.emphasisStyle != null && !emphasisStyles.has(opt.emphasisStyle)) {
    throw new TypeError('emphasisStyle must be auto, background, numbers or rule')
  }
  // Only a non-default setting needs a generated attribute.
  if (opt.emphasisStyle === 'auto') opt.emphasisStyle = null
  // Apply the API policy once for the provider and both fallback renderers.
  // Markup-only installations never load or read the provider options.
  if (normalizeProvider) opt.customHighlight = normalizeProvider(option?.customHighlight, md)
  opt._lineFeaturesDisabled = opt.customHighlight?.lineFeatureStrategy === 'disable'
  if (opt._lineFeaturesDisabled) {
    opt.setLineNumber = false
    opt.setEmphasizeLines = false
  }
  opt.lineEndSpanThreshold = opt._lineFeaturesDisabled ? 0 : option?.lineEndSpanThreshold ?? option?.setLineEndSpan ?? 0
  if (opt.lineEndSpanThreshold > 0) {
    const { lineEndSpanClass = 'pre-lineend-spacer' } = option
    opt._lineEndSpanTag = `<span class="${escapeHtmlAttr(lineEndSpanClass)}"></span>`
  }
  if (opt.lineNoteLabel != null && typeof opt.lineNoteLabel !== 'function') {
    throw new TypeError('lineNoteLabel must be a function')
  }
  if (typeof opt.onFenceDecision !== 'function') opt.onFenceDecision = null
  opt.onFenceDecisionTiming = !!(opt.onFenceDecision && opt.onFenceDecisionTiming)
  opt._sampLangSet = new Set(['samp'])
  for (const name of String(opt.sampLang ?? '').split(',')) {
    const lang = name.trim()
    if (lang) opt._sampLangSet.add(lang)
  }
  opt._compareAttrs = createAttrComparator(opt.attrsOrder || [])
  return opt
}

const emitFenceDecision = (opt, context, data) => {
  data.disabledFeatures = context.disabledFeatures ?? (opt._lineFeaturesDisabled ? lineFeatures : [])
  if (context.markupIssue) data.markupIssue = context.markupIssue
  if (context.noteSkip) data.lineNotes = { status: 'skipped', ...context.noteSkip }
  if (context.timings) data.timings = finalizeFenceTimings(context.timings, context.fenceStartedAt)
  try {
    opt.onFenceDecision(data)
  } catch (e) {}
}

const isTruthyAttrValue = (val) => val !== 'false' && val !== '0'

const splitFenceBlockToLines = (content, context, opt, mode) => {
  if (opt._lineFeaturesDisabled) return null
  const { timings, token, lineNotes, noteSource } = context
  const startedAt = timings ? getNowMs() : 0
  const lines = renderFenceLines(content, context, opt, mode)
  if (!lines) return null
  if (timings) addTimingMs(timings, 'lineSplitMs', getNowMs() - startedAt)
  if (opt.onFenceDecision && lineNotes && !lines.lineNotePlan) {
    context.noteSkip = { reason: lines.mismatch ? 'line-count-mismatch' : 'invalid-target' }
  }
  if (!lines.mismatch) return lines

  // Comment notes retry on the original source. Otherwise retain the HTML
  // and undo our counter before merging highlighter-owned attributes.
  if (!noteSource) {
    if (opt.onFenceDecision) {
      context.markupIssue = 'line-count-mismatch'
      context.disabledFeatures = lineFeatures
    }
    if (context.counterStyle) {
      if (context.originalStyle === undefined) token.attrs = token.attrs.filter(([name]) => name !== 'style')
      else token.attrSet('style', context.originalStyle)
      context.counterStyle = undefined
    }
  }
  return null
}

const renderFencePre = (context, tag, content, lines, preAttrs, opt, slf) => {
  const { token, sidecar } = context
  const plan = lines?.lineNotePlan
  if (!plan && context.lineNotes) {
    token.attrs = token.attrs.filter(([name]) => name !== 'data-pre-line-notes' && name !== 'data-pre-line-numbers')
  }
  let preAttrsText = ''
  if (preAttrs.length) {
    const preToken = { attrs: preAttrs }
    orderTokenAttrs(preToken, opt)
    preAttrsText = slf.renderAttrs(preToken)
  }
  const preHtml = `<pre${preAttrsText}><${tag}${slf.renderAttrs(token)}>${lines ? lines.content : content}</${tag}></pre>`
  if (plan) return renderAnnotatedFence(preHtml, plan)
  return sidecar ? preHtml + '\n' + renderUnplacedNotes(sidecar) : preHtml + '\n'
}

const orderTokenAttrs = (token, opt) => {
  if (token.attrs?.length > 1) token.attrs.sort(opt._compareAttrs)
}

const setPreAttr = (attrs, name, value) => {
  const current = attrs.length && attrs.find(pair => pair[0] === name)
  if (current) current[1] = value
  else attrs.push([name, value])
}

// Keep one normalized token for provider callbacks. Only divide its private
// attribute list for HTML, before adding either highlighter wrapper's attrs.
const takePreAttrs = ({ token, lang, normalizedClass, counterStyle, originalStyle }, opt) => {
  const pre = []
  const attrs = token.attrs
  if (!opt.fenceAttrsOnPre || !attrs?.length) return pre
  const prefix = opt.langPrefix
  const langClass = lang && prefix + lang
  if (langClass && attrs.length === 1 && attrs[0][0] === 'class' && attrs[0][1] === langClass) return pre
  let kept = 0
  for (const attr of attrs) {
    const [name, value] = attr
    if (name === 'class' && lang && value !== langClass) {
      // A declared language heads the normalized list. Inferred languages
      // and provider edits still need the full split.
      if (value === normalizedClass && prefix && !value.includes(prefix, langClass.length)) {
        pre.push(['class', value.slice(langClass.length + 1)])
        attrs[kept++] = ['class', langClass]
        continue
      }
      const outer = []
      const inner = []
      for (const word of new Set(value.split(/\s+/))) {
        if (word === langClass || (prefix && word.startsWith(prefix) && word.length > prefix.length)) inner.push(word)
        else if (word) outer.push(word)
      }
      if (outer.length) pre.push(['class', outer.join(' ')])
      if (inner.length) attrs[kept++] = ['class', inner.join(' ')]
    } else if (name === 'style' && counterStyle) {
      if (originalStyle !== undefined) pre.push(['style', originalStyle])
      attrs[kept++] = value === counterStyle ? attr : ['style', counterStyle]
    } else if ((name === 'class' && lang) || lineAttrs.has(name)) {
      attrs[kept++] = attr
    } else {
      pre.push(attr)
    }
  }
  attrs.length = kept
  return pre
}

const buildPreAttrs = (context, opt, lines, wrapperAttrs) => {
  const { wrapEnabled, wrapIndent } = context
  const attrs = takePreAttrs(context, opt)
  if (wrapperAttrs) mergeAttrSets(attrs, wrapperAttrs)
  const hasAttrs = attrs.length > 0
  if (lines?.lineDigits) setPreAttr(attrs, 'data-pre-line-digits', String(lines.lineDigits))
  if (wrapEnabled) setPreAttr(attrs, 'data-pre-wrap', 'true')
  // The note column can wrap code even without an explicit wrap attribute.
  const indentEnabled = wrapIndent != null && (wrapEnabled || !!lines?.lineNotePlan)
  if (indentEnabled) setPreAttr(attrs, 'data-pre-wrap-indent', String(wrapIndent))
  if ((wrapEnabled || indentEnabled) && opt.setPreWrapStyle !== false) {
    let value = wrapEnabled ? preWrapStyle : ''
    if (indentEnabled) {
      // each-line keeps explicit newlines at their original source indentation.
      value = appendStyleValue(value, `text-indent: min(${wrapIndent}ch, 25%) hanging each-line;`)
    }
    const style = hasAttrs && attrs.find(attr => attr[0] === 'style')
    if (style) style[1] = appendStyleValue(style[1], value)
    else attrs.push(['style', value])
  }
  return attrs
}

// Both attrs packages require a delimiter at the very end of the info string.
// They remove the final group even when all its attributes were filtered out.
// Remember possible prefixes so rendering cannot activate an earlier group.
const prepareFenceAttrs = md => {
  if (md[originalInfoKey]) return md[originalInfoKey]
  const originals = new WeakMap()
  md[originalInfoKey] = originals
  md.core.ruler.before('inline', 'renderer_fence_attr_groups', state => {
    if (state.inlineMode) return
    for (const token of state.tokens) {
      if (token.type !== 'fence') continue
      const close = token.info.indexOf('}')
      if (close < 0 || close === token.info.length - 1) continue
      const info = token.info.trimEnd()
      if (info.endsWith('}') && info !== token.info) token.info = info
      if (close < info.length - 1) originals.set(token, info.trimStart())
    }
  })
  return originals
}

const isTagName = name => name === 'samp' || name === 'code'

const readFenceAttrs = (attrs, group, tagOnly) => {
  // With a declared language, a read-only lookup only needs tag overrides.
  // One token attribute has no duplicates to merge. Never borrow it for HTML.
  if (tagOnly) {
    if (!group && attrs.length === 1) return isTagName(attrs[0][0]) ? attrs : null
    if ((!group || !tagAttrHint.test(group)) && !attrs?.some(attr => isTagName(attr[0]))) return null
  }
  if (attrs) attrs = mergeAttrSets([], attrs, 'token')
  return group ? mergeAttrSets(attrs || [], getInfoAttr(group), 'info') : attrs
}

// Always consult the original token for consumed groups. Core rules and
// resolveTag omit renderToken, so only rendering installs the private attrs.
const readFenceInfo = (source, opt, unescapeAll, renderToken) => {
  const rawInfo = source.info.trim()
  // Only literal braces introduce plugin attributes. Other info follows markdown-it.
  const match = rawInfo.endsWith('}') ? infoAttrsReg.exec(rawInfo) : null
  const info = rawInfo ? unescapeAll(rawInfo).trim() : ''
  const langEnd = info.search(match ? infoAttrBoundaryReg : infoSpaceReg)
  let lang = langEnd < 0 ? info : info.slice(0, langEnd)
  const langAttrs = langEnd >= 0 && renderToken && opt.setHighlight ? info.slice(langEnd).trimStart() : ''
  const addLangClass = lang && lang !== 'samp'

  const original = match && opt._originalInfo?.get(source)
  const consumed = original && original !== rawInfo && original.startsWith(rawInfo)
  const group = !consumed && match?.[1]
  let attrs = source.attrs
  if (attrs || group) {
    attrs = readFenceAttrs(attrs, group, !renderToken && addLangClass)
    if (renderToken) renderToken.attrs = attrs
  }
  let commentMarkValue
  let classAttr
  let tagOverride = ''
  if (attrs) {
    for (const attr of attrs) {
      const [name, value] = attr
      if (name === 'class') {
        classAttr = attr
        if (!addLangClass) lang = getLangFromClassAttr(value, opt.langPrefix) || lang
      } else if (isTagName(name)) tagOverride = isTruthyAttrValue(value) ? name : ''
      else if (name === 'comment-mark' || name === 'data-pre-comment-mark') commentMarkValue = value
    }
  }
  let normalizedClass
  if (renderToken && addLangClass) {
    const name = opt.langPrefix + lang
    if (!classAttr) renderToken.attrPush(['class', name])
    else {
      const value = classAttr[1]
      const singleName = !infoSpaceReg.test(name)
      if (!value) classAttr[1] = name
      else if (!singleName || infoSpaceReg.test(value)) classAttr[1] = uniqueClasses(name + ' ' + value)
      else if (value !== name) classAttr[1] = name + ' ' + value
      if (singleName) normalizedClass = classAttr[1]
    }
  }
  const isSamp = tagOverride ? tagOverride === 'samp' : opt._sampLangSet.has(lang)
  return { lang, normalizedClass, langAttrs, isSamp, commentMarkValue }
}

const getFenceTag = info => info.isSamp ? 'samp' : 'code'

// A bare samp or an unlabelled fence never calls the markup highlighter.
const getMarkupHighlighter = (md, opt, lang) => opt.setHighlight && lang && lang !== 'samp' && md.options.highlight

// Attribute plugins can move raw info into token.attrs without changing
// the language or the comment syntax. Compare only the effective inputs.
const sameCommentInput = (cached, source, { lang, isSamp, commentMarkValue }) =>
  cached.source === source && cached.lang === lang && cached.isSamp === isSamp &&
  (lang || isSamp || cached.commentMarkValue === commentMarkValue)

const createCommentReader = (md, opt) => {
  const { lineNoteComments, customHighlight: ch, _lineFeaturesDisabled: disabled } = opt
  if ((disabled && !opt.onFenceDecision) || !lineNoteComments ||
    (lineNoteComments !== true && typeof lineNoteComments !== 'object')) return null

  // Identify an installation without retaining the parser or highlighter on tokens.
  const profile = {}
  const skip = opt.onFenceDecision ? (reason, line) => ({ skip: line ? { reason, line } : { reason } }) : null
  const getHighlighter = () => lineNoteComments.highlighter || (ch?.provider === 'shiki' ? ch.highlighter : null)
  return (token, sidecar, info = readFenceInfo(token, opt, md.utils.unescapeAll), cached) => {
    const { lang, isSamp } = info
    const commentMarkValue = !lang && !isSamp ? info.commentMarkValue : undefined
    const owned = !ch && opt.useHighlightPre && getMarkupHighlighter(md, opt, lang)
    if (owned && !skip) return null
    const source = token.content
    if (cached?.profile === profile && sameCommentInput(cached, source, info)) return cached

    // A later rule can edit the source, change the language or filter comment-mark.
    // The extractor consumes the definitions, so each retry needs a fresh map.
    const definitions = sidecar ? parseNamedNotes(sidecar) : null
    const disabledReason = disabled ? 'line-features-disabled' : owned ? 'highlighter-owned' : null
    const result = sidecar != null && !definitions
      ? skip?.('invalid-definitions')
      : resolveCommentNotes(source, info, getHighlighter, definitions, skip, disabledReason)
    if (!result) return null
    return { ...result, source, sidecar, profile, lang, isSamp, commentMarkValue }
  }
}

const installFenceRenderer = (md, opt, render) => {
  opt._originalInfo = prepareFenceAttrs(md)
  // The API init rule stays installed if this instance switches back to markup.
  if (opt.customHighlight || Object.hasOwn(md, fenceTransportKey)) md[fenceTransportKey] = opt.customHighlight?.transport
  const reader = createCommentReader(md, opt)
  if (opt.onFenceDecision) opt._skippedNotes = new WeakMap()
  installLineNotesCoreRule(md, reader, opt._skippedNotes)

  const fence = (tokens, idx, options, env, slf) => {
    // A preview can render the same parsed tokens more than once. Preserve
    // their attrs even on passthrough or when a highlighter throws.
    const token = tokens[idx]
    const attrs = token.attrs
    try {
      const context = prepareFenceRenderContext(token, idx, opt, md.utils.unescapeAll, reader)
      if (context.lineNotes || opt.customHighlight) {
        const prefix = env?.rendererFenceIdPrefix
        if (prefix != null && (typeof prefix !== 'string' || /[^\p{L}\p{N}_.-]/u.test(prefix))) {
          throw new TypeError('rendererFenceIdPrefix must contain only letters, numbers, underscores, dots or hyphens')
        }
        context.idPrefix = prefix ? prefix + '-' : ''
      }
      if (context.lineNotes) context.noteLabel = createNoteLabel(opt.lineNoteLabel, env)
      return render(context, md, opt, slf, env)
    } finally {
      token.attrs = attrs
    }
  }
  fence.resolveTag = token => {
    if (token?.type !== 'fence') return
    return getFenceTag(readFenceInfo(token, opt, md.utils.unescapeAll))
  }
  md.renderer.rules.fence = fence
}

const prepareFenceRenderContext = (source, idx, opt, unescapeAll, reader) => {
  const cached = getTokenLineNotes(source)
  const hasComments = cached?.source !== undefined
  // Extracted comments change the display text. Preserve the original for retries.
  const token = hasComments ? Object.assign(Object.create(Object.getPrototypeOf(source)), source) : source
  const timingEnabled = opt.onFenceDecisionTiming
  const fenceStartedAt = timingEnabled ? getNowMs() : 0
  const timings = timingEnabled ? {} : null

  const info = readFenceInfo(source, opt, unescapeAll, token)
  const { lang, langAttrs, commentMarkValue } = info
  const noteData = hasComments ? reader?.(source, cached.sidecar, info, cached) : cached
  const lineNotes = opt._lineFeaturesDisabled ? undefined : noteData?.notes
  let noteSkip = noteData?.skip
  if (opt._lineFeaturesDisabled && noteData?.notes && opt.onFenceDecision) noteSkip = { reason: 'line-features-disabled' }
  if (!cached && opt._skippedNotes) {
    const failed = opt._skippedNotes.get(source)
    if (failed && (failed.profile ? sameCommentInput(failed, source.content, info) : failed.source === source.content)) {
      noteSkip = failed.skip
    }
  }
  if (noteData?.content !== undefined) token.content = noteData.content
  let startNumber = -1
  let originalStyle
  let counterStyle
  let emphasisValue
  let lineNumberSkipValue
  let lineNumberSetValue
  let wrapEnabled = false
  let notesBelow = false
  let wrapIndent = opt.wrapIndent
  const attrNormalizeStartedAt = timingEnabled ? getNowMs() : 0

  const attrs = token.attrs
  if (attrs && !(attrs.length === 1 && attrs[0][0] === 'class')) {
    let kept = 0
    let aliases
    let startValue
    let emphasisStyle
    let style

    for (const attr of attrs) {
      const name = attr[0]
      const val = attr[1]
      const canonical = fenceAttrAliases[name] || name
      switch (canonical) {
        case 'style':
          style = attr
          break
        case 'data-pre-start':
          startValue = val
          break
        case 'data-pre-emphasis':
          if (opt.setEmphasizeLines) emphasisValue = val
          break
        case 'em-style':
        case 'data-pre-emphasis-style':
          emphasisStyle = emphasisStyles.has(val) ? val : undefined
          continue
        case 'data-pre-line-number-skip':
          lineNumberSkipValue = val
          break
        case 'data-pre-line-number-set':
          lineNumberSetValue = val
          break
        case 'samp':
        case 'code':
        case 'line-number-reset':
        case 'pre-line-number-reset':
        case 'data-pre-line-number-reset':
          continue
        case 'notes':
          if (val !== 'below') break
          notesBelow = true
          continue
        case 'wrap-indent':
        case 'data-pre-wrap-indent':
          wrapIndent = parseNonNegativeInteger(val) ?? opt.wrapIndent
          continue
        case 'data-pre-wrap':
        case 'wrap':
        case 'pre-wrap':
          wrapEnabled = val === '' || val === 'true'
          continue
      }

      // Keep canonical attributes in place and append aliases in their first-seen order.
      // The last value wins, including when both spellings are present.
      if (canonical === name) {
        if (aliases) aliases.delete(name)
        attrs[kept++] = attr
      } else {
        if (!aliases) aliases = new Map()
        aliases.set(canonical, val)
      }
    }
    attrs.length = kept
    if (aliases) {
      for (const [name, value] of aliases) token.attrSet(name, value)
    }
    // Forward explicit settings like em-lines. Omitted defaults cost no markup.
    if (emphasisValue) emphasisStyle ??= opt.emphasisStyle
    if (emphasisStyle) attrs.push(['data-pre-emphasis-style', emphasisStyle])
    if (opt.setLineNumber && startValue !== undefined) {
      startNumber = parseNonNegativeInteger(startValue) ?? -1
      if (startNumber >= 0 && !opt.omitInlineStyles) {
        originalStyle = style?.[1]
        counterStyle = 'counter-set:pre-line-number ' + startNumber + ';'
        if (style) style[1] = appendStyleValue(style[1], counterStyle)
        else attrs.push(['style', counterStyle])
      }
    }
    if (lineNotes && startValue !== undefined && startNumber < 0) {
      // Notes still need line wrappers, even with an inactive start attribute.
      attrs.push(['data-pre-line-numbers', 'false'])
    }
  }

  if (timingEnabled) addTimingMs(timings, 'attrNormalizeMs', getNowMs() - attrNormalizeStartedAt)
  if (lineNotes) token.attrPush(['data-pre-line-notes', 'true'])

  return {
    token,
    lang,
    normalizedClass: info.normalizedClass,
    langAttrs,
    tag: getFenceTag(info),
    startNumber,
    originalStyle,
    counterStyle,
    emphasisValue,
    lineNumberSkipValue,
    lineNumberSetValue,
    wrapEnabled,
    wrapIndent,
    commentMarkValue,
    lineNotes,
    noteSkip,
    notesBelow,
    noteSource: hasComments && lineNotes ? source : null,
    sidecar: cached?.sidecar,
    idx,
    timings,
    fenceStartedAt,
  }
}

export {
  addTimingMs,
  buildPreAttrs,
  getMarkupHighlighter,
  createCommonFenceOptions,
  emitFenceDecision,
  fenceTransportKey,
  getNowMs,
  installFenceRenderer,
  lineFeatures,
  orderTokenAttrs,
  prepareFenceRenderContext,
  renderFencePre,
  splitFenceBlockToLines,
}
