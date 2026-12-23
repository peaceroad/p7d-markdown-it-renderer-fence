const getLineNoteIdPrefix = (token, idx) => {
  const tokenMap = token && Array.isArray(token.map) ? token.map : null
  const mapStart = tokenMap && Number.isSafeInteger(tokenMap[0]) ? tokenMap[0] + 1 : 0
  const tokenIndex = Number.isSafeInteger(idx) ? idx + 1 : 0
  return `pre-line-note-${mapStart}-${tokenIndex}`
}

export const createLineNotePlan = ({ lineNotes, token, idx, notesBelow }, maxLine, numberOffset) => {
  if (maxLine <= 0) return null
  // The parsed notes can be rendered again. Sort and replace entries only in this copy.
  const items = lineNotes.slice()
  let needsSort = false
  for (let i = 0; i < items.length; i++) {
    const note = items[i]
    if (!note) return null
    // Losing even one start would silently drop part of the definition fence.
    const { from, to: end } = note
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(end) || from < 1 || from > maxLine || end < from) return null
    if (i && from < items[i - 1].from) needsSort = true
  }

  // References follow the source, independently of displayed line numbers.
  if (needsSort) items.sort((a, b) => a.from - b.from)
  const noteIdPrefix = getLineNoteIdPrefix(token, idx)
  let overlap = false
  let collapsed = 0
  let groups = null
  for (let i = 0; i < items.length; i++) {
    const { from, to: end, text, detail, width = '' } = items[i]
    const to = Math.min(end, maxLine)
    if (i) {
      const previous = items[i - 1]
      if (from === previous.from) return null
      if (from <= previous.to) overlap = true
    }
    // Each range and its note share one grid row, regardless of wrapping.
    const item = {
      from, to, text, detail, width,
      index: i + 1,
      row: from - collapsed,
      label: from === to ? String(from) : `${from}-${to}`,
      id: `${noteIdPrefix}-${from}`,
    }
    items[i] = item
    if (to > from) {
      if (numberOffset != null) item.rangeLabel = (from + numberOffset) + '–' + (to + numberOffset)
      if (!overlap) {
        groups ??= []
        groups.push(item)
        collapsed += to - from
      }
    }
  }
  // Overlaps use the list layout with a reference at each start line.
  return { items, rowCount: overlap || notesBelow ? 0 : maxLine - collapsed, groups: overlap ? null : groups }
}
