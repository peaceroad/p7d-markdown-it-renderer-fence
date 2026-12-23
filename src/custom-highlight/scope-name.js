const sanitizeHighlightNamePart = (value, fallback) => {
  if (typeof value === 'string' && /^[a-zA-Z_][a-zA-Z0-9_]*(?:-[a-zA-Z0-9_]+)*$/.test(value)) return value
  // Treat existing hyphens and runs of unsafe characters as one separator.
  const safe = String(value ?? '').replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-|-$/g, '') || fallback
  return /^[0-9]/.test(safe) ? 'x-' + safe : safe
}

const sanitizeHighlightName = (name, prefix = '') => {
  const safe = sanitizeHighlightNamePart(name, 'scope')
  if (prefix === '') return safe
  const prefixBase = sanitizeHighlightNamePart(prefix, '')
  return prefixBase ? `${prefixBase}-${safe}` : safe
}

export const uniqueHighlightName = (base, usedMap) => {
  let count = usedMap.get(base)
  if (count === undefined) {
    usedMap.set(base, 1)
    return base
  }
  let name
  do {
    name = `${base}-${++count}`
  } while (usedMap.has(name))
  usedMap.set(base, count)
  usedMap.set(name, 1)
  return name
}

export { sanitizeHighlightName }
