import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const baseCssPath = path.join(__dirname, '../../theme/_shared/rf-core.css')
const css = fs.readFileSync(baseCssPath, 'utf8')

const syntaxRoles = [
  'keyword',
  'string',
  'number',
  'comment',
  'type',
  'title',
  'variable',
  'literal',
  'tag',
  'attribute',
  'punctuation',
  'meta',
]

const declarationReg = /(--rf-[\w-]+)\s*:\s*(oklch\([^;]+\))/g

const parseDeclarations = (source) => {
  const vars = {}
  declarationReg.lastIndex = 0
  let match
  while ((match = declarationReg.exec(source)) !== null) {
    vars[match[1]] = match[2]
  }
  return vars
}

const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}\s*@media/)
const darkMatch = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([\s\S]*?)\}\s*\}/)
assert.ok(rootMatch, 'light :root block should be found')
assert.ok(darkMatch, 'dark :root block should be found')

const lightVars = parseDeclarations(rootMatch[1])
const darkVars = { ...lightVars, ...parseDeclarations(darkMatch[1]) }

const parseOklch = (value) => {
  const match = String(value || '').match(/^oklch\(\s*([0-9.]+)%\s+([0-9.]+)\s+([0-9.]+)\s*\)$/)
  assert.ok(match, `expected plain oklch() value, got ${value}`)
  return {
    l: Number(match[1]) / 100,
    c: Number(match[2]),
    h: Number(match[3]) * Math.PI / 180,
  }
}

const clamp01 = (value) => Math.max(0, Math.min(1, value))

const oklchToLinearSrgb = (value) => {
  const { l, c, h } = parseOklch(value)
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)

  const lPrime = l + 0.3963377774 * a + 0.2158037573 * b
  const mPrime = l - 0.1055613458 * a - 0.0638541728 * b
  const sPrime = l - 0.0894841775 * a - 1.2914855480 * b

  const long = lPrime ** 3
  const medium = mPrime ** 3
  const short = sPrime ** 3

  return {
    r: clamp01(+4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    g: clamp01(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    b: clamp01(-0.0041960863 * long - 0.7034186147 * medium + 1.7076147010 * short),
  }
}

const relativeLuminance = (value) => {
  const { r, g, b } = oklchToLinearSrgb(value)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrastRatio = (left, right) => {
  const a = relativeLuminance(left)
  const b = relativeLuminance(right)
  const hi = Math.max(a, b)
  const lo = Math.min(a, b)
  return (hi + 0.05) / (lo + 0.05)
}

const assertContrast = (label, vars, fgName, bgName, minimum) => {
  assert.ok(vars[fgName], `${label}: missing ${fgName}`)
  assert.ok(vars[bgName], `${label}: missing ${bgName}`)
  const ratio = contrastRatio(vars[fgName], vars[bgName])
  assert.ok(
    ratio >= minimum,
    `${label}: ${fgName} vs ${bgName} contrast ${ratio.toFixed(2)} is below ${minimum}`,
  )
  return ratio
}

const checkScheme = (label, vars) => {
  assertContrast(label, vars, '--rf-code-fg', '--rf-code-bg', 10)
  assertContrast(label, vars, '--rf-code-muted', '--rf-code-bg', 4.5)
  assertContrast(label, vars, '--rf-samp-fg', '--rf-samp-bg', 10)
  assertContrast(label, vars, '--rf-samp-muted', '--rf-samp-bg', 4.5)

  for (const role of syntaxRoles) {
    const min = role === 'comment' ? 3.5 : 4.5
    assertContrast(label, vars, `--rf-syntax-${role}`, '--rf-code-bg', min)
    assertContrast(label, vars, `--rf-samp-syntax-${role === 'meta' ? 'punctuation' : role}`, '--rf-samp-bg', min)
  }
}

checkScheme('light', lightVars)
checkScheme('dark', darkVars)

console.log('===========================================================')
console.log('rf-basic-theme-contrast')
console.log('Test: rf-basic-theme-contrast >>>')
