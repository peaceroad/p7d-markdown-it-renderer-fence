import { getInfoAttr } from '../utils/attr-utils.js'

const lineNotesRuleName = 'renderer_fence_line_notes'
const lineNotesMetaKey = '__rendererFenceLineNotes'
const lineNotesInstalledKey = '__rendererFenceLineNotesInstalled'
// Two spaces or a tab introduce continuation text, even if it contains a colon.
const lineNoteHeaderReg = /^ ?([1-9]\d*)(?:\s*-\s*([1-9]\d*))?\s*[:：]\s*(.*)$/
const namedHeaderReg = /^ ?([\p{L}_][\p{L}\p{M}\p{Nd}_.-]*)[ \t]*[:：]\s*(.*)$/u
const lineNoteFenceReg = /^[ \t\n\r\f]*notes(?=$|[ \t\n\r\f{])/
const lineNoteAttrsOnlyReg = /^\{([^{}]+)\}\s*$/
const lineNoteWidthReg = /^(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|ch|vw|svw|lvw|dvw|%)$/

const readNoteWidth = text => {
  const attrs = lineNoteAttrsOnlyReg.exec(text)
  if (!attrs) return ''
  for (const [name, value] of getInfoAttr(attrs[1])) {
    if (name !== 'width') continue
    const width = value.trim()
    if (lineNoteWidthReg.test(width)) return width
  }
  return ''
}

const parseLineNotesContent = (content, named = false) => {
  if (!content || (!content.includes(':') && !content.includes('：'))) return null
  const headerReg = named ? namedHeaderReg : lineNoteHeaderReg
  const notes = new Map()
  let current
  for (const line of content.split('\n')) {
    const header = headerReg.exec(line)
    if (header) {
      if (current && !current.text?.trim()) return null
      let key = header[1]
      let text = header[named ? 2 : 3]
      // Inspect only the final attribute group, even after a long whitespace run.
      const brace = text.includes('width') ? text.lastIndexOf('{') : -1
      const width = brace > 0 && /\s/.test(text[brace - 1]) ? readNoteWidth(text.slice(brace)) : ''
      if (width) text = text.slice(0, brace).trimEnd()
      // null means no text yet. An empty continuation is an intentional blank line.
      if (named) current = { text: text || null, width }
      else {
        const a = Number(key)
        const b = header[2] ? Number(header[2]) : a
        if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return null
        key = Math.min(a, b)
        current = { from: key, to: Math.max(a, b), text: text || null, width }
      }
      if (notes.has(key)) return null
      notes.set(key, current)
      continue
    }

    if (current && (line[0] === '\t' || line.startsWith('  '))) {
      const stripped = line.slice(line[0] === '\t' ? 1 : 2)
      const width = stripped.includes('width') && readNoteWidth(stripped.trimStart())
      if (width) current.width = width
      else current.text = current.text == null ? stripped : current.text + '\n' + stripped
      continue
    }

    if (!line.trim()) continue
    return null
  }

  if (!current?.text?.trim()) return null
  return named ? notes : [...notes.values()]
}

const getTokenLineNotes = token => token.meta?.[lineNotesMetaKey]

const parseNamedNotes = text => parseLineNotesContent(text, true)

const extendTokenMapWithImmediateFollower = (token, next) => {
  if (!token || !Array.isArray(token.map) || token.map.length !== 2) return
  if (!next || !Array.isArray(next.map) || next.map.length !== 2) return
  const start = token.map[0]
  const end = next.map[1]
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return
  if (end > token.map[1]) token.map = [start, end]
}

const installLineNotesCoreRule = (md, readComments, skipped) => {
  const installed = md[lineNotesInstalledKey]
  if (installed) {
    installed.readComments = readComments
    installed.skipped = skipped
    return
  }
  const config = { readComments, skipped }
  md[lineNotesInstalledKey] = config
  md.core.ruler.after('block', lineNotesRuleName, (state) => {
    const sidecars = typeof state?.src === 'string' && state.src.includes('notes')
    const comments = config.readComments && state.src.includes('[note')
    if (!sidecars && !comments) return
    const tokens = state.tokens
    if (tokens.length < 2 && !comments) return

    let writeIndex = 0
    let changed = false
    for (let readIndex = 0; readIndex < tokens.length; readIndex++) {
      const token = tokens[readIndex]
      const next = tokens[readIndex + 1]
      let foldNext = false
      if (token.type === 'fence' && !lineNoteFenceReg.test(token.info)) {
        const sidecar = sidecars && next?.type === 'fence' && lineNoteFenceReg.test(next.info)
        const named = sidecar && comments && !/^\s*\d/.test(next.content)
        let data
        if (sidecar && !named) {
          // Numeric definitions always address the unmodified source.
          const notes = parseLineNotesContent(next.content)
          if (notes) data = { notes, sidecar: next.content }
          else if (config.skipped && /^\s*\d/.test(next.content)) {
            data = { source: token.content, skip: { reason: 'invalid-definitions' } }
          }
        } else if (comments && token.content.includes('[note')) {
          data = config.readComments(token, named ? next.content : null)
        }
        if (data?.skip) {
          // Rejected candidates never fold a fence or change token metadata.
          config.skipped.set(token, data)
        } else if (data && (token.meta == null || typeof token.meta === 'object')) {
          token.meta ??= {}
          token.meta[lineNotesMetaKey] = data
          foldNext = sidecar
          if (foldNext) extendTokenMapWithImmediateFollower(token, next)
        }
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
  parseNamedNotes,
}
