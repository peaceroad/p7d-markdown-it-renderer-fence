import { parseNonNegativeInteger } from '../utils/attr-utils.js'
import { createLineNotePlan, createRangeLabeler } from './line-note-layout.js'
import {
  closeNote, emphasisTag, openNote, preLineHasEndNoteClass, wrapLineNoteGroups,
} from './render-line-notes.js'

const lineBreakReg = /\r\n?|\n/g
// Shiki's text grammar can leave an empty token inside the last line.
const emptyLineSpan = /^<span class="line">(?:<span><\/span>)?<\/span>$/
const tagReg = /<!--[\s\S]*?-->|<\/?([A-Za-z][A-Za-z0-9-]*)(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?\/?>/g
const styledSpanReg = /^<span(?:\s+(?:class|style)\s*=\s*(?:"[^"]*"|'[^']*'))+\s*>$/i
const preLineTag = '<span class="pre-line">'
const preLineNoNumberClass = 'pre-line-no-number'
const commentLineClass = 'pre-line-comment'
const closeTag = '</span>'
const closeTagLen = closeTag.length
const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const positiveIntReg = /^[1-9]\d*$/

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

const parsePositiveLineIndex = str => {
  if (!positiveIntReg.test(str)) return null
  const num = Number(str)
  return Number.isSafeInteger(num) ? num : null
}

const scanMixedLines = (text, visit, limit) => {
  let start = 0
  let count = 0
  while (start < text.length && count < limit) {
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
const scanLogicalLines = (text, visit, limit = Infinity) => {
  if (text.includes('\r')) return scanMixedLines(text, visit, limit)
  let start = 0
  let count = 0
  while (start < text.length && count < limit) {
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
      start = end = parsePositiveLineIndex(part.trim())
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

// Walk merged logical ranges once. Strip only the final break from the
// UTF-16 span, retaining zero-length spans for visually marked blank rows.
const scanEmphasis = (content, ranges, visitRun, visitLine) => {
  let index = 0
  let run = ranges[0]
  if (!run) return
  let from, to
  const finish = () => {
    visitRun(from, to)
    run = ranges[++index]
  }
  const limit = visitLine ? Infinity : ranges.at(-1)[1]
  const count = scanLogicalLines(content, (start, end, i) => {
    if (run && i + 1 >= run[0]) {
      if (i + 1 === run[0]) from = start
      to = end
      if (i + 1 === run[1]) finish()
    }
    if (visitLine) visitLine(start, end)
  }, limit)
  if (run && run[0] <= count) {
    run[1] = count
    finish()
  }
  ranges.length = index
}

// With no row markup, copy whole stretches of escaped code. A wrapper
// includes the final line break, even when the API has no text to paint.
const wrapPlainEmphasis = (content, ranges, spans) => {
  let html = ''
  let cursor = 0
  const wrap = (start, end) => {
    html += content.slice(cursor, start) + emphasisTag()
    cursor = end
    if (content[cursor] === '\r') cursor++
    if (content[cursor] === '\n') cursor++
    html += content.slice(start, cursor) + closeTag
  }
  if (spans) {
    for (const { start, end } of spans) wrap(start, end)
  } else {
    scanEmphasis(content, ranges, wrap)
  }
  return html + content.slice(cursor)
}

const getLineNumberSets = (value, maxLine) => {
  const sets = []
  for (const part of String(value).split(',')) {
    const colon = part.indexOf(':')
    if (colon === -1) continue
    const line = parsePositiveLineIndex(part.slice(0, colon).trim())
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

// Only a successful API provider owns the comment ranges. A plain
// fallback decorates the escaped source just like unhighlighted markup.
const renderFenceLines = (content, context, opt, mode) => {
  const { token, startNumber, lineNumberSkipValue, lineNumberSetValue, lineNotes } = context
  const highlighted = mode === 'markup'
  const needLineNumber = startNumber >= 0
  const threshold = opt.lineEndSpanThreshold
  const endSpanTag = opt._lineEndSpanTag
  const apiRanges = mode === 'api' ? context.apiEmphasisRanges : undefined
  const hasEmphasis = apiRanges ? apiRanges.length > 0 : !!context.emphasisValue
  const marker = mode !== 'api' && context.commentMarkValue
  const hasCommentCandidate = marker && token.content.includes(marker)
  if (!needLineNumber && !endSpanTag && !lineNotes && !hasCommentCandidate) {
    if (!hasEmphasis) return null
    if (!highlighted) {
      // Escaping preserves row numbers but can move character offsets.
      const ranges = apiRanges ?? normalizeLineRanges(context.emphasisValue, content.length)
      const spans = apiRanges && content === token.content ? context.apiEmphasisSpans : null
      return { content: wrapPlainEmphasis(content, ranges, spans) }
    }
  }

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
  } else if (highlighted && content !== token.content) {
    sourceLines = scanLogicalLines(token.content)
  }
  // Shiki can append an empty line span and highlight.js can close open
  // spans after the last break. Neither adds a source row.
  let closingSpans = false
  if (highlighted && hasLastLine && /[\r\n]$/.test(token.content)) {
    closingSpans = /^(?:<\/span>)+$/i.test(lines[last])
    if (closingSpans || emptyLineSpan.test(lines[last])) {
      // An omitted final break can leave a genuine blank row. A placeholder
      // cannot stand in for a nonempty source row lost by the highlighter.
      if (sourceLines === last) lineCount = last
      else if (/[^\r\n](?:\r\n?|\n)$/.test(token.content.slice(-3))) return { mismatch: true }
    }
  }
  if (sourceLines !== lineCount) return { mismatch: true }
  if (!commentLines?.length) commentLines = null
  let lineNotePlan = null
  if (lineNotes) {
    // A simple offset cannot describe displayed numbers after a reset or skip.
    const offset = needLineNumber ? startNumber - 1 : 0
    lineNotePlan = createLineNotePlan(context, lineCount, advanced ? null : offset)
    // A retry on the original source will discard this highlighted HTML.
    if (!lineNotePlan && context.noteSource) return { content }
  }
  let noteIndex = 0
  let nextNote = lineNotePlan?.items[0]
  const skipRanges = advanced && lineNumberSkipValue ? normalizeLineRanges(lineNumberSkipValue, lineCount) : null
  const sets = advanced && lineNumberSetValue ? getLineNumberSets(lineNumberSetValue, lineCount) : null
  const needLineWrap = needLineNumber || !!lineNotePlan
  const groups = lineNotePlan?.groups
  // Ordinary numbering starts at 1 in CSS. For custom sequences, explicit
  // labels also work in browsers with only string-valued attr().
  const useLabels = needLineNumber && opt.omitInlineStyles && (startNumber !== 1 || !!sets?.length)
  const labelThrough = advanced && lineNotePlan?.hasRanges ? createRangeLabeler(lineNotePlan.items) : null
  let nextLabel = startNumber
  // Resets and skipped rows can move the widest label away from the end.
  let maxLabel = needLineNumber && !advanced ? startNumber + lineCount - 1 : -1
  let skipIndex = 0
  let skip = skipRanges?.[0]

  const ranges = hasEmphasis ? apiRanges ?? normalizeLineRanges(context.emphasisValue, lineCount) : null
  if (!needLineWrap && !endSpanTag && !checkCommentInline && !commentLines && !ranges?.length) return { content }
  // Without line numbers a wrapper can still cut through a multiline token.
  // Split syntax spans only at boundaries that need a new outer wrapper.
  const lastEmphasis = highlighted && ranges?.length ? ranges[ranges.length - 1][1] : 0
  const lastBoundary = needLineWrap ? last : Math.max(commentLines?.length ?? 0, lastEmphasis)
  if (closingSpans && lineCount === last && lastBoundary === last) {
    // Close inside the final wrapper without reopening empty spans after it.
    lines[last - 1] += lines[last]
    lines[last] = ''
  }
  const tagStack = highlighted && lastBoundary ? [] : null
  const pendingLines = needLineWrap || endSpanTag || checkCommentInline ? lineCount : lastBoundary
  let rangeIndex = 0
  for (let n = 0; n < pendingLines; n++) {
    let line = lines[n]
    if (endSpanTag && (longLines ? longLines[n] : reachesLineThreshold(line, 0, line.length, threshold))) {
      line = line.endsWith(closeTag)
        ? line.slice(0, -closeTagLen) + endSpanTag + closeTag
        : line + endSpanTag
    }
    if (tagStack && n < last && n < lastBoundary && (tagStack.length || line.includes('<'))) {
      let split = needLineWrap || commentLines?.[n] || commentLines?.[n + 1]
      if (!split && ranges) {
        while (rangeIndex < ranges.length && ranges[rangeIndex][1] < n + 1) rangeIndex++
        const range = ranges[rangeIndex]
        split = range && (range[0] === n + 2 || range[1] === n + 1)
      }
      line = balanceLineTags(lines, n, line, tagStack, split)
    }
    if (checkCommentInline ? lineStartsWithAfterIndent(lines[n], 0, lines[n].length, marker) : commentLines?.[n]) {
      line = `<span class="${commentLineClass}">` + line + closeTag
    }
    if (needLineWrap) {
      if (skip && n >= skip[1]) skip = skipRanges[++skipIndex]
      const hidden = skip && n + 1 >= skip[0]
      let number = hidden ? undefined : sets?.[n]
      if (labelThrough && (hidden || (number != null && number !== nextLabel))) {
        labelThrough(n, nextLabel, hidden)
      }
      if ((useLabels || advanced) && !hidden) {
        const visible = number ?? nextLabel
        if (useLabels) number = visible
        if (visible > maxLabel) maxLabel = visible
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

  if (labelThrough) labelThrough(lineCount, nextLabel)
  if (ranges && !groups) {
    for (const [start, end] of ranges) {
      const open = emphasisTag(lineNotePlan?.rowCount ? end - start + 1 : 1)
      lines[start - 1] = open + lines[start - 1]
      if (!needLineWrap && end < lines.length) lines[end] = closeTag + lines[end]
      else lines[end - 1] += closeTag
    }
  }
  if (breaks && !needLineWrap) {
    for (let i = 0; i < last; i++) lines[i] += breaks[i]
  }
  if (groups) wrapLineNoteGroups(lines, lineNotePlan, ranges ?? [])
  const result = lines.join(breaks || needLineWrap ? '' : '\n')
  // Short listings fit the preset gutters without extra HTML.
  const lineDigits = maxLabel >= (lineNotePlan ? 100 : 1000) ? String(maxLabel).length : 0
  return { content: result, lineNotePlan, lineDigits }
}

export {
  commentLineClass,
  lineStartsWithAfterIndent,
  normalizeLineRanges,
  renderFenceLines,
  scanEmphasis,
  scanLogicalLines,
}
