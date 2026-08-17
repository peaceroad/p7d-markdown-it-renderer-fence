import {
  appendStyleValue,
  createAttrOrderIndexGetter,
  escapeHtmlAttr,
  getInfoAttr,
  getLangFromClassAttr,
} from '../utils/attr-utils.js'
import {
  getTokenLineNotes,
} from './line-notes.js'

const infoReg = /^([^{\s]*)(?:\s*\{(.*)\})?$/
const tagReg = /<\/?([A-Za-z][A-Za-z0-9-]*)(?:\s+[^>]*?)?\/?\s*>/g
const preLineTag = '<span class="pre-line">'
const preLineNoNumberClass = 'pre-line-no-number'
const preLineHasEndNoteClass = 'pre-line-has-end-note'
const preLineContentClass = 'pre-line-content'
const emphOpenTag = '<span class="pre-lines-emphasis">'
const commentLineClass = 'pre-line-comment'
const preWithLineNotesClass = 'pre-wrapper-line-notes'
const lineNoteLayerClass = 'pre-line-note-layer'
const lineNoteClass = 'pre-line-note'
const closeTag = '</span>'
const closeTagLen = closeTag.length
const defaultPreLineTags = { open: preLineTag, close: closeTag }
const preWrapStyle = 'white-space: pre-wrap; overflow-wrap: anywhere;'
const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const nonNegativeIntReg = /^\d+$/
const positiveIntReg = /^[1-9]\d*$/
const attrOrderRankCacheMaxSize = 256

const getLineNoteIdPrefix = (token, idx) => {
  const tokenMap = token && Array.isArray(token.map) ? token.map : null
  const mapStart = tokenMap && Number.isSafeInteger(tokenMap[0]) ? tokenMap[0] + 1 : 0
  const tokenIndex = Number.isSafeInteger(idx) ? idx + 1 : 0
  return `pre-line-note-${mapStart}-${tokenIndex}`
}

const getLineVisualLengthIgnoringTags = (line, threshold) => {
  let len = 0
  let inTag = false
  for (let i = 0; i < line.length; i++) {
    const code = line.charCodeAt(i)
    if (inTag) {
      if (code === 62) inTag = false // >
      continue
    }
    if (code === 60) { // <
      inTag = true
      continue
    }
    len += code > 255 ? 2 : 1
    if (len >= threshold) return len
  }
  return len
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

const applyLineEndAlias = (opt, sourceOption) => {
  if (sourceOption && sourceOption.lineEndSpanThreshold == null && sourceOption.setLineEndSpan != null) {
    opt.lineEndSpanThreshold = sourceOption.setLineEndSpan
  }
}

const createCommonFenceOptionDefaults = (md) => {
  return {
    attrsOrder: ['class', 'id', 'data-*', 'style'],
    setHighlight: true,
    setLineNumber: true,
    setEmphasizeLines: true,
    lineEndSpanThreshold: 0,
    lineEndSpanClass: 'pre-lineend-spacer',
    setPreWrapStyle: true,
    useHighlightPre: false,
    onFenceDecision: null,
    onFenceDecisionTiming: false,
    sampLang: 'shell,console',
    langPrefix: md.options.langPrefix || 'language-',
  }
}

const finalizeCommonFenceOption = (opt) => {
  const sampLangs = ['samp']
  const extraSampLangs = String(opt.sampLang ?? '').split(',')
  for (let i = 0; i < extraSampLangs.length; i++) {
    const lang = extraSampLangs[i].trim()
    if (lang) sampLangs.push(lang)
  }
  opt._sampLangSet = new Set(sampLangs)
  opt._attrOrderIndex = createAttrOrderIndexGetter(opt.attrsOrder || [])
  opt._attrOrderRankCache = new Map()
  opt.lineEndSpanClass = escapeHtmlAttr(opt.lineEndSpanClass)
  return opt
}

const emitFenceDecision = (opt, data) => {
  if (!opt || typeof opt.onFenceDecision !== 'function') return
  try {
    opt.onFenceDecision(data)
  } catch (e) {}
}

const parseStartNumber = (val) => {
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

const escapeHtmlText = (value) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const getLogicalLineCount = (text) => {
  const str = String(text ?? '')
  if (!str) return 0
  let count = 1
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    if (ch !== 10 && ch !== 13) continue
    if (ch === 13 && i + 1 < str.length && str.charCodeAt(i + 1) === 10) i++
    count++
  }
  const last = str.charCodeAt(str.length - 1)
  if (last === 10 || last === 13) count--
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

const scanLogicalLineBounds = (str, onLine) => {
  let lineStart = 0
  let lineIndex = 0

  for (let i = 0; i <= str.length; i++) {
    const code = i < str.length ? str.charCodeAt(i) : 10
    if (code !== 10 && code !== 13) continue
    onLine(lineStart, i, lineIndex)
    if (code === 13 && i + 1 < str.length && str.charCodeAt(i + 1) === 10) i++
    lineStart = i + 1
    lineIndex++
  }
}

const getCommentLineFlags = (text, commentMarkValue) => {
  const str = String(text ?? '')
  const marker = String(commentMarkValue ?? '')
  if (!str || !marker) return null
  const flags = []
  let hasComment = false

  scanLogicalLineBounds(str, (lineStart, lineEnd, lineIndex) => {
    if (lineStartsWithAfterIndent(str, lineStart, lineEnd, marker)) {
      flags[lineIndex] = true
      hasComment = true
    }
  })

  return hasComment ? flags : null
}

const getCommentLineRanges = (text, commentMarkValue) => {
  const str = String(text ?? '')
  const marker = String(commentMarkValue ?? '')
  if (!str || !marker) return null
  const ranges = []

  scanLogicalLineBounds(str, (lineStart, lineEnd) => {
    if (lineEnd > lineStart && lineStartsWithAfterIndent(str, lineStart, lineEnd, marker)) {
      ranges.push([lineStart, lineEnd])
    }
  })

  return ranges.length ? ranges : null
}

const parseLineRangeList = (attrVal, parseValue) => {
  const str = String(attrVal ?? '')
  if (!str) return []
  const result = []
  for (const partRaw of str.split(',')) {
    const part = partRaw.trim()
    if (!part) continue
    const hyphen = part.indexOf('-')
    if (hyphen === -1) {
      const n = parseValue(part)
      if (n != null) result.push([n, n])
      continue
    }
    const start = part.slice(0, hyphen).trim()
    const end = part.slice(hyphen + 1).trim()
    const s = start ? parseValue(start) : null
    const e = end ? parseValue(end) : null
    if (s == null && e == null) continue
    if (start && s == null) continue
    if (end && e == null) continue
    result.push([s, e])
  }
  return result
}

const getEmphasizeLines = (attrVal) => {
  return parseLineRangeList(attrVal, parsePositiveLineIndex)
}

const getLineNumberSkipRanges = (attrVal) => {
  return parseLineRangeList(attrVal, parsePositiveLineIndex)
}

const normalizeEmphasisRanges = (emphasizeLines, maxLine) => {
  const normalized = []
  if (!emphasizeLines || !emphasizeLines.length || maxLine <= 0) return normalized
  let previousStart = -1
  let needsSort = false
  for (const range of emphasizeLines) {
    let s = range[0]
    let e = range[1]
    if (s == null) s = 1
    if (e == null) e = maxLine
    if (!Number.isFinite(s) || !Number.isFinite(e) || s <= 0 || e <= 0) continue
    if (s > e) {
      const tmp = s
      s = e
      e = tmp
    }
    if (s > maxLine || e < 1) continue
    if (e > maxLine) e = maxLine
    if (previousStart > s) needsSort = true
    normalized.push([s, e])
    previousStart = s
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

const getLineNumberSetEntries = (attrVal) => {
  const str = String(attrVal ?? '')
  if (!str) return []
  const result = []
  for (const partRaw of str.split(',')) {
    const part = partRaw.trim()
    if (!part) continue
    const colon = part.indexOf(':')
    if (colon === -1) continue
    const lineNumber = parsePositiveLineIndex(part.slice(0, colon).trim())
    const setNumber = parseStartNumber(part.slice(colon + 1).trim())
    if (lineNumber == null || setNumber == null) continue
    result.push([lineNumber, setNumber])
  }
  return result
}

const createSparseLineFlagMap = (ranges, maxLine) => {
  const normalized = normalizeEmphasisRanges(ranges, maxLine)
  if (!normalized.length) return null
  const flags = []
  for (let i = 0; i < normalized.length; i++) {
    const range = normalized[i]
    for (let line = range[0]; line <= range[1]; line++) flags[line - 1] = true
  }
  return flags
}

const createSparseLineSetMap = (entries, maxLine, hidden) => {
  if (!entries || !entries.length || maxLine <= 0) return null
  const sets = []
  let hasValue = false
  for (let i = 0; i < entries.length; i++) {
    const line = entries[i][0]
    const value = entries[i][1]
    if (!Number.isSafeInteger(line) || line <= 0 || line > maxLine) continue
    if (hidden && hidden[line - 1]) continue
    sets[line - 1] = value
    hasValue = true
  }
  return hasValue ? sets : null
}

const buildAdvancedLineNumberPlan = (skipRanges, setEntries, lineCount) => {
  const hasSkip = !!(skipRanges && skipRanges.length)
  const hasSet = !!(setEntries && setEntries.length)
  if (!hasSkip && !hasSet) return null
  const hidden = hasSkip ? createSparseLineFlagMap(skipRanges, lineCount) : null
  const sets = hasSet ? createSparseLineSetMap(setEntries, lineCount, hidden) : null
  if (!hidden && !sets) return null
  return { hidden, sets }
}

const resolveAdvancedLineNumberPlan = (lineNumberSkipValue, lineNumberSetValue, sourceLineCount, renderedLineCount) => {
  const hasSkipValue = lineNumberSkipValue !== undefined
  const hasSetValue = lineNumberSetValue !== undefined
  if (!hasSkipValue && !hasSetValue) return null
  if (!Number.isSafeInteger(sourceLineCount) || sourceLineCount <= 0) return null
  if (sourceLineCount !== renderedLineCount) return null
  const skipRanges = hasSkipValue ? getLineNumberSkipRanges(lineNumberSkipValue) : null
  const setEntries = hasSetValue ? getLineNumberSetEntries(lineNumberSetValue) : null
  return buildAdvancedLineNumberPlan(skipRanges, setEntries, sourceLineCount)
}

const createLineNotePlan = (lineNotes, maxLine, idPrefix) => {
  if (!Array.isArray(lineNotes) || !lineNotes.length || maxLine <= 0) return null
  const anchors = []
  const items = []
  const noteIdPrefix = String(idPrefix || 'pre-line-note')
  let prevFrom = 0
  let prevTo = 0
  let needsSort = false
  for (let i = 0; i < lineNotes.length; i++) {
    const note = lineNotes[i]
    if (!note || !Number.isSafeInteger(note.from) || !Number.isSafeInteger(note.to)) continue
    let from = note.from
    let to = note.to
    if (from > to) {
      const swap = from
      from = to
      to = swap
    }
    if (to < 1 || from > maxLine) continue
    if (from < 1) from = 1
    if (to > maxLine) to = maxLine
    if (anchors[from - 1] !== undefined) return null
    const lineCount = Number.isSafeInteger(note.lineCount) && note.lineCount > 0
      ? note.lineCount
      : Math.max(getLogicalLineCount(note.text), 1)
    const item = {
      from,
      to,
      label: from === to ? String(from) : `${from}-${to}`,
      html: escapeHtmlText(note.text),
      anchorName: `--pre-line-note-${from}`,
      id: `${noteIdPrefix}-${from}`,
      lineCount,
      width: note.width || '',
    }
    anchors[from - 1] = item
    items.push(item)
    if (!needsSort && items.length > 1 && (from < prevFrom || (from === prevFrom && to < prevTo))) {
      needsSort = true
    }
    prevFrom = from
    prevTo = to
  }
  if (!items.length) return null

  if (needsSort) items.sort((a, b) => a.from - b.from || a.to - b.to)
  let canAnchor = true
  let previousVisualEnd = 0
  let overflowLines = 0
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const visualEnd = item.from + item.lineCount - 1
    if (item.from <= previousVisualEnd) canAnchor = false
    if (visualEnd > maxLine) overflowLines = Math.max(overflowLines, visualEnd - maxLine)
    previousVisualEnd = visualEnd
  }

  return {
    anchors,
    items,
    canAnchor,
    overflowLines,
  }
}

const resolveLineNotesPlan = (lineNotes, sourceLineCount, renderedLineCount, idPrefix) => {
  if (!Array.isArray(lineNotes) || !lineNotes.length) return null
  if (!Number.isSafeInteger(sourceLineCount) || sourceLineCount <= 0) return null
  if (sourceLineCount !== renderedLineCount) return null
  return createLineNotePlan(lineNotes, sourceLineCount, idPrefix)
}

const buildPreLineTags = (hidden, setNumber, lineNote) => {
  if (!hidden && setNumber == null && !lineNote) return defaultPreLineTags
  let tag = '<span class="pre-line'
  if (hidden) tag += ' ' + preLineNoNumberClass
  if (lineNote) tag += ' ' + preLineHasEndNoteClass
  tag += '"'
  if (setNumber != null) tag += ` style="counter-set:pre-line-number ${setNumber};"`
  if (lineNote) {
    tag += ` data-pre-line-note-from="${lineNote.from}"`
    tag += ` data-pre-line-note-to="${lineNote.to}"`
  }
  tag += '>'
  if (!lineNote) return { open: tag, close: closeTag }
  const describedByAttr = lineNote.id ? ` aria-describedby="${lineNote.id}"` : ''
  return {
    open: `${tag}<span class="${preLineContentClass}" style="anchor-name:${lineNote.anchorName};"${describedByAttr}>`,
    close: `${closeTag}${closeTag}`,
  }
}

const splitFenceBlockToLines = (content, emphasizeLines, needLineNumber, needEmphasis, needEndSpan, threshold, lineEndSpanClass, br, commentLines, commentClass, lineNumberPlan, lineNotePlan, wrapLastLine) => {
  const lines = content.split(br)
  const max = lines.length
  const logicalLineMax = wrapLastLine ? max : Math.max(max - 1, 0)
  const lineNumberHidden = lineNumberPlan ? lineNumberPlan.hidden : null
  const lineNumberSets = lineNumberPlan ? lineNumberPlan.sets : null
  const lineNoteAnchors = lineNotePlan ? lineNotePlan.anchors : null
  const hasLineNotes = !!lineNoteAnchors
  const needLineWrap = needLineNumber || hasLineNotes
  let emIdx = 0
  let emStart = -1
  let emEnd = -1
  let emphasisOpen = false
  if (needEmphasis && emphasizeLines && emphasizeLines.length) {
    emStart = emphasizeLines[0][0]
    emEnd = emphasizeLines[0][1]
  } else {
    needEmphasis = false
  }

  const endSpanTag = needEndSpan ? `<span class="${lineEndSpanClass}"></span>` : ''

  for (let n = 0; n < max; n++) {
    let line = lines[n]
    const hasNextLine = n < max - 1
    const isLogicalLine = n < logicalLineMax
    const doComment = commentLines && commentLines[n]
    const hidden = !!(lineNumberHidden && lineNumberHidden[n])
    const setNumber = lineNumberSets ? lineNumberSets[n] : undefined
    const lineNote = hasLineNotes ? lineNoteAnchors[n] : null
    let hasLt = false
    let hasLtChecked = false

    if (needEndSpan && threshold > 0) {
      if (!hasLtChecked) {
        hasLt = line.indexOf('<') !== -1
        hasLtChecked = true
      }
      let lineLen = 0
      if (!hasLt) {
        lineLen = line.length
      } else {
        lineLen = getLineVisualLengthIgnoringTags(line, threshold)
      }
      if (lineLen >= threshold) {
        if (line.endsWith(closeTag)) {
          line = line.slice(0, -closeTagLen) + endSpanTag + closeTag
        } else {
          line = line + endSpanTag
        }
      }
    }

    if (needLineWrap && isLogicalLine && hasNextLine) {
      if (!hasLtChecked) {
        hasLt = line.indexOf('<') !== -1
        hasLtChecked = true
      }
      if (hasLt && line.indexOf('>') !== -1) {
        const tagStack = []
        tagReg.lastIndex = 0
        let match
        while ((match = tagReg.exec(line)) !== null) {
          const fullMatch = match[0]
          const tagNameLower = match[1].toLowerCase()
          if (fullMatch.startsWith('</')) {
            if (tagStack[tagStack.length - 1] === tagNameLower) tagStack.pop()
          } else if (!fullMatch.endsWith('/>') && !voidTags.has(tagNameLower)) {
            tagStack.push(tagNameLower)
          }
        }
        for (let i = tagStack.length - 1; i >= 0; i--) {
          const tagName = tagStack[i]
          line += `</${tagName}>`
          lines[n + 1] = `<${tagName}>` + lines[n + 1]
        }
      }
    }

    if (doComment) {
      line = `<span class="${commentClass}">` + line + closeTag
    }

    if (needLineWrap && isLogicalLine) {
      const lineTags = buildPreLineTags(hidden, setNumber, lineNote)
      line = lineTags.open + line + lineTags.close
    }

    const opensEmphasis = needEmphasis && emIdx < emphasizeLines.length && emStart === n + 1
    const closesEmphasis = needEmphasis && emIdx < emphasizeLines.length && emEnd === n
    if (opensEmphasis) {
      line = emphOpenTag + line
    }
    if (closesEmphasis) {
      line = closeTag + line
      emIdx++
      const nextEmphasis = emphasizeLines[emIdx] || []
      emStart = nextEmphasis[0]
      emEnd = nextEmphasis[1]
    }
    if (opensEmphasis) emphasisOpen = true
    else if (closesEmphasis) emphasisOpen = false

    lines[n] = line
  }
  if (emphasisOpen && logicalLineMax > 0) {
    lines[logicalLineMax - 1] += closeTag
  }
  return lines.join(br)
}

const renderLineNotesLayer = (lineNotePlan) => {
  const items = lineNotePlan && lineNotePlan.items
  if (!items || !items.length) return ''
  let html = `<div class="${lineNoteLayerClass}">`
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    let style = `position-anchor:${item.anchorName};`
    if (item.width) style += ` --line-note-width:${item.width};`
    html += `<div id="${item.id}" class="${lineNoteClass}" role="note" data-pre-line-note-from="${item.from}" data-pre-line-note-to="${item.to}" data-pre-line-note-label="${item.label}" style="${style}">${item.html}</div>`
  }
  html += '</div>'
  return html
}

const wrapFencePreWithLineNotes = (preHtml, lineNotePlan) => {
  const items = lineNotePlan && lineNotePlan.items
  if (!items || !items.length) return preHtml + '\n'
  let attrs = ` class="${preWithLineNotesClass}"`
  if (lineNotePlan.canAnchor) attrs += ' data-pre-line-notes-layout="anchor"'
  if (lineNotePlan.overflowLines > 0) attrs += ` style="--pre-line-note-overflow-lines:${lineNotePlan.overflowLines};"`
  return `<div${attrs}>${preHtml}${renderLineNotesLayer(lineNotePlan)}</div>\n`
}

const orderTokenAttrs = (token, opt) => {
  const attrs = token.attrs
  if (!attrs || attrs.length < 2) return
  const rankCache = opt._attrOrderRankCache || new Map()
  const getRank = (name) => {
    let rank = rankCache.get(name)
    if (rank === undefined) {
      rank = opt._attrOrderIndex(name)
      if (rankCache.size >= attrOrderRankCacheMaxSize) rankCache.clear()
      rankCache.set(name, rank)
    }
    return rank
  }
  attrs.sort((a, b) => getRank(a[0]) - getRank(b[0]))
}

const prepareFenceRenderContext = (tokens, idx, opt) => {
  const token = tokens[idx]
  const info = token.info.trim()
  const match = info.match(infoReg)
  let lang = match ? match[1] : ''
  const langAttrs = match && info.length > lang.length ? info.slice(lang.length).trim() : ''
  const timingEnabled = !!(opt.onFenceDecisionTiming && typeof opt.onFenceDecision === 'function')
  const fenceStartedAt = timingEnabled ? getNowMs() : 0
  const timings = timingEnabled ? {} : null

  if (match && match[2]) {
    const infoAttrs = getInfoAttr(match[2])
    for (let i = 0; i < infoAttrs.length; i++) {
      const attr = infoAttrs[i]
      token.attrJoin(attr[0], attr[1])
    }
  }
  if (lang && lang !== 'samp') {
    const langClass = opt.langPrefix + lang
    const existingClass = token.attrGet('class')
    token.attrSet('class', existingClass ? langClass + ' ' + existingClass : langClass)
  }

  let startNumber = -1
  let emphasizeLines = []
  let lineNumberSkipValue
  let lineNumberSetValue
  let wrapEnabled = false
  let preWrapValue
  let commentMarkValue
  let tagOverride = ''
  const lineNotes = getTokenLineNotes(token)
  const lineNoteIdPrefix = lineNotes && lineNotes.length ? getLineNoteIdPrefix(token, idx) : ''
  const attrNormalizeStartedAt = timingEnabled ? getNowMs() : 0

  const classOnlyAttr = !!(
    token.attrs &&
    token.attrs.length === 1 &&
    token.attrs[0][0] === 'class'
  )
  if (classOnlyAttr) {
    const classLang = getLangFromClassAttr(token.attrs[0][1], opt.langPrefix)
    if (classLang) lang = classLang
  }

  if (token.attrs && !classOnlyAttr) {
    const newAttrs = []
    let dataPreStartIndex = -1
    let dataPreEmphasisIndex = -1
    let styleIndex = -1
    let dataPreCommentIndex = -1
    let dataPreLineNumberSkipIndex = -1
    let dataPreLineNumberSetIndex = -1
    let startValue
    let emphasisValue
    let styleValue
    let sawCommentMark = false
    let sawStartAttr = false
    let sawEmphasisAttr = false
    let sawLineNumberSkipAttr = false
    let sawLineNumberSetAttr = false
    let appendOrder = null

    for (const attr of token.attrs) {
      const name = attr[0]
      const val = attr[1]

      switch (name) {
        case 'class': {
          const classLang = getLangFromClassAttr(val, opt.langPrefix)
          if (classLang) lang = classLang
          newAttrs.push(attr)
          break
        }
        case 'style':
          styleIndex = newAttrs.length
          styleValue = val
          newAttrs.push(attr)
          break
        case 'data-pre-start':
          if (opt.setLineNumber) startNumber = parseStartNumber(val) ?? -1
          startValue = val
          dataPreStartIndex = newAttrs.length
          newAttrs.push(attr)
          break
        case 'line-number-start':
        case 'start':
        case 'pre-start':
          if (opt.setLineNumber) startNumber = parseStartNumber(val) ?? -1
          startValue = val
          if (!sawStartAttr) {
            if (!appendOrder) appendOrder = []
            appendOrder.push('start')
            sawStartAttr = true
          }
          break
        case 'data-pre-emphasis':
          if (opt.setEmphasizeLines) emphasizeLines = getEmphasizeLines(val)
          dataPreEmphasisIndex = newAttrs.length
          newAttrs.push(attr)
          break
        case 'data-pre-comment-mark':
          dataPreCommentIndex = newAttrs.length
          commentMarkValue = val
          newAttrs.push(attr)
          break
        case 'data-pre-line-number-skip':
          dataPreLineNumberSkipIndex = newAttrs.length
          lineNumberSkipValue = val
          newAttrs.push(attr)
          break
        case 'data-pre-line-number-set':
          dataPreLineNumberSetIndex = newAttrs.length
          lineNumberSetValue = val
          newAttrs.push(attr)
          break
        case 'data-pre-line-number-reset':
          break
        case 'em-lines':
        case 'emphasize-lines':
          if (opt.setEmphasizeLines) emphasizeLines = getEmphasizeLines(val)
          emphasisValue = val
          if (!sawEmphasisAttr) {
            if (!appendOrder) appendOrder = []
            appendOrder.push('emphasis')
            sawEmphasisAttr = true
          }
          break
        case 'comment-mark':
          commentMarkValue = val
          if (!sawCommentMark) {
            if (!appendOrder) appendOrder = []
            appendOrder.push('comment')
            sawCommentMark = true
          }
          break
        case 'samp':
          tagOverride = isTruthyAttrValue(val) ? 'samp' : ''
          break
        case 'code':
          tagOverride = isTruthyAttrValue(val) ? 'code' : ''
          break
        case 'line-number-skip':
        case 'pre-line-number-skip':
          lineNumberSkipValue = val
          if (!sawLineNumberSkipAttr) {
            if (!appendOrder) appendOrder = []
            appendOrder.push('line-number-skip')
            sawLineNumberSkipAttr = true
          }
          break
        case 'line-number-set':
        case 'pre-line-number-set':
          lineNumberSetValue = val
          if (!sawLineNumberSetAttr) {
            if (!appendOrder) appendOrder = []
            appendOrder.push('line-number-set')
            sawLineNumberSetAttr = true
          }
          break
        case 'line-number-reset':
        case 'pre-line-number-reset':
          break
        case 'data-pre-wrap':
          preWrapValue = val
          if (val === '' || val === 'true') wrapEnabled = true
          break
        case 'wrap':
        case 'pre-wrap':
          if (val === '' || val === 'true') wrapEnabled = true
          break
        default:
          newAttrs.push(attr)
      }
    }

    if (startValue !== undefined && dataPreStartIndex >= 0) newAttrs[dataPreStartIndex][1] = startValue
    if (emphasisValue !== undefined && dataPreEmphasisIndex >= 0) newAttrs[dataPreEmphasisIndex][1] = emphasisValue
    if (commentMarkValue !== undefined && dataPreCommentIndex >= 0) newAttrs[dataPreCommentIndex][1] = commentMarkValue
    if (lineNumberSkipValue !== undefined && dataPreLineNumberSkipIndex >= 0) newAttrs[dataPreLineNumberSkipIndex][1] = lineNumberSkipValue
    if (lineNumberSetValue !== undefined && dataPreLineNumberSetIndex >= 0) newAttrs[dataPreLineNumberSetIndex][1] = lineNumberSetValue

    if (appendOrder) {
      for (const kind of appendOrder) {
        if (kind === 'start' && dataPreStartIndex === -1 && startValue !== undefined) {
          newAttrs.push(['data-pre-start', startValue])
        } else if (kind === 'emphasis' && dataPreEmphasisIndex === -1 && emphasisValue !== undefined) {
          newAttrs.push(['data-pre-emphasis', emphasisValue])
        } else if (kind === 'comment' && dataPreCommentIndex === -1 && commentMarkValue !== undefined) {
          newAttrs.push(['data-pre-comment-mark', commentMarkValue])
        } else if (kind === 'line-number-skip' && dataPreLineNumberSkipIndex === -1 && lineNumberSkipValue !== undefined) {
          newAttrs.push(['data-pre-line-number-skip', lineNumberSkipValue])
        } else if (kind === 'line-number-set' && dataPreLineNumberSetIndex === -1 && lineNumberSetValue !== undefined) {
          newAttrs.push(['data-pre-line-number-set', lineNumberSetValue])
        }
      }
    }

    if (startNumber !== -1 && opt.setLineNumber) {
      styleValue = appendStyleValue(styleValue, 'counter-set:pre-line-number ' + startNumber + ';')
    }
    if (styleIndex >= 0) {
      if (styleValue !== undefined) newAttrs[styleIndex][1] = styleValue
    } else if (styleValue) {
      newAttrs.push(['style', styleValue])
    }

    if (wrapEnabled) preWrapValue = 'true'
    token.attrs = newAttrs
  }

  if (timingEnabled) addTimingMs(timings, 'attrNormalizeMs', getNowMs() - attrNormalizeStartedAt)
  if (lineNotes && lineNotes.length) token.attrSet('data-pre-line-notes', 'true')
  const isSamp = tagOverride ? tagOverride === 'samp' : opt._sampLangSet.has(lang)

  return {
    token,
    lang,
    langAttrs,
    isSamp,
    startNumber,
    emphasizeLines,
    lineNumberSkipValue,
    lineNumberSetValue,
    wrapEnabled,
    preWrapValue,
    commentMarkValue,
    lineNotes,
    lineNoteIdPrefix,
    timingEnabled,
    timings,
    fenceStartedAt,
  }
}

export {
  addTimingMs,
  applyLineEndAlias,
  commentLineClass,
  createCommonFenceOptionDefaults,
  emitFenceDecision,
  finalizeCommonFenceOption,
  finalizeFenceTimings,
  getCommentLineFlags,
  getCommentLineRanges,
  getLogicalLineCount,
  getNowMs,
  getEmphasizeLines,
  normalizeEmphasisRanges,
  orderTokenAttrs,
  preWrapStyle,
  prepareFenceRenderContext,
  resolveAdvancedLineNumberPlan,
  resolveLineNotesPlan,
  splitFenceBlockToLines,
  wrapFencePreWithLineNotes,
}
