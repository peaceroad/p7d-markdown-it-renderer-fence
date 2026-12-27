import assert from 'node:assert/strict'
import fs from 'node:fs'
import { APCAcontrast, alphaBlend, sRGBtoY } from 'apca-w3'
import { checkPresets, paletteNames } from './build-presets.js'

checkPresets()

for (const [preset, path] of [['rf-monochrome', 'rf-monochrome/index.css'], ['rf-monochrome-usuzumi', 'rf-monochrome-usuzumi.css']]) {
  assert.equal(import.meta.resolve(`@peaceroad/markdown-it-renderer-fence/theme/${preset}.css`),
    new URL('../../theme/' + path, import.meta.url).href)
}

const css = fs.readFileSync(new URL('../../theme/_shared/rf-core.css', import.meta.url), 'utf8')
const palettes = fs.readFileSync(new URL('../../theme/rf-color/palettes.css', import.meta.url), 'utf8')
const mono = fs.readFileSync(new URL('../../theme/rf-monochrome/base.css', import.meta.url), 'utf8')
const notes = fs.readFileSync(new URL('../../theme/line-notes.css', import.meta.url), 'utf8')
const stroke = /--_note-stroke:\s*color-mix\(in srgb, currentColor ([\d.]+)%, transparent\)/.exec(notes)
assert.ok(stroke, 'expected a translucent sRGB stroke for line notes')
const strokeAlpha = Number(stroke[1]) / 100
assert.ok(strokeAlpha > 0 && strokeAlpha <= 1)
const numberMix = /--rf-line-emphasis-number-bg, color-mix\(in srgb, var\(--rf-code-fg\) ([\d.]+)%, var\(--rf-line-emphasis-bg\)/.exec(css)
assert.ok(numberMix, 'expected a number column fill')
const lift = /--_lift: white var\(--rf-line-emphasis-lift, ([\d.]+)%\)/.exec(css)
assert.ok(lift, 'expected a foreground adjustment for dark code fills')
const liftAlpha = Number(lift[1]) / 100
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
assert.equal(light['rf-samp-color-scheme'], 'dark')
assert.equal(dark['rf-samp-color-scheme'], 'light')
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
  // sRGBtoY expects encoded 8-bit channels, not the linear OKLab conversion.
  const rgb = channels.map(x => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)))
  return { lab: [l, a, b], rgb }
}

// Read the small set of light-dark() declarations on the Markdown container.
const paletteRules = {}
for (const [, selector, body] of (palettes + css + mono).matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
  const vars = declarations(body)
  if (!Object.values(vars).some(v => v.startsWith('light-dark('))) continue
  const key = vars['rf-monochrome-muted'] ? 'monochrome'
    : selector.includes('[data-rf-palette]') ? 'shared'
    : selector.match(/data-rf-(?:palette|background)="(\w+)"/)?.[1]
  assert.ok(key, `unexpected palette rule ${selector}`)
  paletteRules[key] = vars
}
for (const key of ['shared', ...paletteNames, 'monochrome', 'gray', 'plain']) assert.ok(paletteRules[key], key)

const distinctPairs = [
  ['keyword', 'variable'], ['keyword', 'title'], ['keyword', 'type'], ['keyword', 'number'],
  ['string', 'number'], ['string', 'attribute'], ['string', 'tag'],
  ['type', 'title'], ['number', 'type'],
  ['title', 'variable'], ['type', 'variable'], ['string', 'variable'],
]

function checkSurface(scheme, root, samp, palette, background) {
  const label = [palette, background, scheme, samp ? 'samp' : 'code'].join(' ')
  const polarity = root[samp ? 'rf-samp-color-scheme' : 'rf-code-color-scheme'] === 'dark' ? -1 : 1
  const vars = { ...root }
  const override = {
    ...(palette !== 'monochrome' && paletteRules.shared),
    ...paletteRules[palette],
    ...paletteRules[background],
  }
  for (const [name, value] of Object.entries(override)) {
    const pair = /^light-dark\((oklch\([^)]+\)), (oklch\([^)]+\))\)$/.exec(value)
    vars[name] = pair ? pair[polarity > 0 ? 1 : 2] : value
  }
  const color = name => {
    let value = (samp && terminal[name]) || vars[name]
    // Terminal aliases target the inherited wrapper values, not another pre alias.
    const seen = new Set()
    while (value?.startsWith('var(')) {
      assert.ok(!seen.has(value), `${label} cyclic color ${value}`)
      seen.add(value)
      value = vars[/^var\(--([\w-]+)\)$/.exec(value)[1]]
    }
    return parseColor(value)
  }
  const { rgb: base, lab: [baseL] } = color('rf-code-bg')
  const { rgb: fill, lab: [fillL, fillA, fillB] } = color('rf-line-emphasis-bg')
  // A legible foreground alone can still leave the fill lost on dark gray.
  if (polarity < 0) {
    assert.ok(fillL - baseL >= 0.035 - 1e-7, label + ' expected at least 3.5 points of OKLCH lightness above the surface')
  }
  const chroma = Math.hypot(fillA, fillB)
  if (palette === 'monochrome') {
    assert.equal(chroma, 0, label + ' neutral emphasis')
  } else {
    const [, a, b] = color('rf-syntax-keyword').lab
    // The pale fill follows the keyword hue, including amber on light paper.
    assert.ok(chroma > 0 && chroma < 0.04 && (a * fillA + b * fillB) > 0.8 * Math.hypot(a, b) * chroma,
      label + ' expected a light tint in the keyword family')
  }
  const check = (name, rgb, minimum = 75, paper = base) => {
    const lc = APCAcontrast(sRGBtoY(rgb), sRGBtoY(paper))
    assert.ok(polarity * lc >= minimum, `${label} ${name} Lc ${lc.toFixed(2)} outside target (magnitude >= ${minimum}, polarity ${polarity})`)
    return lc
  }

  const onCode = (name, rgb, minimum) => {
    const ink = polarity < 0 ? alphaBlend([255, 255, 255, liftAlpha], rgb) : rgb
    check('emphasized ' + name, ink, minimum, fill)
    return check(name, rgb, minimum)
  }
  const foreground = color('rf-code-fg').rgb
  const text = onCode('text', foreground, 90)
  check('emphasized number', foreground, 75, alphaBlend([...foreground, Number(numberMix[1]) / 100], fill))
  if (palette === 'monochrome') {
    if (!samp) {
      const comment = onCode('muted comment', color('rf-monochrome-muted').rgb)
      console.log(`${label} · text Lc ${text.toFixed(1)} · muted comment Lc ${comment.toFixed(1)}`)
    }
    return
  }
  const syntax = roles.map(role => onCode(role, color('rf-syntax-' + role).rgb))
  const weakest = syntax.reduce((a, b) => Math.abs(a) < Math.abs(b) ? a : b)
  const counter = check('line number', color(samp ? 'line-number-color' : 'rf-line-number-fg').rgb)
  const note = check('side note', color(samp ? 'rf-samp-muted' : 'rf-line-note-fg').rgb)
  const ink = color(samp ? 'rf-samp-prompt' : 'rf-accent').rgb
  check('note marker', ink)
  // The 1px leader and bracket use the marker color over the code surface.
  const leader = check('leader', alphaBlend([...ink, strokeAlpha], base), 45)
  check('leader over emphasis', alphaBlend([...ink, strokeAlpha], fill), 45, fill)

  // Design guard for pairs that used to look nearly identical, not an accessibility metric.
  for (const [x, y] of distinctPairs) {
    const a = color('rf-syntax-' + x).lab
    const b = color('rf-syntax-' + y).lab
    const distance = Math.hypot(...a.map((v, i) => v - b[i]))
    // Keep light amber and vermilion separate from adjacent numeric literals.
    const warmPair = polarity > 0 && x === 'keyword' && y === 'number'
    assert.ok(distance >= (warmPair ? 0.10 : 0.06), `${label} ${x}/${y} too similar in OKLab`)
  }
  if (!samp) console.log(`${label} · text Lc ${text.toFixed(1)} · weakest syntax Lc ${weakest.toFixed(1)}` +
    ` · line number Lc ${counter.toFixed(1)} · note Lc ${note.toFixed(1)} · leader Lc ${leader.toFixed(1)}`)
}

console.log('===========================================================')
console.log('rf-color-theme-contrast')
for (const [scheme, vars] of Object.entries({ light, dark: { ...light, ...dark } })) {
  for (const value of Object.values(vars)) if (value.startsWith('oklch(')) parseColor(value)
  for (const palette of [...paletteNames, 'monochrome']) {
    for (const background of ['standard', 'gray', 'plain']) {
      checkSurface(scheme, vars, false, palette, background)
      checkSurface(scheme, vars, true, palette, background)
    }
  }
}
console.log('Test: rf-color-theme-contrast >>>')
