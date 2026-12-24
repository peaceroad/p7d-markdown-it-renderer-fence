import { createCommentScanner, mayStartMarkup } from './comment-scanner.js'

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
const isGap = c => c === ' ' || c === '\t'

export const getCommentSyntax = ({ lang, isSamp, commentMarkValue: commentMark }) => {
  if (!lang && !isSamp) {
    // An explicit prefix describes independent lines, never the grammar of a string.
    if (commentMark && /^[^\s\p{L}\p{N}]+$/u.test(commentMark)) return { marks: [commentMark] }
    return null
  }
  const key = lang ? lang.toLowerCase() : 'samp'
  // Do not let a highlighter alias opt a mixed-language fence into JS extraction.
  if (key === 'jsx' || key === 'tsx') return null
  const name = aliases.get(key) || key
  // Terminal transcripts mix commands and output. Always use the built-in scanner.
  if (key === 'samp' || key === 'shell' || key === 'console' || (isSamp && name === 'shellscript')) {
    return { name: 'samp', marks: markers.get('shellscript') }
  }
  return { name, marks: markers.get(name) }
}

// These contexts can look like a trailing comment even in a TextMate grammar.
// A JS line separator, for example, ends // without starting a Markdown row.
const jsSeparators = /[\u2028\u2029]/
const unsafeLines = new Map([
  ['csharp', /[\u0085\u2028\u2029]/],
  ['php', /\?>|^\s*<(?:!|\/?[a-zA-Z])/],
  // A generic SQL grammar can misclassify PostgreSQL dollar-quoted data.
  ['sql', /\$[^\s$]*\$/u],
])

// A TS grammar can parse JSX tags as type assertions. Ignore literal angle
// brackets in strings and comments, but distrust a possible tag in code.
const containsMarkup = (line, { tokens }, tsSource, offset) => tokens.some(({ startIndex, scopes }) =>
  line[startIndex] === '<' && !scopes.some(s => s.startsWith('string.') || s.startsWith('comment.')) &&
  mayStartMarkup(line, startIndex, tsSource, offset))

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
    if (k === last || tokens[k].startIndex < 0) return null
    start = tokens[k].startIndex
    if (close && !tokens[k].scopes.some(s => s.startsWith('punctuation.definition.comment'))) return null
  }
  // C and C++ grammars can include the preceding whitespace in the comment.
  let end = start
  while (end && isGap(line[end - 1])) end--
  while (isGap(line[start])) start++
  if (end && end === start) return null
  const mark = marks.find(m => line.startsWith(m, start) && isGap(line[start + m.length]))
  if (!mark) return null
  const code = line.slice(0, end)
  if (isContinuation(code, name)) return null
  // A legacy HTML close can itself introduce a JS line comment.
  if (syntax.js && /(?:^|\*\/)\s*-->/.test(code)) return null
  const bodyStart = start + mark.length
  const bodyEnd = line.length - close.length
  if (close && (!line.endsWith(close) || line.indexOf(mark) !== start ||
    line.indexOf(close) !== bodyEnd || line.includes(mark, bodyStart))) return null
  const body = line.slice(bodyStart, bodyEnd).trim()
  if (name === 'python' && /coding[:=]/.test(body)) return null
  return { code, body }
}

// Resolve the grammar only after discovery. An unavailable grammar must
// preserve the source even if a less precise scanner could handle it.
export const createCommentDetector = ({ name, marks }, getHighlighter, markerPrefix, source) => {
  let grammar
  if (name && name !== 'samp') {
    const highlighter = getHighlighter()
    if (highlighter) {
      grammar = highlighter.getLanguage(name)
      if (typeof grammar?.tokenizeLine !== 'function') return null
      name = grammar.name
      marks = markers.get(name)
    }
  }
  if (!marks) return null
  const js = name === 'javascript' || name === 'typescript'
  const close = name === 'css' ? '*/' : name === 'html' || name === 'xml' ? '-->' : ''
  const tsSource = name === 'typescript' ? source : null
  const syntax = { name, marks, grammar, js, close, tsSource }
  // TextMate can assign an HTML comment scope inside a text element.
  const scanLine = name && (!grammar || name === 'html') ? createCommentScanner(syntax) : null
  const unsafeLine = js ? jsSeparators : unsafeLines.get(name)
  let stack = null
  let previous = ''

  // Each call advances exactly one line of lexical state. null means
  // unsafe, false means ordinary source, otherwise return { code, body }.
  const read = (line, needsTarget, offset) => {
    if (unsafeLine?.test(line)) return null
    const start = scanLine ? scanLine(line, offset) : 0
    if (start === null) return null
    const scan = grammar?.tokenizeLine(line, stack)
    if (grammar) {
      if (!scan || scan.stoppedEarly) return null
      if (js && line.includes('<') && containsMarkup(line, scan, tsSource, offset)) return null
      stack = scan.ruleStack
    }

    // Only search for a marker after finding a possible comment.
    const comment = start >= 0 && line.includes(markerPrefix, start) &&
      commentAtEnd(line, scan?.tokens, syntax, start)
    if (comment && !comment.code && isContinuation(previous.trimEnd(), name)) return null
    previous = line
    if (comment) return comment
    if (needsTarget) {
      const target = line.trimStart()
      if (!target || marks.some(m => target.startsWith(m)) || (scanLine && target.startsWith('/*')) ||
        scan?.tokens.find(t => t.endIndex > line.length - target.length)?.scopes.some(s => s.startsWith('comment.'))) return null
    }
    return false
  }
  return { read, allowRanges: !!name }
}
