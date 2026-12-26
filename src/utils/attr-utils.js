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

const parseHtmlAttrs = (attrText, decodeEntity) => {
  const attrs = []
  if (!attrText) return attrs
  htmlAttrReg.lastIndex = 0
  let match
  while ((match = htmlAttrReg.exec(attrText)) !== null) {
    const name = match[1]
    let val = match[2] ?? match[3] ?? match[4] ?? ''
    // renderAttrs escapes again. Decode only entities from HTML wrappers,
    // leaving Markdown backslashes and raw fence attribute values alone.
    if (decodeEntity && val.includes('&')) {
      val = val.replace(/&(?:#(?:[xX][\da-fA-F]+|\d+)|[a-zA-Z][a-zA-Z0-9]*);/g, decodeEntity)
    }
    attrs.push([name, val])
  }
  return attrs
}

const mergeAttrSets = (target, source) => {
  if (!source || source.length === 0) return
  const index = new Map()
  for (let i = 0; i < target.length; i++) index.set(target[i][0], i)
  for (const [name, val] of source) {
    const idx = index.get(name)
    if (idx === undefined) {
      target.push([name, val])
      index.set(name, target.length - 1)
    } else if (name === 'class' && val) {
      const existing = target[idx][1]
      target[idx][1] = existing ? existing + ' ' + val : val
    } else if (name === 'style') {
      target[idx][1] = appendStyleValue(target[idx][1], val)
    }
  }
}

// Fences accept the same quoted values as wrapper attributes, plus .class and #id.
const getInfoAttr = (infoAttr) => {
  const attrs = parseHtmlAttrs(infoAttr)
  for (const pair of attrs) {
    const name = pair[0]
    if (name.length > 1 && (name[0] === '.' || name[0] === '#')) {
      pair[0] = name[0] === '.' ? 'class' : 'id'
      pair[1] = name.slice(1)
    }
  }
  return attrs
}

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
}
