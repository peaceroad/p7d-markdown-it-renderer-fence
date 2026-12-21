import assert from 'node:assert/strict'
import fs from 'node:fs'

const css = fs.readFileSync(new URL('../../theme/_shared/rf-core.css', import.meta.url), 'utf8')
const roles = [
  'keyword', 'string', 'number', 'comment', 'type', 'title', 'variable',
  'literal', 'tag', 'attribute', 'punctuation', 'meta',
]

// Only the preset's plain OKLCH values and local aliases.
const declarations = block => Object.fromEntries(
  [...block.matchAll(/--(rf-[\w-]+|line-number-color):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
)
const [light, dark] = [...css.matchAll(/:root\s*\{([^}]+)\}/g)].map(match => declarations(match[1]))
const terminal = declarations(css.match(/pre:has\(> samp\)\s*\{([^}]+)\}/)[1])
assert.equal(light['rf-code-color-scheme'], 'light')
assert.equal(dark['rf-code-color-scheme'], 'dark')
for (const key of ['fg', 'bg']) assert.equal(terminal[`rf-code-${key}`], `var(--rf-samp-${key})`)
for (const role of roles) {
  const name = role === 'meta' ? 'punctuation' : role
  assert.equal(terminal[`rf-syntax-${role}`], `var(--rf-samp-syntax-${name})`)
}

const parseColor = value => {
  const match = /^oklch\(([0-9.]+)%\s+([0-9.]+)\s+([0-9.]+)\)$/.exec(value)
  assert.ok(match, `expected plain oklch() value, got ${value}`)
  const l = Number(match[1]) / 100
  const c = Number(match[2])
  const h = Number(match[3]) * Math.PI / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const short = (l - 0.0894841775 * a - 1.2914855480 * b) ** 3
  const channels = [
    +4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.7076147010 * short,
  ]
  // Do not silently clip an out-of-gamut token before checking its contrast.
  assert.ok(channels.every(x => x >= -1e-7 && x <= 1 + 1e-7), `${value} outside sRGB`)
  return { lab: [l, a, b], rgb: channels }
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const check = (label, fg, bg, minimum) => {
  const a = luminance(fg)
  const b = luminance(bg)
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  assert.ok(ratio >= minimum, `${label} contrast ${ratio.toFixed(2)} below ${minimum}`)
  return ratio
}

function checkSurface(scheme, root, samp) {
  const label = scheme + (samp ? ' samp' : ' code')
  const vars = samp ? { ...root, ...terminal } : root
  const color = name => {
    const alias = /^var\(--([\w-]+)\)$/.exec(vars[name])
    return parseColor(vars[alias?.[1] ?? name])
  }
  const base = color('rf-code-bg').rgb
  const text = check(label, color('rf-code-fg').rgb, base, 10)
  const names = ['rf-code-fg', ...roles.map(role => 'rf-syntax-' + role)]
  if (samp) names.push('line-number-color', 'rf-samp-prompt', 'rf-samp-muted')
  else names.push('rf-line-number-fg', 'rf-accent', 'rf-line-note-fg')

  let normal = Infinity
  for (const name of names) {
    const { rgb } = color(name)
    normal = Math.min(normal, check(`${label} ${name}`, rgb, base, 7))
  }
  // Design guard for pairs that used to look nearly identical, not an accessibility metric.
  for (const [x, y] of [['string', 'number'], ['string', 'attribute'], ['type', 'title']]) {
    const a = color('rf-syntax-' + x).lab
    const b = color('rf-syntax-' + y).lab
    const distance = Math.hypot(...a.map((v, i) => v - b[i]))
    assert.ok(distance >= 0.06, `${label} ${x}/${y} too similar in OKLab`)
  }
  console.log(`${label} · text ${text.toFixed(2)} · minimum ${normal.toFixed(2)}`)
}

console.log('===========================================================')
console.log('rf-basic-theme-contrast')
for (const [scheme, vars] of Object.entries({ light, dark: { ...light, ...dark } })) {
  for (const value of Object.values(vars)) if (value.startsWith('oklch(')) parseColor(value)
  checkSurface(scheme, vars, false)
  checkSurface(scheme, vars, true)
}
console.log('Test: rf-basic-theme-contrast >>>')
