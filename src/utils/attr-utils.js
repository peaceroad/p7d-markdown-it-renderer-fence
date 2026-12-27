const htmlAttrReg = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

const nonNegativeIntReg = /^\d+$/

const parseNonNegativeInteger = (val) => {
  const str = String(val ?? '')
  if (!nonNegativeIntReg.test(str)) return null
  const num = Number(str)
  if (!Number.isSafeInteger(num) || num < 0) return null
  return num
}

const attrOrderRankCacheMaxSize = 256

const createAttrComparator = (order) => {
  const exact = new Map()
  const prefixes = []
  for (let i = 0; i < order.length; i++) {
    const key = order[i]
    if (key.endsWith('*')) {
      prefixes.push([key.slice(0, -1), i])
    } else if (!exact.has(key)) {
      exact.set(key, i)
    }
  }
  const fallback = order.length
  const ranks = new Map()
  const rank = (name) => {
    const exactIndex = exact.get(name)
    if (exactIndex !== undefined) return exactIndex
    if (!prefixes.length) return fallback
    let index = ranks.get(name)
    if (index !== undefined) return index
    index = fallback
    for (const [prefix, position] of prefixes) {
      if (name.startsWith(prefix)) {
        index = position
        break
      }
    }
    if (ranks.size >= attrOrderRankCacheMaxSize) ranks.clear()
    ranks.set(name, index)
    return index
  }
  return (a, b) => rank(a[0]) - rank(b[0])
}

const appendStyleValue = (style, addition) => {
  if (!addition) return style
  let next = addition.trim()
  if (!next) return style
  if (!next.endsWith(';')) next += ';'
  if (!style) return next
  const base = style.trimEnd()
  const separator = base.endsWith(';') ? ' ' : '; '
  return base + separator + next
}

const escapeHtmlAttr = (value) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const parseHtmlAttrs = (attrText, decodeEntity, shorthand = false) => {
  const attrs = []
  if (!attrText) return attrs
  htmlAttrReg.lastIndex = 0
  let match
  while ((match = htmlAttrReg.exec(attrText)) !== null) {
    let name = match[1]
    let val = match[2] ?? match[3] ?? match[4] ?? ''
    if (shorthand && name.length > 1 && (name[0] === '.' || name[0] === '#')) {
      val = name.slice(1)
      name = name[0] === '.' ? 'class' : 'id'
    }
    // renderAttrs escapes again. Decode only entities from HTML wrappers,
    // leaving Markdown backslashes and raw fence attribute values alone.
    if (decodeEntity && val.includes('&')) {
      val = val.replace(/&(?:#(?:[xX][\da-fA-F]+|\d+)|[a-zA-Z][a-zA-Z0-9]*);/g, decodeEntity)
    }
    attrs.push([name, val])
  }
  return attrs
}

const uniqueClasses = value => [...new Set(value.trim().split(/\s+/))].join(' ')

// A fence or a parsed highlighter wrapper cannot supply runtime IDs or
// computed layout state. HTML compares these names without regard to case.
const generatedAttrs = new Set([
  'data-pre-highlight', 'data-pre-highlight-applied', 'data-pre-line-digits',
  'data-pre-line-notes', 'data-pre-line-numbers',
])

// Keep the first slot for each name. Later fence values replace it, whereas
// a highlighter can only supply missing values and add classes and styles.
const mergeAttrSets = (target, source, origin = 'wrapper') => {
  if (!source?.length) return target
  // One incoming attribute needs at most one lookup. Only parsed tokens
  // share their pairs with the caller. Info and wrapper pairs are private.
  const index = source.length > 1 ? new Map() : null
  if (index) for (const pair of target) index.set(pair[0].toLowerCase(), pair)
  let classes
  for (const attr of source) {
    const [name, val] = attr
    const key = name.toLowerCase()
    if (generatedAttrs.has(key)) continue
    const current = index ? index.get(key) : target.length && target.find(pair => pair[0].toLowerCase() === key)
    if (!current) {
      const pair = origin === 'token' ? [name, val] : attr
      if (key === 'id' || key === 'class' || key === 'style' || key.startsWith('data-pre-')) pair[0] = key
      target.push(pair)
      if (index) index.set(key, pair)
    } else if (key === 'class' || (key === 'css-module' && origin !== 'wrapper')) {
      if (val) current[1] = current[1] ? current[1] + ' ' + val : val
      if (key === 'class') classes = current
    } else if (key === 'style' && origin !== 'info') {
      const style = current[1]
      if (style !== val && style.trim().replace(/;$/, '') !== val.trim().replace(/;$/, '')) {
        current[1] = appendStyleValue(style, val)
      }
    } else if (origin !== 'wrapper') {
      current[1] = val
    }
  }
  // A group can contain many .class entries. Tokenize their combined value once.
  if (classes) classes[1] = uniqueClasses(classes[1])
  return target
}

// Fences accept the same quoted values as wrapper attributes, plus .class and #id.
const getInfoAttr = infoAttr => parseHtmlAttrs(infoAttr, undefined, true)

const getLangFromClassAttr = (classText, langPrefix) => {
  const value = String(classText || '')
  if (!value || !langPrefix || value.indexOf(langPrefix) === -1) return ''
  const list = value.trim().split(/\s+/)
  for (let i = 0; i < list.length; i++) {
    const name = list[i]
    if (name.startsWith(langPrefix) && name.length > langPrefix.length) {
      return name.slice(langPrefix.length)
    }
  }
  return ''
}

export {
  appendStyleValue,
  createAttrComparator,
  escapeHtmlAttr,
  getInfoAttr,
  getLangFromClassAttr,
  mergeAttrSets,
  parseHtmlAttrs,
  parseNonNegativeInteger,
  uniqueClasses,
}
