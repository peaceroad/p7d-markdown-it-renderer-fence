const attrReg = /^(?:([.#])(.+)|(.+?)(?:=(["'])?(.*?)\1)?)$/
const interAttrsSpaceReg = / +/
const htmlAttrReg = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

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

const parseHtmlAttrs = (attrText) => {
  const attrs = []
  if (!attrText) return attrs
  htmlAttrReg.lastIndex = 0
  let match
  while ((match = htmlAttrReg.exec(attrText)) !== null) {
    const name = match[1]
    const val = match[2] ?? match[3] ?? match[4] ?? ''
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

const getInfoAttr = (infoAttr) => {
  const attrSets = infoAttr.trim().split(interAttrsSpaceReg)
  const out = []
  for (let attrSet of attrSets) {
    const str = attrReg.exec(attrSet)
    if (!str) continue
    if (str[1] === '.') str[1] = 'class'
    if (str[1] === '#') str[1] = 'id'
    if (str[3]) {
      str[1] = str[3]
      str[2] = str[5] ? str[5].replace(/^['"]/, '').replace(/['"]$/, '') : ''
    }
    out.push([str[1], str[2]])
  }
  return out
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
}
