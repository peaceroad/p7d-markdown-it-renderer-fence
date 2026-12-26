import {
  appendStyleValue,
  createAttrComparator,
  escapeHtmlAttr,
  getInfoAttr,
  getLangFromClassAttr,
} from '../utils/attr-utils.js'
import {
  getTokenLineNotes,
  installLineNotesCoreRule,
  parseNamedNotes,
} from './line-notes.js'
import { resolveCommentNotes } from './comment-notes.js'
import { createLineNotePlan, createRangeLabeler } from './line-note-layout.js'
import {
  closeNote, createNoteLabel, emphasisTag, openNote, preLineHasEndNoteClass,
  renderAnnotatedFence, renderUnplacedNotes, wrapLineNoteGroups,
} from './render-line-notes.js'

const fenceTransportKey = '__rendererFenceTransport'
const lineFeatures = Object.freeze([
  'setLineNumber', 'line-number-skip', 'line-number-set', 'setEmphasizeLines',
  'lineEndSpanThreshold', 'comment-mark', 'line-notes',
])
// Repeating the group captures just the final one. Braces inside a quoted
// value belong to the value, including a literal "} {".
const infoAttrsReg = /^[^{\s]*\s*(?:\{((?:[^{}"']|"[^"]*"|'[^']*')*)\}\s*)+$/
const originalInfoKey = Symbol('rendererFenceOriginalInfo')
const infoSpaceReg = /\s/
const infoAttrBoundaryReg = /[\s{]/
const lineBreakReg = /\r\n?|\n/g
const tagReg = /<!--[\s\S]*?-->|<\/?([A-Za-z][A-Za-z0-9-]*)(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?\/?>/g
const styledSpanReg = /^<span(?:\s+(?:class|style)\s*=\s*(?:"[^"]*"|'[^']*'))+\s*>$/i
const preLineTag = '<span class="pre-line">'
const preLineNoNumberClass = 'pre-line-no-number'
const commentLineClass = 'pre-line-comment'
const closeTag = '</span>'
const closeTagLen = closeTag.length
const preWrapStyle = 'white-space: pre-wrap; overflow-wrap: anywhere;'
const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const nonNegativeIntReg = /^\d+$/
const positiveIntReg = /^[1-9]\d*$/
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

// Approximate columns on the source, before HTML escaping or syntax markup.
const reachesLineThreshold = (text, start, end, threshold) => {
  if ((end - start) * 2 < threshold) return false
  let width = 0
  for (let i = start; i < end; i++) {
    const point = text.codePointAt(i)
    if (point > 0xffff) i++
    width += point > 255 ? 2 : 1
    if (width >= threshold) return true
  }
  return false
}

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
    setHighlight: true,
    setLineNumber: true,
    setEmphasizeLines: true,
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
  opt.omitInlineStyles = opt.omitInlineStyles === true
  if (opt.omitInlineStyles) opt.setPreWrapStyle = false
  if (opt.wrapIndent != null) opt.wrapIndent = parseNonNegativeInteger(opt.wrapIndent)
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
  if (context.noteSkip) data.lineNotes = { status: 'skipped', ...context.noteSkip }
  if (context.timings) data.timings = finalizeFenceTimings(context.timings, context.fenceStartedAt)
  try {
    opt.onFenceDecision(data)
  } catch (e) {}
}

const parseNonNegativeInteger = (val) => {
  const str = String(val ?? '')
  if (!nonNegativeIntReg.test(str)) return null
  const num = Number(str)
  if (!Number.isSafeInteger(num) || num < 0) return null
  return num
}

const parsePositiveLineIndex = (val) => {
  const str = String(val ?? '').trim()
  if (!positiveIntReg.test(str)) return null
  const num = Number(str)
  if (!Number.isSafeInteger(num) || num <= 0) return null
  return num
}

const isTruthyAttrValue = (val) => val !== 'false' && val !== '0'

const scanMixedLines = (text, visit) => {
  let start = 0
  let count = 0
  while (start < text.length) {
    lineBreakReg.lastIndex = start
    const match = lineBreakReg.exec(text)
    const end = match ? match.index : text.length
    if (visit) visit(start, end, count)
    count++
    if (!match) break
    start = end + match[0].length
  }
  return count
}

// Markdown-it normalizes to LF. Avoid a regex match object per source line.
// A final break terminates the current line without adding a blank row.
const scanLogicalLines = (text, visit) => {
  if (text.includes('\r')) return scanMixedLines(text, visit)
  let start = 0
  let count = 0
  while (start < text.length) {
    const end = text.indexOf('\n', start)
    if (visit) visit(start, end < 0 ? text.length : end, count)
    count++
    if (end < 0) break
    start = end + 1
  }
  return count
}

const isLineStartWhitespaceCode = (code) => {
  return code <= 32 || code === 160 || code === 0xFEFF
}

const lineStartsWithAfterIndent = (str, start, end, marker) => {
  let pos = start
  while (pos < end && isLineStartWhitespaceCode(str.charCodeAt(pos))) pos++
  return str.startsWith(marker, pos)
}

const normalizeLineRanges = (value, maxLine) => {
  const normalized = []
  if (!value || maxLine <= 0) return normalized
  let previousStart = 0
  let needsSort = false
  for (const part of String(value).split(',')) {
    const hyphen = part.indexOf('-')
    let start
    let end
    if (hyphen === -1) {
      start = end = parsePositiveLineIndex(part)
    } else {
      const left = part.slice(0, hyphen).trim()
      const right = part.slice(hyphen + 1).trim()
      if (!left && !right) continue
      start = left ? parsePositiveLineIndex(left) : 1
      end = right ? parsePositiveLineIndex(right) : Infinity
    }
    if (start == null || end == null) continue
    if (start > end) [start, end] = [end, start]
    if (start > maxLine) continue
    if (previousStart > start) needsSort = true
    normalized.push([start, Math.min(end, maxLine)])
    previousStart = start
  }
  if (normalized.length < 2) return normalized
  if (needsSort) normalized.sort((a, b) => a[0] - b[0] || a[1] - b[1])

  let writeIndex = 1
  for (let i = 1; i < normalized.length; i++) {
    const previous = normalized[writeIndex - 1]
    const current = normalized[i]
    if (current[0] <= previous[1] + 1) {
      if (current[1] > previous[1]) previous[1] = current[1]
      continue
    }
    normalized[writeIndex] = current
    writeIndex++
  }
  normalized.length = writeIndex
  return normalized
}

const getLineNumberSets = (value, maxLine) => {
  const sets = []
  for (const part of String(value).split(',')) {
    const colon = part.indexOf(':')
    if (colon === -1) continue
    const line = parsePositiveLineIndex(part.slice(0, colon))
    if (line == null || line > maxLine) continue
    const setNumber = parseNonNegativeInteger(part.slice(colon + 1).trim())
    if (setNumber != null) sets[line - 1] = setNumber
  }
  return sets
}

const openPreLine = (hidden, setNumber, lineNote, useLabels) => {
  if (!hidden && setNumber == null && !lineNote) return preLineTag
  let tag = '<span class="pre-line'
  if (hidden) tag += ' ' + preLineNoNumberClass
  if (lineNote) tag += ' ' + preLineHasEndNoteClass
  tag += '"'
  if (setNumber != null) {
    tag += useLabels ? ` data-pre-line-label="${setNumber}"` : ` style="counter-set:pre-line-number ${setNumber};"`
  }
  return lineNote ? openNote(tag, lineNote) : tag + '>'
}

// Shiki and highlight.js usually emit complete spans within a single line.
// Count those without allocating a match and a stack entry for every tag.
const containsOnlyBalancedSpans = line => {
  let depth = 0
  for (let i = line.indexOf('<'); i !== -1; i = line.indexOf('<', i + 1)) {
    if (line.startsWith('</span>', i)) {
      if (!depth) return false
      depth--
      i += closeTagLen - 1
    } else if (line.startsWith('<span class="', i) || line.startsWith('<span style="', i)) {
      const end = line.indexOf('"', i + '<span class="'.length)
      if (end < 0 || line[end + 1] !== '>') return false
      depth++
      i = end + 1
    } else return false
  }
  return depth === 0
}

const balanceLineTags = (lines, n, line, tagStack, split) => {
  if (!tagStack.length && containsOnlyBalancedSpans(line)) return line
  tagReg.lastIndex = 0
  let match
  while ((match = tagReg.exec(line)) !== null) {
    const [tag, name] = match
    if (!name) continue // HTML comment
    if (tag.startsWith('</')) {
      const open = tagStack[tagStack.length - 1]
      if (open && (open[1] === name || open[1].toLowerCase() === name.toLowerCase())) tagStack.pop()
    } else if (!tag.endsWith('/>') && !voidTags.has(name.toLowerCase())) {
      tagStack.push(match)
    }
  }
  if (!split || !tagStack.length) return line
  for (let i = tagStack.length - 1; i >= 0; i--) {
    const [tag, name] = tagStack[i]
    const tagName = name.toLowerCase()
    line += `</${tagName}>`
    // Carry syntax highlighting across lines without copying IDs or other attributes.
    const reopen = tagName === 'span' && styledSpanReg.test(tag) ? tag : `<${tagName}>`
    lines[n + 1] = reopen + lines[n + 1]
  }
  tagStack.length = 0
  return line
}

const splitFenceBlockToLines = (content, context, opt, mode, highlighted = false) => {
  if (opt._lineFeaturesDisabled) return null
  const { token, startNumber, lineNumberSkipValue, lineNumberSetValue, lineNotes, timings } = context
  const needLineNumber = startNumber >= 0
  const threshold = opt.lineEndSpanThreshold
  const endSpanTag = opt._lineEndSpanTag
  // A markup fallback can have a different line count from the API source.
  const apiRanges = mode === 'api' ? context.apiEmphasisRanges : undefined
  const hasEmphasis = apiRanges ? apiRanges.length > 0 : !!context.emphasisValue
  const marker = mode === 'markup' && context.commentMarkValue
  const hasCommentCandidate = marker && token.content.includes(marker)
  if (!needLineNumber && !endSpanTag && !lineNotes && !hasEmphasis && !hasCommentCandidate) return null

  const splitStartedAt = timings ? getNowMs() : 0
  // markdown-it normalizes source to LF, but highlighters can return mixed endings.
  const breaks = content.includes('\r') ? content.match(lineBreakReg) : null
  const lines = content.split(breaks ? lineBreakReg : '\n')
  const last = lines.length - 1
  const hasLastLine = lines[last].length > 0
  let lineCount = hasLastLine ? lines.length : last
  // Escaping preserves newlines. Only a highlighter can change the line mapping.
  const advanced = needLineNumber && (lineNumberSkipValue !== undefined || lineNumberSetValue !== undefined)
  const direct = (hasCommentCandidate || endSpanTag) && !highlighted && content === token.content
  const checkCommentInline = direct && hasCommentCandidate
  let sourceLines = lineCount
  let commentLines = null
  let longLines = null
  if (!direct && (hasCommentCandidate || endSpanTag)) {
    // One source pass for comments, spacer decisions and the mapping check.
    if (hasCommentCandidate) commentLines = []
    if (endSpanTag) longLines = []
    const source = token.content
    sourceLines = scanLogicalLines(source, (start, end, index) => {
      if (commentLines && lineStartsWithAfterIndent(source, start, end, marker)) commentLines[index] = true
      if (longLines && reachesLineThreshold(source, start, end, threshold)) longLines[index] = true
    })
  } else if (highlighted && (advanced || lineNotes || (hasLastLine && (needLineNumber || hasEmphasis)))) {
    sourceLines = scanLogicalLines(token.content)
  }
  // Shiki classic emits an empty line span after a final newline. Keep its HTML
  // but exclude it from the mapping only when the source confirms the boundary.
  if (sourceLines === last && lines[last] === '<span class="line"></span>' && token.content.endsWith('\n')) {
    lineCount = last
  }
  const mapped = sourceLines === lineCount
  if (!mapped || !commentLines?.length) commentLines = null
  const wrapCount = mapped ? lineCount : last
  let lineNotePlan = null
  if (mapped && lineNotes) {
    // A simple offset cannot describe displayed numbers after a reset or skip.
    const offset = needLineNumber ? startNumber - 1 : 0
    lineNotePlan = createLineNotePlan(context, lineCount, advanced ? null : offset)
  }
  if (lineNotes && !lineNotePlan) {
    if (opt.onFenceDecision) context.noteSkip = { reason: mapped ? 'invalid-target' : 'line-count-mismatch' }
    // Markup will restore the original source. Do not balance or decorate
    // highlighted lines that cannot be used.
    if (context.noteSource) {
      if (timings) addTimingMs(timings, 'lineSplitMs', getNowMs() - splitStartedAt)
      return null
    }
  }
  let noteIndex = 0
  let nextNote = lineNotePlan?.items[0]
  const skipRanges = mapped && advanced && lineNumberSkipValue ? normalizeLineRanges(lineNumberSkipValue, lineCount) : null
  const sets = mapped && advanced && lineNumberSetValue ? getLineNumberSets(lineNumberSetValue, lineCount) : null
  const needLineWrap = needLineNumber || !!lineNotePlan
  const groups = lineNotePlan?.groups
  // Ordinary numbering starts at 1 in CSS. For custom sequences, explicit
  // labels also work in browsers with only string-valued attr().
  const useLabels = needLineNumber && opt.omitInlineStyles && (startNumber !== 1 || !!sets?.length)
  const labelThrough = advanced && lineNotePlan?.hasRanges ? createRangeLabeler(lineNotePlan.items) : null
  let nextLabel = startNumber
  let skipIndex = 0
  let skip = skipRanges?.[0]

  const ranges = hasEmphasis ? apiRanges ?? normalizeLineRanges(context.emphasisValue, lineCount) : null
  // Without line numbers a wrapper can still cut through a multiline token.
  // Split syntax spans only at boundaries that need a new outer wrapper.
  const lastEmphasis = highlighted && ranges?.length ? ranges[ranges.length - 1][1] : 0
  const lastBoundary = needLineWrap ? last : Math.max(commentLines?.length ?? 0, lastEmphasis)
  const tagStack = highlighted && lastBoundary ? [] : null
  const pendingLines = needLineWrap || endSpanTag || checkCommentInline ? lines.length : lastBoundary
  let rangeIndex = 0
  for (let n = 0; n < pendingLines; n++) {
    let line = lines[n]
    if (endSpanTag && mapped && (longLines ? longLines[n] : reachesLineThreshold(line, 0, line.length, threshold))) {
      line = line.endsWith(closeTag)
        ? line.slice(0, -closeTagLen) + endSpanTag + closeTag
        : line + endSpanTag
    }
    if (tagStack && n < last && n < lastBoundary && (tagStack.length || line.includes('<'))) {
      let split = needLineWrap || commentLines?.[n] || commentLines?.[n + 1]
      if (!split && ranges) {
        while (rangeIndex < ranges.length && ranges[rangeIndex][1] < n + 1) rangeIndex++
        const range = ranges[rangeIndex]
        split = range && range[0] <= wrapCount && (range[0] === n + 2 || range[1] === n + 1)
      }
      line = balanceLineTags(lines, n, line, tagStack, split)
    }
    if (checkCommentInline ? lineStartsWithAfterIndent(lines[n], 0, lines[n].length, marker) : commentLines?.[n]) {
      line = `<span class="${commentLineClass}">` + line + closeTag
    }
    if (needLineWrap && n < wrapCount) {
      if (skip && n >= skip[1]) skip = skipRanges[++skipIndex]
      const hidden = skip && n + 1 >= skip[0]
      let number = hidden ? undefined : sets?.[n]
      if (labelThrough && (hidden || (number != null && number !== nextLabel))) {
        labelThrough(n, nextLabel, hidden)
      }
      if ((useLabels || labelThrough) && !hidden) {
        const visible = number ?? nextLabel
        if (useLabels) number = visible
        nextLabel = visible + 1
      }
      let note = null
      if (nextNote && nextNote.from === n + 1) {
        // Multi-line notes wrap the group, unless overlaps require the list layout.
        if (!groups || nextNote.from === nextNote.to) note = nextNote
        nextNote = lineNotePlan.items[++noteIndex]
      }
      line = openPreLine(hidden, number, note, useLabels) + line
      if (note) line += closeNote(note, lineNotePlan.noteLabel)
      // Breaks between block rows can collapse in selections. Give each
      // row its own original break, including numbered blank lines.
      if (n < last) line += breaks ? breaks[n] : '\n'
      line += closeTag
    }
    lines[n] = line
  }

  if (labelThrough) labelThrough(wrapCount, nextLabel)
  if (ranges && !groups) {
    for (const [start, end] of ranges) {
      // A trailing fragment without a matching source line cannot start a wrapper.
      if (start > wrapCount) break
      const open = emphasisTag(lineNotePlan?.rowCount ? end - start + 1 : 1)
      lines[start - 1] = open + lines[start - 1]
      if (!needLineWrap && end < lines.length) lines[end] = closeTag + lines[end]
      else lines[Math.min(end, wrapCount) - 1] += closeTag
    }
  }
  if (breaks && !needLineWrap) {
    for (let i = 0; i < last; i++) lines[i] += breaks[i]
  }
  if (groups) wrapLineNoteGroups(lines, lineNotePlan, ranges ?? [])
  const result = lines.join(breaks || needLineWrap ? '' : '\n')
  if (timings) addTimingMs(timings, 'lineSplitMs', getNowMs() - splitStartedAt)
  return { content: result, lineNotePlan }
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

const buildPreAttrs = ({ wrapEnabled, wrapIndent }, opt, lines, attrs = []) => {
  const hasAttrs = attrs.length > 0
  if (wrapEnabled) {
    const wrap = hasAttrs && attrs.find(attr => attr[0] === 'data-pre-wrap')
    if (wrap) wrap[1] = 'true'
    else attrs.push(['data-pre-wrap', 'true'])
  }
  // The note column can wrap code even without an explicit wrap attribute.
  const indentEnabled = wrapIndent != null && (wrapEnabled || !!lines?.lineNotePlan)
  if (indentEnabled) {
    const attr = hasAttrs && attrs.find(pair => pair[0] === 'data-pre-wrap-indent')
    if (attr) attr[1] = String(wrapIndent)
    else attrs.push(['data-pre-wrap-indent', String(wrapIndent)])
  }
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

// Keep the parsed fence and its source map intact for editors and retry paths.
const copyAttrs = attrs => attrs.map(pair => pair.slice())
const copyFence = token => Object.assign(
  Object.create(Object.getPrototypeOf(token)), token,
  { attrs: token.attrs ? copyAttrs(token.attrs) : null },
)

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
      if (close < 0) continue
      const info = token.info.trimEnd()
      if (info.endsWith('}') && info !== token.info) token.info = info
      if (close < info.length - 1) originals.set(token, info.trimStart())
    }
  })
  return originals
}

// Resolve the language and comment syntax during parsing without building any
// renderer attributes. Later plugins may still change the fence before render.
const readFenceInfo = (token, opt, unescapeAll, readOnly, source = token) => {
  const rawInfo = token.info.trim()
  // Only literal braces introduce plugin attributes. Other info follows markdown-it.
  const match = rawInfo.endsWith('}') ? infoAttrsReg.exec(rawInfo) : null
  const info = rawInfo ? unescapeAll(rawInfo).trim() : ''
  const langEnd = info.search(match ? infoAttrBoundaryReg : infoSpaceReg)
  let lang = langEnd < 0 ? info : info.slice(0, langEnd)
  const langAttrs = langEnd < 0 ? '' : info.slice(langEnd).trimStart()

  const original = match && opt._originalInfo?.get(source)
  const consumed = original && original !== rawInfo && original.startsWith(rawInfo)
  if (match?.[1] && !consumed) {
    if (readOnly) token = copyFence(token)
    for (const [name, value] of getInfoAttr(match[1])) {
      if (name === 'class' || name === 'css-module') token.attrJoin(name, value)
      else token.attrSet(name, value)
    }
  }
  const addLangClass = lang && lang !== 'samp'
  let commentMarkValue
  let tagOverride = ''
  if (token.attrs) {
    for (const [name, value] of token.attrs) {
      if (name === 'class' && !addLangClass) lang = getLangFromClassAttr(value, opt.langPrefix) || lang
      else if (name === 'samp' || name === 'code') tagOverride = isTruthyAttrValue(value) ? name : ''
      else if (name === 'comment-mark' || name === 'data-pre-comment-mark') commentMarkValue = value
    }
  }
  if (!readOnly && addLangClass) {
    const langClass = opt.langPrefix + lang
    const existingClass = token.attrs && token.attrGet('class')
    token.attrSet('class', existingClass ? langClass + ' ' + existingClass : langClass)
  }
  const isSamp = tagOverride ? tagOverride === 'samp' : opt._sampLangSet.has(lang)
  return { lang, langAttrs, isSamp, commentMarkValue }
}

// A bare samp or an unlabelled fence never calls the markup highlighter.
const canHighlightMarkup = (md, opt, lang) => opt.setHighlight && lang && lang !== 'samp' && md.options.highlight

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
  return (token, sidecar, info = readFenceInfo(token, opt, md.utils.unescapeAll, true), cached) => {
    const { lang, isSamp } = info
    const commentMarkValue = !lang && !isSamp ? info.commentMarkValue : undefined
    const owned = !ch && opt.useHighlightPre && canHighlightMarkup(md, opt, lang)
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

  md.renderer.rules.fence = (tokens, idx, options, env, slf) => {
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
}

const prepareFenceRenderContext = (source, idx, opt, unescapeAll, reader) => {
  const cached = getTokenLineNotes(source)
  const hasComments = cached?.source !== undefined
  const token = hasComments ? copyFence(source) : source
  if (!hasComments && source.attrs) token.attrs = copyAttrs(source.attrs)
  const timingEnabled = opt.onFenceDecisionTiming
  const fenceStartedAt = timingEnabled ? getNowMs() : 0
  const timings = timingEnabled ? {} : null

  const info = readFenceInfo(token, opt, unescapeAll, false, source)
  const { lang, langAttrs, isSamp, commentMarkValue } = info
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
  let emphasisValue
  let lineNumberSkipValue
  let lineNumberSetValue
  let wrapEnabled = false
  let notesBelow = false
  let wrapIndent = opt.wrapIndent
  const attrNormalizeStartedAt = timingEnabled ? getNowMs() : 0

  if (token.attrs && !(token.attrs.length === 1 && token.attrs[0][0] === 'class')) {
    const newAttrs = []
    let aliases
    let startValue
    let style

    for (const attr of token.attrs) {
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
          emphasisValue = val
          break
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
        newAttrs.push(attr)
      } else {
        if (!aliases) aliases = new Map()
        aliases.set(canonical, val)
      }
    }
    token.attrs = newAttrs
    if (aliases) {
      for (const [name, value] of aliases) token.attrSet(name, value)
    }
    if (opt.setLineNumber && startValue !== undefined) {
      startNumber = parseNonNegativeInteger(startValue) ?? -1
      if (startNumber >= 0 && !opt.omitInlineStyles) {
        const counter = 'counter-set:pre-line-number ' + startNumber + ';'
        if (style) style[1] = appendStyleValue(style[1], counter)
        else newAttrs.push(['style', counter])
      }
    }
    if (lineNotes && startValue !== undefined && startNumber < 0) {
      // Notes still need line wrappers, even with an inactive start attribute.
      token.attrSet('data-pre-line-numbers', 'false')
    }
  }

  if (timingEnabled) addTimingMs(timings, 'attrNormalizeMs', getNowMs() - attrNormalizeStartedAt)
  if (lineNotes) token.attrSet('data-pre-line-notes', 'true')

  return {
    token,
    lang,
    langAttrs,
    isSamp,
    startNumber,
    emphasisValue: opt.setEmphasizeLines ? emphasisValue : undefined,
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
  canHighlightMarkup,
  commentLineClass,
  createCommonFenceOptions,
  emitFenceDecision,
  fenceTransportKey,
  getNowMs,
  installFenceRenderer,
  lineFeatures,
  lineStartsWithAfterIndent,
  normalizeLineRanges,
  orderTokenAttrs,
  prepareFenceRenderContext,
  renderFencePre,
  scanLogicalLines,
  splitFenceBlockToLines,
}
