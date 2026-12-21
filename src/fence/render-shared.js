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
} from './line-notes.js'
import { resolveCommentNotes } from './comment-notes.js'

const fenceTransportKey = '__rendererFenceTransport'
const infoAttrsReg = /^([^{\s]*)\s*\{(.*)\}$/
const infoSpaceReg = /\s/
const infoAttrBoundaryReg = /[\s{]/
const lineBreakReg = /\r\n?|\n/g
const tagReg = /<!--[\s\S]*?-->|<\/?([A-Za-z][A-Za-z0-9-]*)(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?\/?>/g
const styledSpanReg = /^<span(?:\s+(?:class|style)\s*=\s*(?:"[^"]*"|'[^']*'))+\s*>$/i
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

const createCommonFenceOptions = (md, option) => {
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
  opt.lineEndSpanThreshold = option?.lineEndSpanThreshold ?? option?.setLineEndSpan ?? 0
  if (opt.lineEndSpanThreshold > 0) {
    const { lineEndSpanClass = 'pre-lineend-spacer' } = option
    opt._lineEndSpanTag = `<span class="${escapeHtmlAttr(lineEndSpanClass)}"></span>`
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

const escapeHtmlText = (value) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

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

const createLineNotePlan = (lineNotes, maxLine, idPrefix, numberOffset) => {
  if (!Array.isArray(lineNotes) || !lineNotes.length || maxLine <= 0) return null
  const items = []
  const noteIdPrefix = String(idPrefix || 'pre-line-note')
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
    const item = {
      from,
      to,
      label: from === to ? String(from) : `${from}-${to}`,
      html: escapeHtmlText(note.text),
      id: `${noteIdPrefix}-${from}`,
      width: note.width || '',
    }
    if (items.length && from < items[items.length - 1].from) needsSort = true
    items.push(item)
  }
  if (!items.length) return null

  // References follow the source, independently of displayed line numbers.
  if (needsSort) items.sort((a, b) => a.from - b.from)
  let overlap = false
  let collapsed = 0
  let groups = null
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    item.index = i + 1
    if (i && item.from === items[i - 1].from) return null
    if (i && item.from <= items[i - 1].to) overlap = true
    // Each range and its note share one grid row, regardless of wrapping.
    item.row = item.from - collapsed
    if (item.to > item.from) {
      if (numberOffset != null) item.rangeLabel = (item.from + numberOffset) + '–' + (item.to + numberOffset)
      if (!groups) groups = []
      groups.push(item)
      collapsed += item.to - item.from
    }
  }
  // Overlaps use the list layout with a reference at each start line.
  return overlap ? { items, rowCount: 0 } : { items, rowCount: maxLine - collapsed, groups }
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

const openNote = (tag, { id, from, to }) =>
  `${tag} data-pre-line-note-from="${from}" data-pre-line-note-to="${to}"><span class="${preLineContentClass}" aria-describedby="${id}">`

// The marker is CSS-generated so code text and UTF-16 offsets stay intact.
const closeNote = ({ id, index }) =>
  `</span><a class="pre-line-note-ref" id="${id}-ref" href="#${id}" aria-label="${index}" aria-describedby="${id}"></a>`

const emphasisTag = rows => rows > 1
  ? `<span class="pre-lines-emphasis" data-pre-row-span="${rows}">`
  : emphOpenTag

// Both lists are sorted and disjoint. Nest whole ranges inside emphasis,
// splitting the emphasis wrapper only where its boundary cuts through a range.
const wrapLineNoteGroups = (lines, groups, emphasis) => {
  const emphasize = (start, end, rows) => {
    lines[start - 1] = emphasisTag(rows) + lines[start - 1]
    lines[end - 1] += closeTag
  }
  let next = 0
  const groupThrough = limit => {
    let collapsed = 0
    while (next < groups.length && groups[next].to <= limit) {
      const note = groups[next++]
      const open = openNote(`<span class="pre-line-range ${preLineHasEndNoteClass}"`, note)
      lines[note.from - 1] = open + lines[note.from - 1]
      lines[note.to - 1] += closeNote(note) + closeTag
      collapsed += note.to - note.from
    }
    return collapsed
  }
  for (let [start, end] of emphasis) {
    groupThrough(start - 1)
    const first = groups[next]
    if (first && first.from < start) {
      emphasize(start, Math.min(end, first.to))
      if (end <= first.to) continue
      start = first.to + 1
      groupThrough(first.to)
    }
    const collapsed = groupThrough(end)
    const last = groups[next]
    if (last && last.from <= end) {
      emphasize(last.from, end)
      end = last.from - 1
    }
    if (start <= end) emphasize(start, end, end - start + 1 - collapsed)
  }
  groupThrough(lines.length)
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
  const checkCommentInline = !highlighted && hasCommentCandidate && content === token.content
  let sourceLines = lineCount
  let commentLines = null
  if (hasCommentCandidate && !checkCommentInline) {
    // Count source lines and locate comments in the same pass, before trusting the mapping.
    commentLines = []
    sourceLines = scanLogicalLines(token.content, (start, end, index) => {
      if (lineStartsWithAfterIndent(token.content, start, end, marker)) commentLines[index] = true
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
    lineNotePlan = createLineNotePlan(lineNotes, lineCount, getLineNoteIdPrefix(token, context.idx), advanced ? null : offset)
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
    const hasTags = highlighted && line.includes('<')
    if (endSpanTag) {
      const length = hasTags ? getLineVisualLengthIgnoringTags(line, threshold) : line.length
      if (length >= threshold) {
        line = line.endsWith(closeTag)
          ? line.slice(0, -closeTagLen) + endSpanTag + closeTag
          : line + endSpanTag
      }
    }
    if (tagStack && n < last && n < lastBoundary && (hasTags || tagStack.length)) {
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
      if (useLabels && !hidden) {
        number ??= nextLabel
        nextLabel = number + 1
      }
      let note = null
      if (nextNote && nextNote.from === n + 1) {
        // Multi-line notes wrap the group, unless overlaps require the list layout.
        if (!groups || nextNote.from === nextNote.to) note = nextNote
        nextNote = lineNotePlan.items[++noteIndex]
      }
      line = openPreLine(hidden, number, note, useLabels) + line
      if (note) line += closeNote(note)
      // Grid whitespace between rows can collapse to spaces in selections.
      // Inside the line it preserves the original break, including blank rows.
      if (lineNotePlan && n < last) line += breaks ? breaks[n] : '\n'
      line += closeTag
    }
    lines[n] = line
  }

  if (ranges && !groups) {
    for (const [start, end] of ranges) {
      // A trailing fragment without a matching source line cannot start a wrapper.
      if (start > wrapCount) break
      const open = lineNotePlan?.rowCount ? emphasisTag(end - start + 1) : emphOpenTag
      lines[start - 1] = open + lines[start - 1]
      if (lineNotePlan) lines[end - 1] += closeTag
      else if (end < lines.length) lines[end] = closeTag + lines[end]
      else lines[wrapCount - 1] += closeTag
    }
  }
  if (breaks && !lineNotePlan) {
    for (let i = 0; i < last; i++) lines[i] += breaks[i]
  }
  if (groups) wrapLineNoteGroups(lines, groups, ranges ?? [])
  const result = lines.join(breaks || lineNotePlan ? '' : '\n')
  if (timings) addTimingMs(timings, 'lineSplitMs', getNowMs() - splitStartedAt)
  return { content: result, lineNotePlan }
}

const renderLineNotesLayer = ({ items, rowCount }) => {
  let html = `<ol class="${lineNoteLayerClass}" role="list">`
  for (let i = 0; i < items.length; i++) {
    const { from, to, row, id, index, label, width, html: text } = items[i]
    const range = items[i].rangeLabel
    const position = rowCount ? ` data-pre-row="${row}"` : ''
    const size = width ? ` data-pre-note-width="${escapeHtmlAttr(width)}"` : ''
    html += `<li class="${lineNoteClass}" data-pre-line-note-from="${from}" data-pre-line-note-to="${to}" data-pre-line-note-label="${label}"${position}>`
    html += `<span id="${id}" role="note" tabindex="-1"${size}${range ? ` data-pre-note-lines="${range}"` : ''}>${text}</span><a class="pre-line-note-back" href="#${id}-ref" aria-label="↩ ${index}">${index}</a></li>`
  }
  return html + '</ol>'
}

const renderFencePre = (token, tag, content, lines, preAttrs, opt, slf) => {
  let preAttrsText = ''
  if (preAttrs.length) {
    const preToken = { attrs: preAttrs }
    orderTokenAttrs(preToken, opt)
    preAttrsText = slf.renderAttrs(preToken)
  }
  const preHtml = `<pre${preAttrsText}><${tag}${slf.renderAttrs(token)}>${lines ? lines.content : content}</${tag}></pre>`
  const lineNotePlan = lines?.lineNotePlan
  if (!lineNotePlan) return preHtml + '\n'
  const layout = lineNotePlan.rowCount
    ? `data-pre-line-notes-layout="grid" data-pre-row-count="${lineNotePlan.rowCount}"`
    : 'data-pre-line-notes-layout="list"'
  return `<div class="${preWithLineNotesClass}" ${layout}>${preHtml}${renderLineNotesLayer(lineNotePlan)}</div>\n`
}

const orderTokenAttrs = (token, opt) => {
  if (token.attrs?.length > 1) token.attrs.sort(opt._compareAttrs)
}

const buildPreAttrs = ({ preWrapValue, wrapEnabled, wrapIndent }, opt, lines, attrs = []) => {
  const hasAttrs = attrs.length > 0
  if (preWrapValue !== undefined) {
    const wrap = hasAttrs && attrs.find(attr => attr[0] === 'data-pre-wrap')
    if (wrap) wrap[1] = preWrapValue
    else attrs.push(['data-pre-wrap', preWrapValue])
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
const copyFence = (token, content = token.content) => Object.assign(
  Object.create(Object.getPrototypeOf(token)), token,
  { content, attrs: token.attrs ? copyAttrs(token.attrs) : null },
)

// Resolve the language and comment syntax during parsing without building any
// renderer attributes. Later plugins may still change the fence before render.
const readFenceInfo = (token, opt, unescapeAll, readOnly) => {
  const rawInfo = token.info.trim()
  // Only literal braces introduce plugin attributes. Other info follows markdown-it.
  const match = rawInfo.endsWith('}') ? infoAttrsReg.exec(rawInfo) : null
  const info = rawInfo ? unescapeAll(rawInfo).trim() : ''
  const langEnd = info.search(match ? infoAttrBoundaryReg : infoSpaceReg)
  let lang = langEnd < 0 ? info : info.slice(0, langEnd)
  const langAttrs = langEnd < 0 ? '' : info.slice(langEnd).trimStart()

  if (match?.[2]) {
    if (readOnly) token = copyFence(token)
    for (const [name, value] of getInfoAttr(match[2])) token.attrJoin(name, value)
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

const installFenceRenderer = (md, opt, render) => {
  const { lineNoteComments, customHighlight: ch } = opt
  // The API init rule stays installed if this instance switches back to markup.
  if (ch || Object.hasOwn(md, fenceTransportKey)) md[fenceTransportKey] = ch?.transport
  const enabled = (lineNoteComments === true || (lineNoteComments && typeof lineNoteComments === 'object')) &&
    ch?.lineFeatureStrategy !== 'disable'
  const reader = enabled && ((token, definitions) => {
    const info = readFenceInfo(token, opt, md.utils.unescapeAll, true)
    if (info.isSamp) return null
    if (!ch && opt.useHighlightPre && opt.setHighlight && md.options.highlight && info.lang) return null
    const highlighter = lineNoteComments.highlighter || (ch?.provider === 'shiki' ? ch.highlighter : null)
    return resolveCommentNotes(token.content, info, highlighter, definitions)
  })
  installLineNotesCoreRule(md, reader)

  md.renderer.rules.fence = (tokens, idx, options, env, slf) => {
    // A preview can render the same parsed tokens more than once. Preserve
    // their attrs even on passthrough or when a highlighter throws.
    const token = tokens[idx]
    const attrs = token.attrs
    try {
      const context = prepareFenceRenderContext(token, idx, opt, md.utils.unescapeAll)
      return render(context, md, opt, slf, env)
    } finally {
      token.attrs = attrs
    }
  }
}

const prepareFenceRenderContext = (source, idx, opt, unescapeAll, original = false) => {
  const commentNotes = !original && source.meta?.__rendererFenceCommentNotes
  const token = commentNotes || original ? copyFence(source, commentNotes?.content) : source
  if (original) token.meta = null
  if (token === source && token.attrs) token.attrs = copyAttrs(token.attrs)
  const timingEnabled = opt.onFenceDecisionTiming
  const fenceStartedAt = timingEnabled ? getNowMs() : 0
  const timings = timingEnabled ? {} : null

  const { lang, langAttrs, isSamp, commentMarkValue } = readFenceInfo(token, opt, unescapeAll, false)
  let startNumber = -1
  let emphasisValue
  let lineNumberSkipValue
  let lineNumberSetValue
  let wrapEnabled = false
  let preWrapValue
  let wrapIndent = opt.wrapIndent
  const lineNotes = getTokenLineNotes(token)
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
        case 'wrap-indent':
        case 'data-pre-wrap-indent':
          wrapIndent = parseNonNegativeInteger(val) ?? opt.wrapIndent
          continue
        case 'data-pre-wrap':
        case 'wrap':
        case 'pre-wrap':
          if (name === 'data-pre-wrap') preWrapValue = val
          if (val === '' || val === 'true') wrapEnabled = true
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
    if (wrapEnabled) preWrapValue = 'true'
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
    preWrapValue,
    commentMarkValue,
    lineNotes,
    noteSource: commentNotes ? source : null,
    idx,
    timings,
    fenceStartedAt,
  }
}

export {
  addTimingMs,
  buildPreAttrs,
  commentLineClass,
  createCommonFenceOptions,
  emitFenceDecision,
  fenceTransportKey,
  getNowMs,
  installFenceRenderer,
  lineStartsWithAfterIndent,
  normalizeLineRanges,
  orderTokenAttrs,
  prepareFenceRenderContext,
  renderFencePre,
  scanLogicalLines,
  splitFenceBlockToLines,
}
