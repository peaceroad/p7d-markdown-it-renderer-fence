import { scanNoteReferenceMarker } from '@peaceroad/markdown-it-footnote-here/note-grammar.js'
import { createCommentScanner } from './comment-scanner.js'

// Both paths use the same marker set and annotation parser.
const markers = new Map()
for (const [mark, names] of [
  ['//', 'javascript typescript c cpp csharp java go rust'],
  ['#', 'python shellscript powershell ruby yaml toml'],
  ['--', 'lua sql'],
  [';', 'clojure'],
  ['%', 'matlab'],
  ["'", 'vb'],
  ['!', 'fortran-free-form'],
  ['<!--', 'html xml'],
  ['/*', 'css'],
]) {
  for (const name of names.split(' ')) markers.set(name, [mark])
}
markers.set('php', ['//', '#'])
const aliases = new Map([
  ['js', 'javascript'], ['mjs', 'javascript'], ['cjs', 'javascript'],
  ['ts', 'typescript'], ['mts', 'typescript'], ['cts', 'typescript'],
  ['py', 'python'], ['rb', 'ruby'], ['rs', 'rust'], ['cs', 'csharp'],
  ['sh', 'shellscript'], ['bash', 'shellscript'], ['ps1', 'powershell'],
  ['yml', 'yaml'], ['htm', 'html'], ['c++', 'cpp'], ['c#', 'csharp'],
  ['vbnet', 'vb'], ['f90', 'fortran-free-form'], ['fortran', 'fortran-free-form'],
])
const lineScope = /^comment\.line(?:\.|$)/
const blockScope = /^comment\.block(?:\.|$)/
const unsafeScope = /^(?:string\.|comment\.(?:line|block)\.documentation|meta\.embedded|meta\.interpolation)/
const asciiGap = /[ \t]/
const noteSuffix = /(?:^|[ \t])\{(note(?:-start|-end)?)\}$/

const getSyntax = (lang, commentMark, highlighter) => {
  if (!lang) {
    // An explicit prefix describes independent lines, never the grammar of a string.
    if (commentMark && /^[^\s\p{L}\p{N}]+$/u.test(commentMark)) return { marks: [commentMark] }
    return null
  }
  const key = lang.toLowerCase()
  const canonical = aliases.get(key) || key
  const grammar = highlighter?.getLanguage(canonical)
  if (highlighter && typeof grammar?.tokenizeLine !== 'function') return null
  const name = grammar ? grammar.name : canonical
  const marks = markers.get(name)
  if (!marks) return null
  const close = marks[0] === '/*' ? '*/' : marks[0] === '<!--' ? '-->' : ''
  const scanLine = grammar ? null : createCommentScanner(name, marks, close)
  return { name, grammar, marks, close, scanLine }
}

const isContinuation = (code, name) => code.endsWith('\\') ||
  (name === 'powershell' && code.endsWith('`'))

const commentAtEnd = (line, tokens, syntax, start) => {
  line = line.trimEnd()
  const { name, grammar, marks, close } = syntax
  if (grammar) {
    const scope = close ? blockScope : lineScope
    // A closed comment may be followed by a separate whitespace token.
    let last = tokens.length
    while (last && tokens[last - 1].startIndex >= line.length) last--
    if (!last || tokens[last - 1].endIndex < line.length) return null
    let k = last
    while (k > 0 && tokens[k - 1].scopes.some(s => scope.test(s))) {
      if (tokens[--k].scopes.some(s => unsafeScope.test(s))) return null
    }
    if (k === last) return null
    start = tokens[k].startIndex
    if (close && !tokens[k].scopes.some(s => s.startsWith('punctuation.definition.comment'))) return null
  }
  if (start < 0 || (start && !asciiGap.test(line[start - 1]) && !asciiGap.test(line[start]))) return null
  // Some grammars (C, C++) include the preceding whitespace in the comment scope.
  while (line[start] === ' ' || line[start] === '\t') start++
  const mark = marks.find(m => line.startsWith(m, start) && asciiGap.test(line[start + m.length]))
  if (!mark) return null
  let end = start
  while (end && asciiGap.test(line[end - 1])) end--
  const code = line.slice(0, end)
  if (isContinuation(code, name)) return null
  const tail = line.slice(start)
  if (close && (!tail.endsWith(close) || line.indexOf(mark) !== start ||
    line.indexOf(close) !== start + tail.length - close.length || tail.includes(mark, mark.length))) return null
  const body = tail.slice(mark.length, tail.length - (close?.length || 0)).trim()
  if (name === 'python' && /coding[:=]/.test(body)) return null
  return { code, body }
}

const extractCommentNotes = (source, syntax, definitions) => {
  const { name, grammar, marks, scanLine } = syntax
  // The generic SQL grammar can misclassify data in PostgreSQL dollar-quoted strings.
  if (name === 'sql' && /\$[^\s$]*\$/u.test(source)) return null
  // Read lexical state up to the last marker and its possible standalone target.
  // The remainder needs neither tokenization nor a line array.
  const lastMarker = Math.max(source.lastIndexOf('{note'), definitions ? source.lastIndexOf('[^') : -1)
  const eol = source.indexOf('\n', lastMarker)
  const next = eol < 0 ? -1 : source.indexOf('\n', eol + 1)
  const lines = (next < 0 ? source : source.slice(0, next)).split('\n')
  const notes = []
  let stack = null
  let pending = null
  let range = null
  let write = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // The extra row only matters for a standalone note. Unrelated syntax
    // after a trailing note must not cancel the extraction.
    if (!pending && eol >= 0 && i === lines.length - 1) {
      lines[write++] = line
      break
    }
    // Scan intervening lines too. Multiline strings and heredocs carry lexical state.
    const start = scanLine ? scanLine(line) : 0
    if (start === null) return null
    const scan = grammar?.tokenizeLine(line, stack)
    if (grammar && (!scan || scan.stoppedEarly)) return null
    stack = scan?.ruleStack
    const candidate = start >= 0 && (line.includes('{note') || (definitions && line.includes('[^')))
    const comment = candidate && commentAtEnd(line, scan?.tokens, syntax, start)
    const suffix = comment && noteSuffix.exec(comment.body)
    let text = comment && (suffix ? comment.body.slice(0, suffix.index).trimEnd() : comment.body)
    const ref = text && text.startsWith('[^') && scanNoteReferenceMarker(text, 0)
    const named = ref && ref.end === text.length
    if (named && suffix && !definitions) return null
    if (!suffix && !(named && definitions)) {
      if (pending) {
        const target = line.trimStart()
        if (!target || marks.some(m => target.startsWith(m)) || (scanLine && target.startsWith('/*')) ||
          scan?.tokens.find(t => t.endIndex > line.length - target.length)?.scopes.some(s => s.startsWith('comment.'))) return null
        if (pending.range) range = pending.item
        else notes.push(pending.item)
        pending = null
      }
      lines[write++] = line
      continue
    }

    const kind = suffix ? suffix[1] : 'note'
    if (!name && kind !== 'note') return null
    const { code } = comment
    if (!code && write && isContinuation(lines[write - 1].trimEnd(), name)) return null
    const row = write + 1
    if (kind === 'note-end') {
      if (!range || !code || text) return null
      range.to = row
      notes.push(range)
      range = null
      lines[write++] = code
      continue
    }
    if (!text || range || noteSuffix.test(text)) return null
    let width
    if (named) {
      const definition = definitions.get(ref.label)
      if (!definition) return null
      definitions.delete(ref.label)
      text = definition.text
      width = definition.width
    }
    if (pending) {
      if (code || pending.range || kind !== 'note' || named || pending.named) return null
      pending.item.text += '\n' + text
      continue
    }
    const item = { from: row, to: row, text, width }
    if (!code) pending = { item, named, range: kind === 'note-start' }
    else {
      if (kind === 'note-start') range = item
      else notes.push(item)
      lines[write++] = code
    }
  }
  if (pending || range || definitions?.size || !notes.length) return null
  lines.length = write
  return { content: lines.join('\n') + (next < 0 ? '' : source.slice(next)), notes }
}

export const resolveCommentNotes = (source, { lang, commentMarkValue }, highlighter, definitions) => {
  try {
    const syntax = getSyntax(lang, commentMarkValue, highlighter)
    return syntax && extractCommentNotes(source, syntax, definitions)
  } catch {
    // Unloaded grammars and tokenizer failures must not remove any source text.
    return null
  }
}
