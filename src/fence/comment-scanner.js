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
  ['php', /<<<|\?>/],
  ['html', /<(?:script|style|textarea|title|xmp)\b|<!\[CDATA\[/i],
  ['xml', /<!\[CDATA\[/],
])

const simpleDivisor = /^[ \t]*[\w$.]+[);,]*[ \t]*(?:\/\/|$)/
const heredoc = /^<<(-?)[ \t]*(["']?)([A-Za-z_]\w*)\2[ \t]*$/

export const createCommentScanner = (name, marks, close) => {
  const guard = unsupported.get(name)
  const js = name === 'javascript' || name === 'typescript'
  const shell = name === 'shellscript'
  const [mark, alternate] = marks
  const blockComments = mark === '//' || name === 'sql'
  const backticks = js || name === 'go' || name === 'sql' || name === 'php' || name === 'ruby'
  let block = false
  let template = false
  let delimiter

  // -1 means this line has no usable comment. null cancels the whole fence.
  return line => {
    if (delimiter) {
      if ((delimiter[1] ? line.replace(/^\t+/, '') : line) === delimiter[3]) delimiter = null
      return -1
    }
    if (guard?.test(line)) return null
    let quote = template ? '`' : ''
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (block) {
        if (c === '/' && line[i + 1] === '*') return null
        if (c === '*' && line[i + 1] === '/') {
          block = false
          i++
        }
        continue
      }
      if (quote) {
        if (c === quote) {
          quote = ''
          template = false
        } else if (c === '\\' && !(template && name === 'go') && !(shell && quote === "'")) {
          i++
        } else if (template && js && c === '$' && line[i + 1] === '{') {
          // Accept a simple interpolation, leave nested syntax to a grammar.
          const end = line.indexOf('}', i + 2)
          if (end < 0 || !/^[\w$.?\s]+$/.test(line.slice(i + 2, end))) return null
          i = end
        }
        continue
      }
      if (blockComments && c === '/' && line[i + 1] === '*') {
        block = true
        i++
        continue
      }
      if ((c === mark[0] && line.startsWith(mark, i)) || (alternate && line.startsWith(alternate, i))) {
        if (close && (!line.includes(close, i + mark.length) || line.includes(mark, i + 1))) return null
        return i
      }
      if (c === '"' || c === "'" || (backticks && c === '`')) {
        quote = c
        template = c === '`'
      } else if (shell && c === '$' && line[i + 1] === '{') {
        const end = line.indexOf('}', i + 2)
        if (end < 0 || !/^[\w]+$/.test(line.slice(i + 2, end))) return null
        i = end
      } else if (shell && c === '<' && line[i + 1] === '<') {
        delimiter = heredoc.exec(line.slice(i))
        return delimiter ? -1 : null
      } else if (shell && (c === '`' || c === '\\')) {
        return null
      } else if (c === '/' && (js || name === 'ruby')) {
        // Regex literals may contain a spaced comment marker. Only accept
        // an unambiguous simple JS divisor such as "total / count // ...".
        if (!js || !simpleDivisor.test(line.slice(i + 1))) return null
      }
    }
    // An unclosed quote could put a marker on a later line inside a string.
    return quote && !template ? null : -1
  }
}
