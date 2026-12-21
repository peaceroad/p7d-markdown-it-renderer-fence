const isSpaceCode = (code) => {
  return code === 9 || code === 10 || code === 12 || code === 13 || code === 32
}

const skipSpace = (source, start) => {
  let i = start
  const len = source.length
  while (i < len && isSpaceCode(source.charCodeAt(i))) i++
  return i
}

// A quoted attribute may contain the same character as the end of the tag.
const findTagEnd = (source, start) => {
  for (let i = start; i < source.length; i++) {
    const ch = source.charCodeAt(i)
    if (ch === 62) return i // >
    if (ch === 34 || ch === 39) {
      i = source.indexOf(source[i], i + 1)
      if (i < 0) break
    }
  }
  return -1
}

const preOpen = /<pre(?=[\t\n\f\r />])/iy
const codeOpen = /<code(?=[\t\n\f\r />])/iy
const codeClose = /<\/[\t\n\f\r ]*code[\t\n\f\r ]*>/iy
const preClose = /<\/[\t\n\f\r ]*pre[\t\n\f\r ]*>/iy

const readOpenTag = (source, start, pattern) => {
  pattern.lastIndex = skipSpace(source, start)
  if (!pattern.test(source)) return null
  const attrStart = pattern.lastIndex
  const end = findTagEnd(source, attrStart)
  if (end < 0) return null
  const attrs = source.slice(attrStart, end).trim()
  return attrs.endsWith('/') ? null : { attrs, end: end + 1 }
}

// Skip entire tags and comments so text such as title="</code>" cannot
// terminate the wrapper or trigger useHighlightPre passthrough.
const findTag = (source, start, pattern) => {
  while (start < source.length) {
    const lt = source.indexOf('<', start)
    if (lt < 0) break
    pattern.lastIndex = lt
    if (pattern.test(source)) return { start: lt, end: pattern.lastIndex }
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      if (end < 0) break
      start = end + 3
    } else {
      const end = findTagEnd(source, lt + 1)
      if (end < 0) break
      start = end + 1
    }
  }
  return null
}

const hasPreTag = source => /<pre(?=[\t\n\f\r />])/i.test(source) && !!findTag(source, 0, preOpen)

const parsePreCodeWrapper = (html) => {
  const source = String(html || '')
  const pre = readOpenTag(source, 0, preOpen)
  if (!pre) return null
  const code = readOpenTag(source, pre.end, codeOpen)
  if (!code) return null
  const close = findTag(source, code.end, codeClose)
  if (!close) return null
  preClose.lastIndex = skipSpace(source, close.end)
  if (!preClose.test(source) || skipSpace(source, preClose.lastIndex) !== source.length) return null
  return {
    preAttrsText: pre.attrs,
    codeAttrsText: code.attrs,
    content: source.slice(code.end, close.start),
  }
}

export {
  findTagEnd,
  hasPreTag,
  parsePreCodeWrapper,
}
