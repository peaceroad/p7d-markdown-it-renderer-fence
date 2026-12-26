const freezeScopeGroups = (groups) => Object.freeze(Object.fromEntries(
  Object.entries(groups).map(([key, scopes]) => [key, Object.freeze(scopes.slice())]),
))

// Newer Rust grammars moved these type names out of entity.name.type.
// Keep the broader storage.type scope for declarations such as let and struct.
const rustPrimitiveTypeScopes = Object.freeze(['storage.type.numeric.rust', 'storage.type.primitive.rust'])

const rendererFenceShikiThemeScopeGroups = freezeScopeGroups({
  comment: [
    'comment',
    'punctuation.definition.comment',
    'string.comment',
  ],
  string: [
    'string',
    'constant.other.symbol',
    'constant.other.key',
  ],
  number: [
    'constant.numeric',
    'constant.numeric.integer',
    'constant.numeric.float',
    'constant.other.color',
  ],
  literal: [
    'constant.language',
    'constant.character',
    'support.constant',
    'variable.language',
  ],
  keyword: [
    'keyword',
    'storage.modifier',
    'storage.type',
    'storage.type.function',
  ],
  punctuation: [
    // Keep this intentionally narrower than all of keyword.operator.
    // Some grammars classify word-like tokens under keyword.operator; mapping the
    // whole parent scope to punctuation can demote real keywords such as "new".
    'keyword.operator.accessor',
    'keyword.operator.arithmetic',
    'keyword.operator.assignment',
    'keyword.operator.bitwise',
    'keyword.operator.comparison',
    'keyword.operator.expression',
    'keyword.operator.logical',
    'keyword.operator.nullish',
    'keyword.operator.optional',
    'keyword.operator.spread',
    'keyword.operator.ternary',
    'punctuation',
    'meta.brace',
    'meta.delimiter',
  ],
  title: [
    'entity.name.function',
    'support.function',
  ],
  type: [
    'entity.name.class',
    'entity.name.type',
    ...rustPrimitiveTypeScopes,
    'entity.name.namespace',
    'support.class',
    'support.type',
    'support.type.primitive',
    'meta.type',
  ],
  variable: [
    'variable',
    'variable.other',
    'variable.parameter',
    'meta.object-literal.key',
  ],
  tag: [
    'entity.name.tag',
    'meta.tag',
  ],
  attribute: [
    'entity.other.attribute-name',
    'meta.attribute',
  ],
})

const rendererFenceShikiThemeRoleBuckets = Object.freeze({
  comment: 'comment',
  string: 'string',
  number: 'number',
  literal: 'literal',
  keyword: 'keyword',
  punctuation: 'punctuation',
  title: 'title-function',
  type: 'type',
  variable: 'variable',
  tag: 'tag',
  attribute: 'attribute',
})

const rendererFenceShikiThemeRoleScores = Object.freeze({
  comment: 210,
  attribute: 200,
  tag: 198,
  keyword: 194,
  type: 188,
  number: 186,
  literal: 184,
  string: 182,
  title: 172,
  variable: 156,
  punctuation: 140,
})

const shikiThemeRolePatternEntries = Object.freeze(
  Object.entries(rendererFenceShikiThemeScopeGroups).flatMap(([role, patterns]) => {
    const bucket = rendererFenceShikiThemeRoleBuckets[role] || role
    const score = rendererFenceShikiThemeRoleScores[role] || 0
    return patterns.map((pattern) => Object.freeze({
      bucket,
      pattern,
      patternLength: pattern.length,
      score,
    }))
  }),
)

const shikiThemeRoleNoHit = Object.freeze({
  bucket: '',
  patternLength: -1,
  score: -1,
})

const shikiThemeRoleSingleCache = new Map()

const resolveRendererFenceShikiThemeRoleSingle = (scope) => {
  const s = String(scope || '')
  if (!s) return shikiThemeRoleNoHit
  const cached = shikiThemeRoleSingleCache.get(s)
  if (cached) return cached

  let best = shikiThemeRoleNoHit
  for (let i = 0; i < shikiThemeRolePatternEntries.length; i++) {
    const entry = shikiThemeRolePatternEntries[i]
    if (!s.includes(entry.pattern)) continue
    if (
      entry.score > best.score ||
      (entry.score === best.score && entry.patternLength > best.patternLength)
    ) {
      best = entry
    }
  }
  if (shikiThemeRoleSingleCache.size >= 8192) shikiThemeRoleSingleCache.clear()
  shikiThemeRoleSingleCache.set(s, best)
  return best
}

const resolveRendererFenceShikiThemeRoleBucket = (lowerScopeCandidates) => {
  if (!Array.isArray(lowerScopeCandidates) || lowerScopeCandidates.length === 0) return null
  let bestBucket = null
  let bestScore = -1
  let bestPatternLength = -1
  for (let i = 0; i < lowerScopeCandidates.length; i++) {
    const hit = resolveRendererFenceShikiThemeRoleSingle(lowerScopeCandidates[i])
    if (!hit.bucket) continue
    if (
      hit.score > bestScore ||
      (hit.score === bestScore && hit.patternLength > bestPatternLength)
    ) {
      bestBucket = hit.bucket
      bestScore = hit.score
      bestPatternLength = hit.patternLength
    }
  }
  return bestBucket
}

export {
  rustPrimitiveTypeScopes,
  rendererFenceShikiThemeScopeGroups,
  resolveRendererFenceShikiThemeRoleBucket,
}
