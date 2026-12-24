import { parseHtmlAttrs } from '../utils/attr-utils.js'
import { findTagEnd, parsePreCodeWrapper } from '../utils/pre-code-wrapper-parser.js'

const decodeHtmlEntity = (entity) => {
  if (entity === '&lt;') return '<'
  if (entity === '&gt;') return '>'
  if (entity === '&amp;') return '&'
  if (entity === '&quot;') return '"'
  if (entity === '&#39;' || entity === '&apos;') return '\''
  if (entity.startsWith('&#')) {
    const hex = entity[2] === 'x' || entity[2] === 'X'
    const value = Number.parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10)
    if (value <= 0x10ffff) return String.fromCodePoint(value)
  }
  return entity
}

const decodeHtmlEntities = (text) => {
  if (!text || text.indexOf('&') === -1) return text
  return text.replace(/&(?:#[xX][0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]+);/g, decodeHtmlEntity)
}

const hljsScopeToName = (scope, lang) => {
  const raw = String(scope || '').trim()
  if (raw) {
    if (raw.startsWith('hljs-')) return raw
    return 'hljs-' + (raw.includes('.') ? raw.replaceAll('.', '-') : raw)
  }
  return `hljs-${lang || 'plain'}`
}

// highlight.js encodes title.class.inherited as "hljs-title class_ inherited__".
// Consume only the contiguous modifiers at the expected depth.
const getHljsScopeFromClassText = (classText, lang) => {
  const value = classText?.trim()
  if (!value) return null
  if (value.startsWith('hljs-') && !/\s/.test(value)) return value
  const classes = value.split(/\s+/)
  let base = classes.findIndex(name => name.startsWith('hljs-'))
  if (base < 0) base = 0
  let scope = hljsScopeToName(classes[base] === 'hljs' ? '' : classes[base], lang)
  for (let i = base + 1; i < classes.length; i++) {
    const part = /^([\w-]*[a-zA-Z0-9-])(_+)$/.exec(classes[i])
    if (!part || part[2].length !== i - base) break
    scope += '-' + part[1]
  }
  return scope
}

// The payload's textLength alone cannot detect a highlighter that trimmed or
// rewrote the code. Match even unstyled text without rebuilding the source.
const collectRanges = (text, read, input, lang) => {
  const entries = []
  let cursor = 0
  const append = (chunk, scope) => {
    if (!text.startsWith(chunk, cursor)) throw new Error('highlight.js text differs from the source')
    const end = cursor + chunk.length
    if (scope && end > cursor) entries.push({ scope, start: cursor, end })
    cursor = end
  }
  read(input, lang, append)
  // A callback may omit the final fence newline without moving any tokens.
  if (cursor !== text.length && !(cursor === text.length - 1 && text[cursor] === '\n')) {
    throw new Error('highlight.js text is shorter than the source')
  }
  return entries
}

// Repeated scope names and compound class lists are local to one fence.
const createScopeResolver = (lang, normalize) => {
  const scopes = new Map()
  return (name) => {
    let scope = scopes.get(name)
    if (scope === undefined) {
      scope = normalize(name, lang)
      if (scopes.size < 128) scopes.set(name, scope)
    }
    return scope
  }
}

// The stock highlight.js emitter uses these two forms. Other attributes and
// wrappers still need quote-aware boundaries and exact class names.
const spanPrefix = '<span class="'

const readHtml = (source, lang, append) => {
  const stack = []
  const resolve = createScopeResolver(lang, getHljsScopeFromClassText)
  const openSpan = (classes) => stack.push(resolve(classes) || stack[stack.length - 1])
  let i = 0
  while (i < source.length) {
    const lt = source.indexOf('<', i)
    if (lt < 0) {
      append(decodeHtmlEntities(source.slice(i)), stack[stack.length - 1])
      break
    }
    if (lt > i) append(decodeHtmlEntities(source.slice(i, lt)), stack[stack.length - 1])
    if (source.startsWith('</span>', lt)) {
      stack.pop()
      i = lt + 7
      continue
    }
    if (source.startsWith(spanPrefix, lt)) {
      const start = lt + spanPrefix.length
      const end = source.indexOf('"', start)
      if (end >= 0 && source[end + 1] === '>') {
        openSpan(source.slice(start, end))
        i = end + 2
        continue
      }
    }
    const gt = findTagEnd(source, lt + 1)
    if (gt < 0) {
      append(decodeHtmlEntities(source.slice(lt)), stack[stack.length - 1])
      break
    }
    const body = source.slice(lt + 1, gt).trim()
    if (/^\/\s*span$/i.test(body)) {
      stack.pop()
    } else if (/^span(?:\s|\/?$)/i.test(body)) {
      const attrs = parseHtmlAttrs(body.slice(4))
      const classAttr = attrs.find(([name]) => name.toLowerCase() === 'class')
      openSpan(classAttr?.[1])
    } else if (/^br(?:\s|\/?$)/i.test(body)) {
      append('\n', stack[stack.length - 1])
    }
    i = gt + 1
  }
}

const readEmitter = (root, lang, append) => {
  const resolve = createScopeResolver(lang, hljsScopeToName)
  const visit = (node, parentScope) => {
    if (typeof node === 'string') {
      append(node, parentScope)
      return
    }
    if (!Array.isArray(node?.children) || (node.scope != null && typeof node.scope !== 'string')) {
      throw new Error('Unsupported highlight.js emitter node')
    }
    const scope = node.scope ? resolve(node.scope) : parentScope
    const children = node.children
    for (let i = 0; i < children.length; i++) visit(children[i], scope)
  }
  visit(root, null)
}

const createRangesFromHljsResult = (result, lang, text) => {
  // The emitter is private. Discard a partial walk and retry the public HTML
  // from offset zero if its structure changes or the text does not match.
  const emitter = result?._emitter
  let emitterError
  if (emitter) {
    try {
      const entries = collectRanges(text, readEmitter, emitter.rootNode, lang)
      if (entries.length) return entries
    } catch (error) {
      emitterError = error
    }
  }
  const html = typeof result === 'string' ? result : result?.value
  if (typeof html !== 'string' || !html) {
    if (emitterError) throw emitterError
    // The markdown-it callback can explicitly decline via an empty string.
    // A valid emitter without scopes also represents unstyled text.
    if (html === '' || emitter) return []
    throw new TypeError('highlight.js must return HTML, a highlight result or ranges')
  }
  // Plaintext may have no scopes. If spans exist, try the HTML in case a
  // changed emitter kept its text leaves but no longer exposed scope names.
  if (emitter && !emitterError && !html.includes('<')) return []
  const wrapper = parsePreCodeWrapper(html)
  return collectRanges(text, readHtml, wrapper?.content ?? html, lang)
}

export { createRangesFromHljsResult }
