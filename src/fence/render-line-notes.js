import { escapeHtmlAttr } from '../utils/attr-utils.js'

export const preLineHasEndNoteClass = 'pre-line-has-end-note'
const preLineContentClass = 'pre-line-content'
const emphOpenTag = '<span class="pre-lines-emphasis">'
const preWithLineNotesClass = 'pre-wrapper-line-notes'
const lineNoteLayerClass = 'pre-line-note-layer'
const lineNoteClass = 'pre-line-note'
const closeTag = '</span>'

const escapeHtmlText = (value) => {
  if (!/[&<>]/.test(value)) return value
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

const en = {
  note: n => `Read note ${n}`,
  back: n => `Back to code for note ${n}`,
  more: n => `Read details for note ${n}`,
  summary: n => `Back to summary for note ${n}`,
  lines: n => `${n} lines`,
}
const ja = {
  note: n => `注${n}を読む`,
  back: n => `注${n}のコードに戻る`,
  more: n => `注${n}の詳細を読む`,
  summary: n => `注${n}の概要に戻る`,
  lines: n => `${n}行分`,
}

export const createNoteLabel = (custom, env) => {
  if (custom) return (kind, n) => escapeHtmlAttr(String(custom(kind, n, env)))
  const labels = /^ja(?:[-_]|$)/i.test(env?.locale) ? ja : en
  return (kind, n) => labels[kind](n)
}

export const openNote = (tag, { id, from, to }) =>
  `${tag} data-pre-line-note-from="${from}" data-pre-line-note-to="${to}"><span class="${preLineContentClass}" aria-describedby="${id}">`

// The marker is CSS-generated so code text and UTF-16 offsets stay intact.
export const closeNote = ({ id, index }, noteLabel) =>
  `</span><a class="pre-line-note-ref" id="${id}-ref" href="#${id}" data-pre-note-index="${index}" aria-label="${noteLabel('note', index)}" aria-describedby="${id}"></a>`

export const emphasisTag = rows => rows > 1
  ? `<span class="pre-lines-emphasis" data-pre-row-span="${rows}">`
  : emphOpenTag

// Both lists are sorted and disjoint. Nest whole ranges inside emphasis,
// splitting the emphasis wrapper only where its boundary cuts through a range.
export const wrapLineNoteGroups = (lines, { groups, rowCount, noteLabel }, emphasis) => {
  const emphasize = (start, end, rows) => {
    lines[start - 1] = emphasisTag(rowCount && rows) + lines[start - 1]
    lines[end - 1] += closeTag
  }
  let next = 0
  const groupThrough = limit => {
    let collapsed = 0
    while (next < groups.length && groups[next].to <= limit) {
      const note = groups[next++]
      const open = openNote(`<span class="pre-line-range ${preLineHasEndNoteClass}"`, note)
      lines[note.from - 1] = open + lines[note.from - 1]
      lines[note.to - 1] += closeNote(note, noteLabel) + closeTag
      collapsed += note.to - note.from
    }
    return collapsed
  }
  for (let [start, end] of emphasis) {
    groupThrough(start - 1)
    const first = groups[next]
    if (first && first.from < start) {
      emphasize(start, Math.min(end, first.to))
      if (end <= first.to) continue
      start = first.to + 1
      groupThrough(first.to)
    }
    const collapsed = groupThrough(end)
    const last = groups[next]
    if (last && last.from <= end) {
      emphasize(last.from, end)
      end = last.from - 1
    }
    if (start <= end) emphasize(start, end, end - start + 1 - collapsed)
  }
  groupThrough(lines.length)
}

const renderLineNotesLayer = ({ items, rowCount, noteLabel }) => {
  let html = ''
  let details = 0
  for (let i = 0; i < items.length; i++) {
    const { from, to, row, id, index, label, width, text, detail, rangeLabel } = items[i]
    const position = rowCount ? ` data-pre-row="${row}"` : ''
    const size = width ? ` data-pre-note-width="${escapeHtmlAttr(width)}"` : ''
    const range = from === to ? '' : ` data-pre-note-lines="${rangeLabel ?? noteLabel('lines', to - from + 1)}"`
    const pair = detail && rowCount ? ` data-pre-detail="${++details}"` : ''
    html += `<li class="${lineNoteClass}" data-pre-line-note-from="${from}" data-pre-line-note-to="${to}" data-pre-line-note-label="${label}"${position}${pair}>`
    let body = escapeHtmlText(text)
    if (detail) body += `<a class="pre-line-note-more" href="#${id}-detail" aria-label="${noteLabel('more', index)}">${index}</a>`
    const note = `<span id="${id}" role="note" tabindex="-1"${size}${range}>${body}</span><a class="pre-line-note-back" href="#${id}-ref" aria-label="${noteLabel('back', index)}">${index}</a>`
    if (detail) {
      html += `<span class="pre-line-note-summary">${note}</span>`
      html += `<span class="pre-line-note-detail"><a href="#${id}" aria-label="${noteLabel('summary', index)}">${index}</a>`
      html += `<span id="${id}-detail" tabindex="-1">${escapeHtmlText(detail)}</span></span>`
    } else html += note
    html += '</li>'
  }
  const count = details ? ` data-pre-detail-count="${details}"` : ''
  return `<ol class="${lineNoteLayerClass}" role="list"${count}>${html}</ol>`
}

export const renderUnplacedNotes = sidecar => sidecar
  ? '<pre><code>' + escapeHtmlText(sidecar) + '</code></pre>\n'
  : ''

export const renderAnnotatedFence = (preHtml, lineNotePlan) => {
  const layout = lineNotePlan.rowCount
    ? `data-pre-line-notes-layout="grid" data-pre-row-count="${lineNotePlan.rowCount}"`
    : 'data-pre-line-notes-layout="list"'
  return `<div class="${preWithLineNotesClass}" ${layout}>${preHtml}${renderLineNotesLayer(lineNotePlan)}</div>\n`
}
