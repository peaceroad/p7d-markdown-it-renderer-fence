const sanitizeHighlightNamePart = (value, fallback) => {
  // Treat existing hyphens and runs of unsafe characters as one separator.
  const safe = String(value ?? '').replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-|-$/g, '') || fallback
  return /^[0-9]/.test(safe) ? 'x-' + safe : safe
}

const sanitizeHighlightName = (name, prefix = '') => {
  const safe = sanitizeHighlightNamePart(name, 'scope')
  const prefixBase = sanitizeHighlightNamePart(prefix, '')
  return prefixBase ? `${prefixBase}-${safe}` : safe
}

export {
  sanitizeHighlightName,
}
