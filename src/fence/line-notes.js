import { scanNoteDefinitionMarker } from '@peaceroad/markdown-it-footnote-here/note-grammar.js'
import { getInfoAttr } from '../utils/attr-utils.js'

const lineNotesRuleName = 'renderer_fence_line_notes'
const lineNotesMetaKey = '__rendererFenceLineNotes'
const lineNotesInstalledKey = '__rendererFenceLineNotesInstalled'
const lineNoteHeaderReg = /^\s*([1-9]\d*)(?:\s*-\s*([1-9]\d*))?\s*[:：]\s*(.*)$/
const lineNoteAttrsReg = /^(.*?)(?:\s+\{([^{}]+)\})\s*$/
const lineNoteAttrsOnlyReg = /^\{([^{}]+)\}\s*$/
const lineNoteWidthReg = /^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|ch|vw|svw|lvw|dvw|%)$/

const isInfoWhitespaceCode = (code) => {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12
}

const isLineNoteFenceInfo = (info) => {
  const str = String(info ?? '')
  let pos = 0
  while (pos < str.length && isInfoWhitespaceCode(str.charCodeAt(pos))) pos++
  if (str.startsWith('line-', pos)) pos += 'line-'.length
  if (!str.startsWith('notes', pos)) return false
  pos += 'notes'.length
  return pos === str.length || str[pos] === '{' || isInfoWhitespaceCode(str.charCodeAt(pos))
}

const parseValidatedLineNoteWidth = (attrText) => {
  for (const [name, value] of getInfoAttr(attrText)) {
    if (name !== 'width') continue
    const width = value.trim()
    if (lineNoteWidthReg.test(width)) return width
  }
  return ''
}

const parseLineNotesContent = (content, named = false) => {
  const raw = String(content ?? '')
  if (!raw || (raw.indexOf(':') === -1 && raw.indexOf('：') === -1)) return []
  const lines = raw.split('\n')
  const notes = named ? new Map() : []
  const seenStarts = named ? null : new Set()
  let current = null

  const pushCurrent = () => {
    if (!current) return true
    const { width, label, from, to, text } = current
    if (!text?.trim()) return false
    if (named) notes.set(label, { text, width })
    else {
      notes.push({ from, to, text, width })
      seenStarts.add(from)
    }
    current = null
    return true
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const header = named ? scanNoteDefinitionMarker(line, 0) : line.match(lineNoteHeaderReg)
    if (header) {
      if (!pushCurrent()) return null
      const text = named ? line.slice(header.contentStart) : header[3]
      const match = text.includes('width') && text.includes('{') && text.includes('}') && lineNoteAttrsReg.exec(text)
      const width = match ? parseValidatedLineNoteWidth(match[2]) : ''
      // null means no text yet. An empty continuation is an intentional blank line.
      current = { text: (width ? match[1].trimEnd() : text) || null, width }
      if (named) {
        if (notes.has(header.label)) return null
        current.label = header.label
      } else {
        const a = Number(header[1])
        const b = header[2] ? Number(header[2]) : a
        if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return null
        current.from = Math.min(a, b)
        current.to = Math.max(a, b)
        if (seenStarts.has(current.from)) return null
      }
      continue
    }

    if (current && (line[0] === '\t' || line.startsWith('  '))) {
      const stripped = line.slice(line[0] === '\t' ? 1 : 2)
      const attrs = stripped.includes('width') && lineNoteAttrsOnlyReg.exec(stripped.trim())
      const width = attrs && parseValidatedLineNoteWidth(attrs[1])
      if (width) current.width = width
      else current.text = current.text == null ? stripped : current.text + '\n' + stripped
      continue
    }

    if (!line.trim()) continue
    return null
  }

  if (!pushCurrent()) return null
  return notes
}

const getTokenLineNotes = (token) => {
  if (!token || !token.meta || typeof token.meta !== 'object') return null
  const notes = token.meta[lineNotesMetaKey]
  return Array.isArray(notes) && notes.length ? notes : null
}

const setTokenLineNotes = (token, notes) => {
  if (!token || !notes || !notes.length) return
  if (!token.meta || typeof token.meta !== 'object') token.meta = {}
  token.meta[lineNotesMetaKey] = notes
}

const extendTokenMapWithImmediateFollower = (token, next) => {
  if (!token || !Array.isArray(token.map) || token.map.length !== 2) return
  if (!next || !Array.isArray(next.map) || next.map.length !== 2) return
  const start = token.map[0]
  const end = next.map[1]
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return
  if (end > token.map[1]) token.map = [start, end]
}

const installLineNotesCoreRule = (md, readComments) => {
  const installed = md[lineNotesInstalledKey]
  if (installed) {
    installed.readComments = readComments
    return
  }
  const config = { readComments }
  md[lineNotesInstalledKey] = config
  md.core.ruler.after('block', lineNotesRuleName, (state) => {
    const sidecars = typeof state?.src === 'string' && state.src.includes('notes')
    const comments = config.readComments && (state.src.includes('{note') || (sidecars && state.src.includes('[^')))
    if (!sidecars && !comments) return
    const tokens = state.tokens
    if (tokens.length < 2 && !comments) return

    let writeIndex = 0
    let changed = false
    for (let readIndex = 0; readIndex < tokens.length; readIndex++) {
      const token = tokens[readIndex]
      const next = tokens[readIndex + 1]
      let foldNext = false
      if (token.type === 'fence' && !isLineNoteFenceInfo(token.info)) {
        const sidecar = sidecars && next?.type === 'fence' && isLineNoteFenceInfo(next.info)
        const named = sidecar && comments && next.content.trimStart().startsWith('[^')
        if (sidecar && !named) {
          // A numeric sidecar always addresses the unmodified source, even with comment notes enabled.
          const notes = parseLineNotesContent(next.content)
          if (notes?.length) {
            setTokenLineNotes(token, notes)
            foldNext = true
          }
        } else if (comments && (token.content.includes('{note') || (named && token.content.includes('[^')))) {
          const definitions = named ? parseLineNotesContent(next.content, true) : null
          if (!named || definitions?.size) {
            const result = config.readComments(token, definitions)
            if (result) {
              setTokenLineNotes(token, result.notes)
              token.meta.__rendererFenceCommentNotes = {
                content: result.content,
                sidecar: named ? next.content : null,
              }
              foldNext = named
            }
          }
        }
        if (foldNext) extendTokenMapWithImmediateFollower(token, next)
      }
      if (changed) tokens[writeIndex] = token
      writeIndex++
      if (foldNext) {
        changed = true
        readIndex++
      }
    }
    if (changed) tokens.length = writeIndex
  })
}

export {
  getTokenLineNotes,
  installLineNotesCoreRule,
}
