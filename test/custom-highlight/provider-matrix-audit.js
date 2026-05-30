import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const matrixPath = process.argv[2] || path.join(__dirname, '../../example/custom-highlight-provider-matrix.html')
const html = fs.readFileSync(matrixPath, 'utf8')

const payloadMatch = html.match(/<script type="application\/json" id="pre-highlight-data">([\s\S]*?)<\/script>/)
if (!payloadMatch) {
  throw new Error('pre-highlight-data payload script was not found')
}
const payloadMap = JSON.parse(payloadMatch[1])

const cssRules = Array.from(html.matchAll(/([^{}]+)\{([^{}]*)\}/g), (m) => ({
  selector: String(m[1] || ''),
  body: String(m[2] || ''),
}))

const extractCssColor = (body) => {
  const colorMatch = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(body)
  return colorMatch ? String(colorMatch[1] || '').trim().toUpperCase() : ''
}

const cssHighlightNames = new Set()
for (const rule of cssRules) {
  for (const m of rule.selector.matchAll(/::highlight\(([^)]+)\)/g)) {
    cssHighlightNames.add(m[1].trim())
  }
}

const extractHighlightColorMap = (prefix) => {
  const out = {}
  for (const rule of cssRules) {
    const color = extractCssColor(rule.body)
    if (!color) continue
    for (const m of rule.selector.matchAll(/::highlight\(([^)]+)\)/g)) {
      const name = String(m[1] || '').trim()
      if (!name.startsWith(prefix)) continue
      out[name] = color
    }
  }
  return out
}

const shikiRoleColorFallback = extractHighlightColorMap('hl-shiki-')
const hljsApiColorFallback = extractHighlightColorMap('hl-hljs-')

const extractHljsMarkupClassColorMap = () => {
  const out = new Map()
  for (const rule of cssRules) {
    const color = extractCssColor(rule.body)
    if (!color) continue
    for (const selector of rule.selector.split(',')) {
      const classes = Array.from(selector.matchAll(/\.([A-Za-z0-9_-]+)/g), (m) => m[1])
      for (const cls of classes) {
        if (cls === 'hljs' || !cls.startsWith('hljs')) continue
        out.set(cls, color)
      }
    }
  }
  return out
}

const hljsMarkupClassColor = extractHljsMarkupClassColorMap()

const decodeHtmlEntities = (text) => {
  return text
    .replace(/&(lt|gt|amp|quot|#39|apos);/g, (m) => {
      if (m === '&lt;') return '<'
      if (m === '&gt;') return '>'
      if (m === '&amp;') return '&'
      if (m === '&quot;') return '"'
      if (m === '&#39;' || m === '&apos;') return '\''
      return m
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number.parseInt(num, 10)))
}

const getLangSections = () => {
  const out = []
  for (const m of html.matchAll(/<section class="lang-section" id="([^"]+)">([\s\S]*?)<\/section>/g)) {
    out.push({ lang: m[1], section: m[2] })
  }
  return out
}

const resolvePayloadId = (lang, kind) => {
  const candidates = [
    `ex-${lang}-base-${kind}-1`,
    `ex-${lang}-${kind}-1`,
  ]
  for (const id of candidates) {
    if (payloadMap[id]) return id
  }
  const prefix = `ex-${lang}-`
  const infix = `-${kind}-`
  const found = Object.keys(payloadMap).find((id) => id.startsWith(prefix) && id.includes(infix))
  return found || ''
}

const toColorMapFromPayload = (payloadId, fallbackColorMap) => {
  const payload = payloadMap[payloadId]
  if (!payload) return null
  const map = new Array(payload.textLength).fill('')
  for (const tuple of payload.ranges || []) {
    if (!Array.isArray(tuple) || tuple.length < 3) continue
    const scopeIdx = tuple[0]
    const start = tuple[1]
    const end = tuple[2]
    if (!Number.isSafeInteger(scopeIdx) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) continue
    if (scopeIdx < 0 || scopeIdx >= payload.scopes.length) continue
    const scopeName = payload.scopes[scopeIdx]
    let color = ''
    if (Array.isArray(payload.scopeStyles) && payload.scopeStyles[scopeIdx] && payload.scopeStyles[scopeIdx].color) {
      color = String(payload.scopeStyles[scopeIdx].color).toUpperCase()
    } else if (fallbackColorMap && fallbackColorMap[scopeName]) {
      color = fallbackColorMap[scopeName]
    }
    for (let i = start; i < end && i < map.length; i++) map[i] = color
  }
  return map
}

const toColorMapFromMarkupShikiInside = (sectionHtml) => {
  const m = sectionHtml.match(/<h3>Markup \/ shiki-inside<\/h3>[\s\S]*?<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/)
  if (!m) return null
  const src = m[1]
  const out = []
  let activeColor = ''
  let i = 0
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    const textEnd = lt === -1 ? src.length : lt
    if (textEnd > i) {
      const text = decodeHtmlEntities(src.slice(i, textEnd))
      for (const ch of text) out.push(activeColor)
    }
    if (lt === -1) break
    const gt = src.indexOf('>', lt + 1)
    if (gt === -1) break
    const tag = src.slice(lt + 1, gt)
    if (/^span\b/i.test(tag)) {
      const colorMatch = /style="[^"]*color:\s*([^";]+)[^"]*"/i.exec(tag)
      if (colorMatch) activeColor = colorMatch[1].toUpperCase()
    } else if (/^\/span/i.test(tag)) {
      activeColor = ''
    }
    i = gt + 1
  }
  return out
}

const toColorMapFromMarkupHljs = (sectionHtml) => {
  const m = sectionHtml.match(/<h3>Markup \/ highlight\.js<\/h3>[\s\S]*?<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/)
  if (!m) return null
  const src = m[1]
  const out = []
  const colorStack = ['']
  let i = 0
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    const textEnd = lt === -1 ? src.length : lt
    if (textEnd > i) {
      const text = decodeHtmlEntities(src.slice(i, textEnd))
      const color = colorStack[colorStack.length - 1] || ''
      for (const ch of text) out.push(color)
    }
    if (lt === -1) break
    const gt = src.indexOf('>', lt + 1)
    if (gt === -1) break
    const tag = src.slice(lt + 1, gt)
    if (/^span\b/i.test(tag)) {
      let color = colorStack[colorStack.length - 1] || ''
      const classMatch = /class="([^"]+)"/i.exec(tag)
      if (classMatch) {
        const classes = classMatch[1].trim().split(/\s+/).filter(Boolean)
        for (const cls of classes) {
          if (hljsMarkupClassColor.has(cls)) {
            color = hljsMarkupClassColor.get(cls)
            break
          }
        }
      }
      colorStack.push(color)
    } else if (/^\/span/i.test(tag)) {
      if (colorStack.length > 1) colorStack.pop()
    }
    i = gt + 1
  }
  return out
}

const compareColorMaps = (a, b) => {
  const len = Math.min(a.length, b.length)
  if (len <= 0) return { len: 0, same: 0, ratio: 1 }
  let same = 0
  for (let i = 0; i < len; i++) {
    if ((a[i] || '') === (b[i] || '')) same++
  }
  return { len, same, ratio: same / len }
}

const pad = (v, n = 8) => String(v).padEnd(n, ' ')

const auditMissingCssScopes = () => {
  const issues = []
  for (const [payloadId, payload] of Object.entries(payloadMap)) {
    const hasScopeStyles = Array.isArray(payload.scopeStyles) && payload.scopeStyles.some(Boolean)
    if (hasScopeStyles) continue
    for (const scope of payload.scopes || []) {
      if (!cssHighlightNames.has(scope)) {
        issues.push({ payloadId, scope })
        break
      }
    }
  }
  return issues
}

const printSummary = () => {
  const ids = Object.keys(payloadMap)
  const counts = {
    total: ids.length,
    shikiColor: ids.filter((id) => id.includes('-shiki-color-')).length,
    shikiSemantic: ids.filter((id) => id.includes('-shiki-semantic-')).length,
    shikiRole: ids.filter((id) => id.includes('-shiki-role-')).length,
    hljsApi: ids.filter((id) => id.includes('-hljs-')).length,
    emptyRanges: ids.filter((id) => (payloadMap[id].ranges || []).length === 0).length,
  }
  console.log('=== Provider Matrix Summary ===')
  console.log(counts)
  const cssIssues = auditMissingCssScopes()
  console.log('missing-css-payloads:', cssIssues.length)
  for (const issue of cssIssues) {
    console.log(`  - ${issue.payloadId}: ${issue.scope}`)
  }
}

const printParity = () => {
  console.log('\n=== Color Parity (ratio) ===')
  console.log('lang      shiki-color  shiki-semantic shiki-role    hljs-api')
  const sections = getLangSections()
  for (const item of sections) {
    const lang = item.lang
    const shikiMarkup = toColorMapFromMarkupShikiInside(item.section)
    const hljsMarkup = toColorMapFromMarkupHljs(item.section)
    if (!shikiMarkup || !hljsMarkup) continue

    const shikiColor = toColorMapFromPayload(resolvePayloadId(lang, 'shiki-color'), shikiRoleColorFallback)
    const shikiSemantic = toColorMapFromPayload(resolvePayloadId(lang, 'shiki-semantic'), shikiRoleColorFallback)
    const shikiRole = toColorMapFromPayload(resolvePayloadId(lang, 'shiki-role'), shikiRoleColorFallback)
    const hljsApi = toColorMapFromPayload(resolvePayloadId(lang, 'hljs'), hljsApiColorFallback)

    if (!shikiColor || !shikiSemantic || !shikiRole || !hljsApi) continue

    const rColor = compareColorMaps(shikiColor, shikiMarkup).ratio.toFixed(3)
    const rSemantic = compareColorMaps(shikiSemantic, shikiMarkup).ratio.toFixed(3)
    const rRole = compareColorMaps(shikiRole, shikiMarkup).ratio.toFixed(3)
    const rHljs = compareColorMaps(hljsApi, hljsMarkup).ratio.toFixed(3)
    console.log(`${pad(lang, 9)} ${pad(rColor, 12)} ${pad(rSemantic, 14)} ${pad(rRole, 16)} ${rHljs}`)
  }
}

printSummary()
printParity()
