// Build-time checks for the rf-basic comparison page. Positions are UTF-16
// offsets, shared by the payload, Shiki explanations and browser ranges.
import { rfBasicSyntaxCssVars } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'

const base = rfBasicSyntaxCssVars.text
const colorFrom = (body) => /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(body)?.[1].trim().toLowerCase()

export function readPresetColors(css) {
  const api = new Map()
  const markup = new Map()
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const color = colorFrom(body)
    if (!color) continue
    // Only code blocks appear here. Exclude selectors scoped to terminal output.
    for (const selector of selectors.split(',')) {
      const name = selector.trim()
      const highlight = /^::highlight\(([^)]+)\)$/.exec(name)
      if (highlight) api.set(highlight[1], color)
      else if (name.startsWith('.hljs-')) markup.set(name, color)
      else if (name.startsWith('span.language-')) markup.set(name.slice(4), color)
    }
  }
  return { api, markup }
}

const entities = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }
export const decodeText = (text) => text.replace(/&(lt|gt|amp|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, name) =>
  name.startsWith('#') ? String.fromCodePoint(Number(name.slice(1).replace(/^x/, '0x'))) : entities[name])

// Read only the inline spans emitted by the two example highlighters.
export function readMarkup(html, preset) {
  const inner = html.match(/<code\b[^>]*>([\s\S]*?)<\/code>/)?.[1]
  if (!inner) throw new Error('Missing markup reference')
  const stack = [{ color: base, scope: '' }]
  const colors = []
  const scopes = []
  let text = ''
  for (const [part] of inner.matchAll(/<[^>]*>|[^<]+/g)) {
    const parent = stack.at(-1)
    if (part === '</span>') {
      if (stack.length === 1) throw new Error('Unexpected closing span')
      stack.pop()
    } else if (/^<span(?:\s|>)/.test(part)) {
      const classes = part.match(/\bclass="([^"]+)"/)?.[1] || ''
      const selector = '.' + classes.trim().replace(/\s+/g, '.')
      const style = part.match(/\bstyle="([^"]+)"/)?.[1]
      const color = style ? colorFrom(style) : preset.markup.get(selector) || preset.markup.get('.' + classes.split(' ', 1)[0])
      stack.push({ color: color || parent.color, scope: classes || parent.scope })
    } else {
      if (part.startsWith('<')) throw new Error(`Unexpected markup ${part}`)
      const chunk = decodeText(part)
      text += chunk
      for (let i = 0; i < chunk.length; i++) {
        colors.push(parent.color)
        scopes.push(parent.scope)
      }
    }
  }
  if (stack.length !== 1) throw new Error('Unclosed reference span')
  return { text, colors, scopes }
}

export function readPayload(payload, scopeColors) {
  const colors = new Array(payload.textLength).fill(base)
  const scopes = new Array(payload.textLength).fill('')
  for (const [index, start, end] of payload.ranges) {
    const name = payload.scopes[index]
    if (!Number.isSafeInteger(index) || !name || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || start >= end || end > colors.length) throw new Error(`Invalid range for ${name}`)
    const color = payload.scopeStyles?.[index]?.color || scopeColors?.get(name)
    if (!color) throw new Error(`Missing color for ${name}`)
    colors.fill(color.toLowerCase(), start, end)
    scopes.fill(name, start, end)
  }
  return { colors, scopes }
}

export function compareColors(reference, candidate, unmerged) {
  const { text, colors } = reference
  if (colors.length !== text.length || candidate.colors.length !== text.length ||
      (unmerged && (unmerged.text !== text || unmerged.colors.length !== text.length))) {
    throw new Error('Highlight references must describe the same source')
  }
  let visible = 0
  let different = 0
  let unmergedDiff = 0
  const offsets = []
  for (let i = 0; i < text.length; i++) {
    const color = candidate.colors[i]
    if (unmerged && color !== unmerged.colors[i]) unmergedDiff++
    const mismatch = color !== colors[i]
    if (mismatch) different++
    if (/\s/u.test(text[i])) continue
    visible++
    if (mismatch) offsets.push(i)
  }
  const ratio = (diff, total) => total ? (total - diff) / total : 1
  return {
    nonWhitespace: ratio(offsets.length, visible),
    all: ratio(different, text.length),
    unmerged: unmerged ? ratio(unmergedDiff, text.length) : null,
    offsets,
  }
}
