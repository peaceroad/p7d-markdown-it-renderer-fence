import { createCommentDetector, getCommentSyntax } from './comment-syntax.js'

// Only a matching definition can validate a name. Capture empty and invalid
// labels too, so a broken reference cancels extraction for the whole fence.
const markerPrefix = '[note'
const noteTag = String.raw`\[(note(?:-start|-end)?)(?::([^\[\]\r\n]*))?\]`
const noteSuffix = new RegExp(String.raw`(?:^|[ \t])${noteTag}$`)

// Discovery only bounds the scan. A suffix needs a possible comment on the
// same physical line. The detector verifies the actual comment.
const candidateEnd = new RegExp(String.raw`[^\S\r\n]${noteTag}[^\S\r\n]*(?:(?:\*/|-->)[^\S\r\n]*)?$`, 'my')
const lastNoteCandidate = (source, marks) => {
  // Indexed lookups can repeat hundreds of times without a single comment.
  const first = marks?.length === 1 ? source.indexOf(marks[0]) : 0
  if (first < 0) return -1
  let at = source.lastIndexOf(markerPrefix)
  while (at > first) {
    candidateEnd.lastIndex = at - 1
    if (candidateEnd.test(source)) {
      // A highlighter can supply its own alias for an unknown language.
      if (!marks) return at
      let start = at
      while (start && source[start - 1] !== '\n' && source[start - 1] !== '\r') start--
      const prefix = source.slice(start, at)
      if (marks.some(mark => prefix.includes(mark))) return at
      at = start
    }
    at = source.lastIndexOf(markerPrefix, at - 1)
  }
  return -1
}

const extractCommentNotes = (source, definitions, lastMarker, { read, allowRanges }) => {
  // Copy only the unchanged slices between removed comments. Markdown-it
  // supplies LF, but a later editor can reintroduce CRLF or CR.
  const mixed = source.includes('\r') ? /\r\n?|\n/g : null
  const notes = []
  let pending = null
  let range = null
  let content = ''
  let keep = 0
  let offset = 0
  let row = 0
  while (offset < source.length && (offset <= lastMarker || pending)) {
    const begin = offset
    let end
    if (mixed) {
      mixed.lastIndex = begin
      const br = mixed.exec(source)
      end = br ? br.index : source.length
      offset = br ? mixed.lastIndex : end
    } else {
      end = source.indexOf('\n', begin)
      if (end < 0) end = source.length
      offset = end + 1
    }
    const line = source.slice(begin, end)
    const comment = read(line, !!pending)
    if (comment === null) return null
    const suffix = comment && noteSuffix.exec(comment.body)
    if (!suffix) {
      if (pending) {
        if (comment && !comment.code) return null
        if (pending.range) range = pending.item
        else notes.push(pending.item)
        pending = null
      }
      row++
      continue
    }

    const [, kind, label] = suffix
    const named = label !== undefined
    let text = comment.body.slice(0, suffix.index).trimEnd()
    if (!allowRanges && kind !== 'note') return null
    const { code } = comment
    content += source.slice(keep, begin + code.length)
    keep = code ? end : offset
    if (code) row++
    if (kind === 'note-end') {
      if (!range || !code || text || named) return null
      range.to = row
      notes.push(range)
      range = null
      continue
    }
    if (range || (text.endsWith(']') && noteSuffix.test(text))) return null
    let width, detail
    if (named) {
      const definition = definitions?.get(label)
      if (!definition) return null
      definitions.delete(label)
      if (text) detail = definition.text
      else text = definition.text
      width = definition.width
    } else if (!text) return null
    if (pending) {
      if (code || pending.range || kind !== 'note' || named || pending.named) return null
      pending.item.text += '\n' + text
      continue
    }
    const target = code ? row : row + 1
    const item = { from: target, to: target, text, width, detail }
    if (!code) pending = { item, named, range: kind === 'note-start' }
    else if (kind === 'note-start') range = item
    else notes.push(item)
  }
  if (pending || range || definitions?.size || !notes.length) return null
  return { content: content + source.slice(keep), notes }
}

export const resolveCommentNotes = (source, info, getHighlighter, definitions) => {
  const syntax = getCommentSyntax(info)
  if (!syntax) return null
  const lastMarker = lastNoteCandidate(source, syntax.marks)
  if (lastMarker < 0) return null
  try {
    const detector = createCommentDetector(syntax, getHighlighter, markerPrefix)
    return detector && extractCommentNotes(source, definitions, lastMarker, detector)
  } catch {
    // Unloaded grammars and tokenizer failures must not remove any source text.
    return null
  }
}
