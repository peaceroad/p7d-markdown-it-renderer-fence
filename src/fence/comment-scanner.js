// The lightweight path only needs the start of a trailing comment. Stop on
// constructs that require a full grammar, before consuming any marked text.
const unsupported = new Map([
  ['cpp', /R"/],
  ['csharp', /@"|"""|\$"/],
  ['java', /"""/],
  ['rust', /r#*"/],
  ['python', /"""|'''/],
  ['ruby', /<<|^=begin\b|%[qQrwWx]?[^a-zA-Z0-9\s]/],
  ['powershell', /@["']|<#|`/],
  ['yaml', /(?:^|[\s:])[>|][1-9+-]{0,2}\s*(?:#.*)?$/],
  ['toml', /"""|'''/],
  ['lua', /\[=*\[/],
  ['matlab', /%\{|%\}/],
  ['php', /<<</],
  ['css', /\burl\([^()]*$/i],
  ['html', /<!\[CDATA\[|<plaintext(?=[\s/>]|$)/i],
  ['xml', /<!\[CDATA\[/],
])

const jsDelimiter = /[</'"`]/
const heredoc = /^<<(-?)[ \t]*(["']?)([A-Za-z_]\w*)\2[ \t]*$/

// A fragment, an attribute or a tag delimiter is strong evidence of JSX.
// A lone name at the end of a line can also be a comparison operand.
// Check for an expression on the left in that case and for attached type
// arguments such as Set<T>() without looking at unrelated later lines.
const tagHead = /<\s*[$_\p{ID_Start}][$.:\p{ID_Continue}-]*/uy
const tagBoundary = /\s*(?:[>{<.:]|\/[>*])|\s+[$_\p{ID_Start}]/uy
const beforeExpression = /(?:^|[^$\p{ID_Continue}])(?:return|yield|await|throw|case|default|else|do|in|of|instanceof|typeof|void|delete|new|extends)$/u
// In a TS fence require the arrow as well as the parameter list. A bare
// <T> can still introduce a JSX child, even in a TypeScript grammar.
// Callback types can occur in both a type constraint and the parameter list.
// A quote or comment ends this check before any unrelated arrow.
const genericArrow = /(?:(?:\s+extends\b|\s*=)(?:\s*\([^/;()"`']*\)\s*=>)?[^/()"`']*)?>\s*\((?:[^/;()"`']|\([^/;()"`']*\))*\)\s*(?::[^/;()"`']+)?=>/y
const simpleCall = /(?:^|[^$\p{ID_Continue}])([$\p{ID_Start}][$\p{ID_Continue}]*)\([$\p{ID_Continue}., \t]*\)$/u
// A control statement can be followed directly by a JSX expression.
const controlHead = /(?:^|[^$\p{ID_Continue}])(?:if|while|for(?:\s+await)?|with)\s*\(/u
// A slash or angle bracket can be an operator after a value. A control
// statement or a keyword such as return can introduce a new expression.
const hasLeftOperand = (line, at, controlAt) => {
  const left = line.slice(0, at).trimEnd()
  if (left.endsWith(')')) {
    controlAt ??= line.search(controlHead)
    if (controlAt < 0 || controlAt >= at) return true
    // A preceding control statement does not make a later call its head.
    // Limit the search to the last call in a division chain. Nested
    // arguments remain ambiguous and are left to a grammar.
    const call = simpleCall.exec(left.slice(left.lastIndexOf(')', left.length - 2) + 1))
    return !!call && call[1] !== 'await' && !controlHead.test(call[0])
  }
  return /[$\p{ID_Continue}\]"'`]$/u.test(left) && !beforeExpression.test(left)
}

export const mayStartMarkup = (line, at, tsSource, offset) => {
  tagHead.lastIndex = at
  if (!tagHead.test(line)) return /^<(?:!--|\s*(?:[>/]|$))/.test(line.slice(at))
  const end = tagHead.lastIndex
  const attached = at > 0 && /[$\p{ID_Continue}]/u.test(line[at - 1])
  if (tsSource) {
    // A type argument attached to a name can itself contain other types.
    if (attached && hasLeftOperand(line, at)) return false
    genericArrow.lastIndex = offset + end
    if (genericArrow.test(tsSource)) return false
  }
  const typeCall = attached && line[end] === '>' && /^\s*[=(]/.test(line.slice(end + 1))
  if (!typeCall) {
    tagBoundary.lastIndex = end
    if (tagBoundary.test(line)) return true
    if (!/^\s*(?:\/\/.*)?$/.test(line.slice(end))) return false
  }
  return !hasLeftOperand(line, at)
}

// Inside an HTML text element even a complete <!-- ... --> may be data.
// Only a matching end tag can return us to ordinary markup.
const textOpen = /<(title|textarea|style|script|xmp|iframe|noembed|noframes|noscript)(?=[\s/>]|$)/iy
const textClose = /<\/([a-z]+)\s*>/iy
const createDelimitedScanner = (name, guard, mark, close) => {
  const markup = mark === '<!--'
  // Jump between characters that can change lexical state. A quoted
  // attribute or text element can stay open across physical lines.
  const delimiter = markup ? /[<>"']/g : /[\\/"']/g
  let element
  let tag = false
  let quote = ''
  let inComment = false
  return line => {
    if (guard.test(line)) return null
    let start = -1
    delimiter.lastIndex = 0
    // A multiline markup comment stays in the code. Resume scanning after
    // its closer without treating quotes, tags or markers inside it as code.
    if (inComment) {
      if (line.includes('--!>')) return null
      const end = line.indexOf(close)
      if (end < 0) return -1
      inComment = false
      delimiter.lastIndex = end + close.length
    }
    while (delimiter.test(line)) {
      const i = delimiter.lastIndex - 1
      const c = line[i]
      if (element && !tag) {
        if (c !== '<') continue
        // Escaped script data has additional closing rules.
        if (element === 'script' && line.startsWith('<!--', i)) return null
        textClose.lastIndex = i
        if (textClose.exec(line)?.[1].toLowerCase() !== element) continue
        element = undefined
        delimiter.lastIndex = textClose.lastIndex
      } else if (!markup && c === '\\') {
        delimiter.lastIndex++
      } else if (quote) {
        if (c === quote) quote = ''
      } else if (tag && c === '<') {
        return null
      } else if (c === mark[0] && line.startsWith(mark, i)) {
        const end = line.indexOf(close, i + mark.length)
        if (end < 0) {
          if (!markup || line.includes('--!>') || /^-?>/.test(line.slice(i + mark.length))) return null
          inComment = true
          return -1
        }
        start = i
        delimiter.lastIndex = end + close.length
      } else if (markup && c === '<') {
        tag = true
        if (name === 'html') {
          textOpen.lastIndex = i
          element = textOpen.exec(line)?.[1].toLowerCase()
        }
      } else if (tag && c === '>') tag = false
      else if ((!markup || tag) && (c === '"' || c === "'")) quote = c
    }
    return !markup && quote ? null : start
  }
}

export const createCommentScanner = ({ name, marks, close, js, tsSource }) => {
  const guard = unsupported.get(name)
  const [mark, alternate] = marks
  if (close) return createDelimitedScanner(name, guard, mark, close)
  const terminal = name === 'samp'
  const shell = terminal || name === 'shellscript'
  const blockComments = mark === '//' || name === 'sql'
  const backticks = js || name === 'go' || name === 'sql' || name === 'php' || name === 'ruby'
  let block = false
  let template = false
  let delimiter

  // -1 means this line has no usable comment. null cancels the whole fence.
  return (line, offset) => {
    if (delimiter) {
      if ((delimiter[1] ? line.replace(/^\t+/, '') : line) === delimiter[3]) delimiter = null
      return -1
    }
    if (guard?.test(line)) return null
    // Skip ordinary JS until a string, comment, regex or possible tag.
    const first = js && !block && !template ? line.search(jsDelimiter) : 0
    if (first < 0) return -1
    let controlAt
    let quote = template ? '`' : ''
    for (let i = first; i < line.length; i++) {
      const c = line[i]
      if (block) {
        if (c === '/' && line[i + 1] === '*') return null
        if (c === '*' && line[i + 1] === '/') {
          block = false
          i++
        }
        continue
      }
      // A command substitution has independent quotes. Do not mistake
      // a literal hash in the nested command for a shell comment.
      if (shell && quote === '"' && (c === '`' || (c === '$' && line[i + 1] === '('))) return null
      if (shell && quote !== "'" && c === '$' && line[i + 1] === '{') {
        const end = line.indexOf('}', i + 2)
        if (end < 0 || !/^[\w]+$/.test(line.slice(i + 2, end))) return null
        i = end
        continue
      }
      if (quote) {
        if (c === quote) {
          quote = ''
          template = false
        } else if (c === '\\' && !(template && name === 'go')) {
          i++
        } else if (template && js && c === '$' && line[i + 1] === '{') {
          // Accept a simple interpolation, leave nested syntax to a grammar.
          const end = line.indexOf('}', i + 2)
          if (end < 0 || !/^[\w$.?\s]+$/.test(line.slice(i + 2, end))) return null
          i = end
        }
        continue
      }
      if (js && c === '<') {
        if (line[i + 1] === '<') i++ // shift operator
        else if (mayStartMarkup(line, i, tsSource, offset)) return null
        continue
      }
      if (terminal) {
        // Paths and contractions occur in ordinary output as well as commands.
        if (c === '\\' && i + 1 < line.length) {
          i++
          continue
        }
        if (c === "'" && i && i + 1 < line.length && /\w/.test(line[i - 1]) && /\w/.test(line[i + 1])) continue
      }
      if (blockComments && c === '/' && line[i + 1] === '*') {
        block = true
        i++
        continue
      }
      if ((c === mark[0] && line.startsWith(mark, i)) || (alternate && line.startsWith(alternate, i))) {
        if (terminal) {
          // Skip URL fragments and preserve a root prompt in "# command  # note".
          if ((i && !/[ \t]/.test(line[i - 1])) || !/[ \t]/.test(line[i + 1])) continue
          if (!line.slice(0, i).trim() && /[ \t]#[ \t]/.test(line.slice(i + 1))) continue
        }
        return i
      }
      if (shell && c === '$' && (line[i + 1] === "'" || line[i + 1] === '$')) {
        // Consume $$ as one parameter. Only an unescaped $' opens a
        // single-quoted string in which a backslash can escape a quote.
        i++
        if (line[i] === "'") quote = "'"
      } else if (shell && c === "'") {
        i = line.indexOf("'", i + 1)
        if (i < 0) return null
      } else if (c === '"' || c === "'" || (backticks && c === '`')) {
        quote = c
        template = c === '`'
      } else if (shell && c === '<' && line[i + 1] === '<') {
        delimiter = heredoc.exec(line.slice(i))
        return delimiter ? -1 : null
      } else if (shell && (c === '`' || c === '\\')) {
        return null
      } else if (c === '/' && (js || name === 'ruby')) {
        // A regex can contain a spaced marker. For division, keep scanning
        // the right operand normally, including calls and further operators.
        if (!js) return null
        // Check the first control head once, even in a long chain of calls
        // separated by division. A later statement cannot affect this slash.
        controlAt ??= line.search(controlHead)
        if (!hasLeftOperand(line, i, controlAt)) return null
      }
    }
    // An unclosed quote could put a marker on a later line inside a string.
    return quote && !template ? null : -1
  }
}
