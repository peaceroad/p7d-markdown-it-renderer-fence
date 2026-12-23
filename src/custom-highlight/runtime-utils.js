const styleValueSafeReg = /^[#(),.%\w\s-]+$/
const inlinePayloadAttrName = 'data-pre-highlight'
const jsonPayloadScriptSelector = `script[type="application/json"][id], script[type="application/json"][${inlinePayloadAttrName}]`

const getPayloadMapFromScript = (root, scriptId = 'pre-highlight-data', cache) => {
  if (!root || typeof root.querySelectorAll !== 'function') return {}
  const map = Object.create(null)
  const aggregateId = String(scriptId || 'pre-highlight-data')
  const scripts = root.querySelectorAll(jsonPayloadScriptSelector)
  for (const script of scripts) {
    if (!script || typeof script.getAttribute !== 'function') continue
    const isAggregate = script.getAttribute('id') === aggregateId
    const inlineId = script.getAttribute(inlinePayloadAttrName)
    if (!isAggregate && !inlineId) continue
    const text = script.textContent
    if (!text) {
      cache?.delete(script)
      continue
    }
    // Only incremental callers retain private JSON. Recheck IDs and document
    // order on every pass, even for unchanged script contents.
    let entry = cache?.get(script)
    if (entry?.text !== text) {
      try {
        entry = { text, parsed: JSON.parse(text) }
      } catch {
        cache?.delete(script)
        continue
      }
      cache?.set(script, entry)
    }
    const { parsed } = entry
    if (isAggregate && parsed && typeof parsed === 'object') {
      // With no other script to merge the null-prototype map is immutable.
      // Recheck the element ID and inline attribute before reusing it.
      if (!inlineId && scripts.length === 1 && cache) {
        return entry.aggregate ??= Object.assign(map, parsed)
      }
      Object.assign(map, parsed)
    }
    if (inlineId) map[inlineId] = parsed
  }
  return map
}

const collectTextSegments = (node) => {
  const segments = []
  const doc = node && (node.ownerDocument || (typeof document !== 'undefined' ? document : null))
  if (!doc || typeof doc.createTreeWalker !== 'function') return segments
  const textMask = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4
  const walker = doc.createTreeWalker(node, textMask)
  let current = walker.nextNode()
  let cursor = 0
  while (current) {
    const len = current.nodeValue?.length ?? 0
    segments.push({ node: current, start: cursor, end: cursor + len })
    cursor += len
    current = walker.nextNode()
  }
  return segments
}

const findTextPosition = (segments, offset) => {
  let lo = 0
  let hi = segments.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const seg = segments[mid]
    if (offset < seg.start) {
      hi = mid - 1
      continue
    }
    if (offset > seg.end) {
      lo = mid + 1
      continue
    }
    return { node: seg.node, offset: offset - seg.start }
  }
  return null
}

const styleValueSafe = (val) => {
  return typeof val === 'string' && styleValueSafeReg.test(val)
}

const styleToHighlightCss = (style) => {
  if (!style || typeof style !== 'object') return ''
  const { color, backgroundColor, textDecoration, textShadow } = style
  let css = styleValueSafe(color) ? 'color:' + color : ''
  if (styleValueSafe(backgroundColor)) css += (css && ';') + 'background-color:' + backgroundColor
  if (styleValueSafe(textDecoration)) css += (css && ';') + 'text-decoration:' + textDecoration
  if (styleValueSafe(textShadow)) css += (css && ';') + 'text-shadow:' + textShadow
  return css
}

export {
  collectTextSegments,
  findTextPosition,
  getPayloadMapFromScript,
  styleToHighlightCss,
}
