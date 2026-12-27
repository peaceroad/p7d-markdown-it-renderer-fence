import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decodeText, readPayload, readPresetColors } from '../../example/src/provider-parity.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const matrixPath = process.argv[2] || path.join(__dirname, '../../example/custom-highlight-provider-matrix.html')

const html = fs.readFileSync(matrixPath, 'utf8')
const payloadMatch = html.match(/<script type="application\/json" id="pre-highlight-data">([\s\S]*?)<\/script>/)
if (!payloadMatch) throw new Error('pre-highlight-data payload script was not found')
const payloadMap = JSON.parse(payloadMatch[1])

const preset = readPresetColors(html.match(/<style>([\s\S]*?)<\/style>/)[1])

const codeByPayloadId = {}
for (const m of html.matchAll(/<pre[^>]*data-pre-highlight="([^"]+)"[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/g)) {
  const id = String(m[1] || '').trim()
  if (!id) continue
  codeByPayloadId[id] = decodeText(m[2] || '')
}

const sortEntries = (obj, limit = 8) => {
  return Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
}

const wantedLang = String(process.argv[3] || '').trim().toLowerCase()
const includeDetail = process.argv.includes('--detail')

const run = () => {
  const ids = Object.keys(payloadMap)
  const targets = ids
    .map((id) => {
      const m = id.match(/^ex-(.+?)-([a-z0-9-]+)-shiki-role-1$/i)
      if (!m) return null
      return { id, lang: m[1], block: m[2] }
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.lang === b.lang) return a.block.localeCompare(b.block)
      return a.lang.localeCompare(b.lang)
    })

  if (targets.length === 0) {
    console.log('no shiki-role payloads found')
    return
  }

  for (const t of targets) {
    if (wantedLang && t.lang !== wantedLang) continue
    const colorId = `ex-${t.lang}-${t.block}-shiki-color-1`
    const semanticId = `ex-${t.lang}-${t.block}-shiki-semantic-1`
    const roleId = t.id
    const text = codeByPayloadId[roleId] || ''
    const colorPayload = payloadMap[colorId]
    const semanticPayload = payloadMap[semanticId]
    const rolePayload = payloadMap[roleId]
    if (!colorPayload || !semanticPayload || !rolePayload || !text) continue
    const textLength = text.length
    const { colors: colorMapRef } = readPayload(colorPayload)
    const { colors: colorMapRole, scopes: roleScopeMap } = readPayload(rolePayload, preset.api)
    const { scopes: semanticScopeMap } = readPayload(semanticPayload)

    let nonWs = 0
    let mismatchNonWs = 0
    const semanticMismatch = {}
    const roleMismatch = {}
    const colorPairMismatch = {}

    const detailRows = []
    for (let i = 0; i < textLength; i++) {
      const ch = text[i]
      if (/\s/u.test(ch)) continue
      nonWs++
      const ref = colorMapRef[i] || ''
      const got = colorMapRole[i] || ''
      if (ref === got) continue
      mismatchNonWs++
      const semanticScope = semanticScopeMap[i] || '(none)'
      const roleScope = roleScopeMap[i] || '(none)'
      const pair = `${ref || '(none)'} -> ${got || '(none)'}`
      semanticMismatch[semanticScope] = (semanticMismatch[semanticScope] || 0) + 1
      roleMismatch[roleScope] = (roleMismatch[roleScope] || 0) + 1
      colorPairMismatch[pair] = (colorPairMismatch[pair] || 0) + 1
      if (includeDetail && detailRows.length < 80) {
        detailRows.push({
          pos: i,
          semanticScope,
          roleScope,
          pair,
          ch,
        })
      }
    }

    const ratio = nonWs ? (100 * (1 - mismatchNonWs / nonWs)) : 100
    console.log(`\n[${t.lang}/${t.block}] non-ws parity=${ratio.toFixed(2)}% (${nonWs - mismatchNonWs}/${nonWs})`)
    const topColorPairs = sortEntries(colorPairMismatch)
    const topSemantic = sortEntries(semanticMismatch)
    const topRole = sortEntries(roleMismatch)
    console.log('  top color pairs:')
    for (const [name, count] of topColorPairs) console.log(`    - ${name}: ${count}`)
    console.log('  top semantic scopes:')
    for (const [name, count] of topSemantic) console.log(`    - ${name}: ${count}`)
    console.log('  top role buckets:')
    for (const [name, count] of topRole) console.log(`    - ${name}: ${count}`)
    if (includeDetail && detailRows.length > 0) {
      const merged = []
      let start = detailRows[0]
      let prev = detailRows[0]
      let token = start.ch
      for (let i = 1; i < detailRows.length; i++) {
        const cur = detailRows[i]
        const canMerge =
          cur.pos === prev.pos + 1 &&
          cur.semanticScope === prev.semanticScope &&
          cur.roleScope === prev.roleScope &&
          cur.pair === prev.pair
        if (canMerge) {
          token += cur.ch
          prev = cur
          continue
        }
        merged.push({ start: start.pos, end: prev.pos + 1, token, semanticScope: start.semanticScope, roleScope: start.roleScope, pair: start.pair })
        start = cur
        prev = cur
        token = cur.ch
      }
      merged.push({ start: start.pos, end: prev.pos + 1, token, semanticScope: start.semanticScope, roleScope: start.roleScope, pair: start.pair })
      console.log('  mismatch examples:')
      for (let i = 0; i < merged.length && i < 16; i++) {
        const row = merged[i]
        console.log(`    - [${row.start},${row.end}) "${row.token}" :: ${row.semanticScope} -> ${row.roleScope} (${row.pair})`)
      }
    }
  }
}

run()
