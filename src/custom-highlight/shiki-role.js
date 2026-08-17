import {
  applyRoleV4Rules,
  applyShikiRoleLegacyPostRules,
} from './shiki-role-rules.js'
import { resolveRendererFenceShikiThemeRoleBucket } from './shiki-theme-role.js'

const shikiRoleBucketScore = {
  comment: 210,
  'meta-shebang': 206,
  'tag-delimiter': 202,
  attribute: 200,
  tag: 198,
  keyword: 194,
  'type-primitive': 192,
  'type-name': 190,
  type: 188,
  number: 186,
  literal: 184,
  string: 182,
  'string-unquoted': 180,
  namespace: 176,
  'title-function-builtin': 174,
  'title-function': 172,
  'title-class': 170,
  'variable-this': 168,
  'variable-const': 166,
  'variable-member': 164,
  'variable-parameter': 162,
  'variable-property': 160,
  'variable-plain': 158,
  variable: 156,
  punctuation: 140,
  meta: 70,
  text: 10,
}

const shikiGlobalLiteralTokenSet = new Set(['true', 'false', 'null', 'undefined', 'nan', 'inf', 'none', 'nil'])
const shikiShellKeywordTokenSet = new Set(['case', 'coproc', 'do', 'done', 'elif', 'else', 'esac', 'export', 'fi', 'for', 'function', 'if', 'in', 'local', 'readonly', 'select', 'then', 'time', 'typeset', 'until', 'while'])
const shikiHclKeywordTokenSet = new Set(['terraform', 'resource', 'data', 'module', 'provider', 'variable', 'output', 'locals', 'backend', 'dynamic', 'for_each', 'count', 'provisioner', 'connection', 'if', 'for', 'in'])

const shikiLangKeywordTokens = {
  javascript: new Set(['await', 'async', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield']),
  typescript: new Set(['abstract', 'as', 'asserts', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'declare', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'finally', 'for', 'from', 'function', 'if', 'implements', 'import', 'in', 'infer', 'instanceof', 'interface', 'is', 'keyof', 'let', 'namespace', 'new', 'of', 'override', 'private', 'protected', 'public', 'readonly', 'return', 'satisfies', 'static', 'super', 'switch', 'this', 'throw', 'try', 'type', 'typeof', 'var', 'void', 'while', 'with', 'yield']),
  python: new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']),
  bash: shikiShellKeywordTokenSet,
  shellscript: shikiShellKeywordTokenSet,
  sql: new Set(['all', 'alter', 'and', 'as', 'asc', 'between', 'by', 'create', 'delete', 'desc', 'distinct', 'drop', 'from', 'group', 'having', 'in', 'inner', 'insert', 'into', 'join', 'left', 'limit', 'not', 'null', 'offset', 'on', 'or', 'order', 'order by', 'outer', 'right', 'select', 'set', 'table', 'union', 'update', 'values', 'where', 'with']),
  go: new Set(['break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type', 'var']),
  rust: new Set(['as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while']),
  java: new Set(['abstract', 'assert', 'break', 'case', 'catch', 'class', 'continue', 'default', 'do', 'else', 'enum', 'extends', 'final', 'finally', 'for', 'if', 'implements', 'import', 'instanceof', 'interface', 'native', 'new', 'package', 'private', 'protected', 'public', 'return', 'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'volatile', 'while']),
  ruby: new Set(['alias', 'and', 'begin', 'break', 'case', 'class', 'def', 'defined?', 'do', 'else', 'elsif', 'end', 'ensure', 'for', 'if', 'in', 'module', 'next', 'not', 'or', 'redo', 'rescue', 'retry', 'return', 'self', 'super', 'then', 'undef', 'unless', 'until', 'when', 'while', 'yield']),
  c: new Set(['auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum', 'extern', 'for', 'goto', 'if', 'inline', 'register', 'restrict', 'return', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'volatile', 'while']),
  cpp: new Set(['alignas', 'alignof', 'auto', 'break', 'case', 'catch', 'class', 'const', 'consteval', 'constexpr', 'constinit', 'continue', 'decltype', 'default', 'delete', 'do', 'else', 'enum', 'explicit', 'export', 'extern', 'final', 'for', 'friend', 'goto', 'if', 'inline', 'mutable', 'namespace', 'new', 'noexcept', 'operator', 'override', 'private', 'protected', 'public', 'return', 'sizeof', 'static', 'struct', 'switch', 'template', 'this', 'throw', 'try', 'typedef', 'typename', 'union', 'using', 'virtual', 'volatile', 'while']),
  csharp: new Set(['abstract', 'as', 'async', 'await', 'base', 'break', 'case', 'catch', 'checked', 'class', 'const', 'continue', 'default', 'delegate', 'do', 'else', 'enum', 'event', 'explicit', 'extern', 'finally', 'fixed', 'for', 'foreach', 'goto', 'if', 'implicit', 'in', 'interface', 'internal', 'is', 'lock', 'namespace', 'new', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'record', 'ref', 'return', 'sealed', 'sizeof', 'stackalloc', 'static', 'struct', 'switch', 'this', 'throw', 'try', 'typeof', 'unchecked', 'unsafe', 'using', 'virtual', 'volatile', 'while', 'var']),
  php: new Set(['abstract', 'and', 'array', 'as', 'break', 'callable', 'case', 'catch', 'class', 'clone', 'const', 'continue', 'declare', 'default', 'do', 'echo', 'else', 'elseif', 'enddeclare', 'endfor', 'endforeach', 'endif', 'endswitch', 'endwhile', 'extends', 'final', 'finally', 'fn', 'for', 'foreach', 'function', 'global', 'goto', 'if', 'implements', 'include', 'include_once', 'instanceof', 'interface', 'match', 'namespace', 'new', 'or', 'print', 'private', 'protected', 'public', 'readonly', 'require', 'require_once', 'return', 'static', 'switch', 'throw', 'trait', 'try', 'use', 'while', 'xor', 'yield']),
  hcl: shikiHclKeywordTokenSet,
  terraform: shikiHclKeywordTokenSet,
  css: new Set(['from', 'to']),
}

const shikiNumberTokenReg = /^(?:0[xob][0-9a-f_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:e[+-]?\d+)?)$/i
const shikiPunctuationTokenReg = /^[()[\]{}<>.,;:!?~`'"@#$%^&*+=|/\\-]+$/
const shikiSimpleIdentifierReg = /^[A-Za-z_$][\w$]*$/
const shikiScopeLangReg = /(?:^|\.)(?:source|text)\.([A-Za-z0-9_#+-]+)/g
const shikiRoleLangSanitizeReg = /[^a-z0-9#+-]+/g
const hyphenMultiReg = /-+/g
const shikiScopeRoleCache = new Map()

const normalizeShikiRoleLangKey = (lang) => {
  let key = String(lang || '').trim().toLowerCase()
  if (!key) return ''
  if (key.startsWith('language-')) key = key.slice('language-'.length)
  key = key.replace(/\s+/g, '-').replace(/[./]+/g, '-').replace(/_+/g, '-')
  key = key.replace(shikiRoleLangSanitizeReg, '')
  key = key.replace(hyphenMultiReg, '-').replace(/^-+|-+$/g, '')
  return key
}

const normalizeShikiRoleLangAliasMap = (input) => {
  if (!input || typeof input !== 'object') return null
  const map = {}
  for (const key of Object.keys(input)) {
    const from = normalizeShikiRoleLangKey(key)
    const to = normalizeShikiRoleLangKey(input[key])
    if (!from || !to) continue
    map[from] = to
  }
  return Object.keys(map).length ? map : null
}

const getShikiRawScopeName = (tok) => {
  if (Array.isArray(tok.scopes) && tok.scopes.length > 0) return tok.scopes[tok.scopes.length - 1]
  if (typeof tok.scope === 'string' && tok.scope) return tok.scope
  if (Array.isArray(tok.explanation) && tok.explanation.length > 0) {
    for (let i = tok.explanation.length - 1; i >= 0; i--) {
      const exp = tok.explanation[i]
      if (!exp || !Array.isArray(exp.scopes) || exp.scopes.length === 0) continue
      for (let j = exp.scopes.length - 1; j >= 0; j--) {
        const scope = exp.scopes[j]
        if (typeof scope === 'string' && scope) return scope
        if (scope && typeof scope === 'object' && typeof scope.scopeName === 'string' && scope.scopeName) {
          return scope.scopeName
        }
      }
    }
  }
  return null
}

const extractShikiRoleLangCandidatesFromScope = (scope) => {
  const out = []
  const text = String(scope || '')
  if (!text) return out
  shikiScopeLangReg.lastIndex = 0
  let m
  while ((m = shikiScopeLangReg.exec(text)) !== null) {
    const raw = m[1]
    if (raw) out.push(raw)
  }
  return out
}

const getShikiScopeCandidates = (tok, rawScope) => {
  const out = []
  const seen = new Set()
  const push = (scope) => {
    if (typeof scope !== 'string' || !scope || seen.has(scope)) return
    seen.add(scope)
    out.push(scope)
  }
  push(rawScope)
  if (Array.isArray(tok.scopes)) {
    for (let i = tok.scopes.length - 1; i >= 0; i--) push(tok.scopes[i])
  }
  if (typeof tok.scope === 'string' && tok.scope) push(tok.scope)
  if (Array.isArray(tok.explanation)) {
    for (let i = 0; i < tok.explanation.length; i++) {
      const exp = tok.explanation[i]
      if (!exp || !Array.isArray(exp.scopes)) continue
      for (let j = exp.scopes.length - 1; j >= 0; j--) {
        const scope = exp.scopes[j]
        if (typeof scope === 'string' && scope) push(scope)
        else if (scope && typeof scope.scopeName === 'string' && scope.scopeName) push(scope.scopeName)
      }
    }
  }
  return out
}

const toLowerScopeCandidates = (scopeCandidates) => {
  if (!Array.isArray(scopeCandidates)) return []
  const out = new Array(scopeCandidates.length)
  for (let i = 0; i < scopeCandidates.length; i++) out[i] = String(scopeCandidates[i] || '').toLowerCase()
  return out
}

const hasAnyScopePattern = (lowerScopeCandidates, patterns) => {
  if (!Array.isArray(lowerScopeCandidates) || lowerScopeCandidates.length === 0 || !Array.isArray(patterns) || patterns.length === 0) return false
  for (let i = 0; i < lowerScopeCandidates.length; i++) {
    const s = lowerScopeCandidates[i]
    if (!s) continue
    for (let j = 0; j < patterns.length; j++) {
      if (s.includes(patterns[j])) return true
    }
  }
  return false
}

const createScopePatternMatcher = (lowerScopeCandidates) => {
  const cache = new Map()
  return (patterns) => {
    if (!Array.isArray(patterns) || patterns.length === 0) return false
    const key = patterns.length === 1 ? patterns[0] : patterns.join('\u0001')
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    const hit = hasAnyScopePattern(lowerScopeCandidates, patterns)
    cache.set(key, hit)
    return hit
  }
}

const classifyShikiScopeRoleSingle = (scope) => {
  const s = String(scope || '').toLowerCase()
  if (!s) return 'text'
  const cached = shikiScopeRoleCache.get(s)
  if (cached) return cached
  let bucket = 'text'
  if (s.includes('comment')) bucket = 'comment'
  else if (s.includes('meta.shebang')) bucket = 'meta-shebang'
  else if (s.includes('punctuation.definition.tag.begin') || s.includes('punctuation.definition.tag.end') || s.includes('punctuation.separator.key-value.html')) bucket = 'tag-delimiter'
  else if (s.includes('entity.other.attribute-name') || s.includes('attribute-name')) bucket = 'attribute'
  else if (s.includes('entity.name.tag')) bucket = 'tag'
  else if (s.includes('string.unquoted')) bucket = 'string-unquoted'
  else if (s.includes('regexp') || s.includes('regex') || s.includes('string') || s.includes('punctuation.definition.string')) bucket = 'string'
  else if (s.includes('constant.other.color')) bucket = 'number'
  else if (s.includes('constant.numeric') || s.includes('number')) bucket = 'number'
  else if (s.includes('constant.language') || s.includes('boolean') || s.includes('null') || s.includes('undefined') || s.includes('none')) bucket = 'literal'
  else if (s.includes('entity.name.scope-resolution') || s.includes('entity.name.namespace')) bucket = 'namespace'
  else if (s.includes('storage.type.function.arrow') || s.includes('keyword.operator')) bucket = 'keyword'
  else if (s.includes('variable.language.this')) bucket = 'variable-this'
  else if (s.includes('constant.other.php') || s.includes('variable.other.constant') || s.includes('variable.other.enummember')) bucket = 'variable-const'
  else if (s.includes('variable.object.property') || s.includes('variable.other.property') || s.includes('variable.other.member') || s.includes('variable.object.c') || s.includes('variable.ruby')) bucket = 'variable-member'
  else if (s.includes('variable.parameter') || s.includes('entity.name.variable.parameter')) bucket = 'variable-parameter'
  else if (s.includes('entity.name.variable.local') || s.includes('variable.other.readwrite') || s.includes('variable.other.normal') || s.includes('variable.other.php') || (s.includes('variable.other.') && !s.includes('variable.other.property') && !s.includes('variable.other.member'))) bucket = 'variable-plain'
  else if (s.includes('support.function.builtin') || s.includes('support.function.kernel') || s.includes('support.function.construct')) bucket = 'title-function-builtin'
  else if (s.includes('entity.name.function.macro')) bucket = 'title-function'
  else if (s.includes('meta.function') && !s.includes('entity.name.function') && !s.includes('support.function')) bucket = 'meta'
  else if (s.includes('entity.name.function') || s.includes('support.function')) bucket = 'title-function'
  else if (s.includes('entity.name.class') || s.includes('entity.name.type.class')) bucket = 'title-class'
  else if (s.includes('storage.type.built-in.primitive')) bucket = 'type-primitive'
  else if (s.includes('entity.name.type.namespace') || s.includes('entity.name.type') || s.includes('support.class')) bucket = 'type-name'
  else if (s.includes('support.type')) bucket = 'type'
  else if (s.includes('storage') || s.includes('keyword') || s.includes('operator') || s.includes('control') || s.includes('modifier')) bucket = 'keyword'
  else if (s.includes('variable')) bucket = 'variable'
  else if (s.includes('punctuation')) bucket = 'punctuation'
  else if (s.includes('meta')) bucket = 'meta'
  if (shikiScopeRoleCache.size >= 8192) shikiScopeRoleCache.clear()
  shikiScopeRoleCache.set(s, bucket)
  return bucket
}

const hasJsonYamlPropertyNameScope = (lowerScopeCandidates) => {
  if (!Array.isArray(lowerScopeCandidates)) return false
  for (let i = 0; i < lowerScopeCandidates.length; i++) {
    const s = lowerScopeCandidates[i]
    if (!s.includes('property-name') && !s.includes('dictionary-key')) continue
    if (s.includes('.json') || s.includes('-json') || s.includes('.yaml') || s.includes('-yaml')) return true
  }
  return false
}

const classifyShikiHclRoleBucket = (lowerScopeCandidates, hasAnyPattern) => {
  const hasAny = (typeof hasAnyPattern === 'function') ? hasAnyPattern : (patterns) => hasAnyScopePattern(lowerScopeCandidates, patterns)
  if (!Array.isArray(lowerScopeCandidates) || lowerScopeCandidates.length === 0) return null
  if (hasAny(['entity.name.type.hcl', 'entity-name-type-hcl'])) return 'title-class'
  if (hasAny(['variable.other.enummember.hcl', 'variable-other-enummember-hcl'])) return 'variable-const'
  if (hasAny(['variable.declaration.hcl', 'variable-declaration-hcl'])) return 'variable-parameter'
  if (hasAny(['variable.other.readwrite.hcl', 'variable-other-readwrite-hcl'])) return 'variable-plain'
  if (hasAny(['storage-type-hcl', 'keyword-operator-assignment-hcl'])) return 'keyword'
  if (hasAny(['constant-numeric', 'number'])) return 'number'
  if (hasAny(['string'])) return 'string'
  if (hasAny(['punctuation'])) return 'punctuation'
  if (hasAny(['meta-block-hcl'])) return 'text'
  return null
}

const resolveShikiRoleLang = (lang, scopeCandidates, tok, opt) => {
  const queue = []
  const seen = new Set()
  const customAliasMap = opt && opt.shikiRoleLangAliases
  const shikiInternalAliasMap = opt && opt._shikiInternalLangAliasMap
  const resolveAlias = (key) => {
    if (customAliasMap && customAliasMap[key]) return customAliasMap[key]
    if (shikiInternalAliasMap && shikiInternalAliasMap[key]) return shikiInternalAliasMap[key]
    return ''
  }
  const pushCandidate = (value) => {
    const key = normalizeShikiRoleLangKey(value)
    if (!key || seen.has(key)) return
    seen.add(key)
    queue.push(key)
  }
  if (opt && typeof opt.shikiRoleLangResolver === 'function') {
    try {
      const resolved = opt.shikiRoleLangResolver(lang, scopeCandidates, tok)
      if (resolved != null && resolved !== '') pushCandidate(resolved)
    } catch (e) {}
  }
  pushCandidate(lang)
  if (Array.isArray(scopeCandidates)) {
    for (let i = 0; i < scopeCandidates.length; i++) {
      const candidates = extractShikiRoleLangCandidatesFromScope(scopeCandidates[i])
      for (let j = 0; j < candidates.length; j++) pushCandidate(candidates[j])
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const key = queue[i]
    if (shikiLangKeywordTokens[key]) return key
    const aliased = resolveAlias(key)
    if (aliased) {
      if (shikiLangKeywordTokens[aliased]) return aliased
      pushCandidate(aliased)
    }
    const compact = key.replace(/-/g, '')
    if (shikiLangKeywordTokens[compact]) return compact
    const compactAliased = resolveAlias(compact)
    if (compactAliased) {
      if (shikiLangKeywordTokens[compactAliased]) return compactAliased
      pushCandidate(compactAliased)
    }
    const parts = key.split('-')
    for (let n = parts.length - 1; n >= 1; n--) {
      const head = parts.slice(0, n).join('-')
      if (shikiLangKeywordTokens[head]) return head
      const headAliased = resolveAlias(head)
      if (headAliased) {
        if (shikiLangKeywordTokens[headAliased]) return headAliased
        pushCandidate(headAliased)
      }
    }
  }
  return ''
}

const classifyShikiRoleByToken = (content, langKey, trimmedValue, lowerValue, punctuationValue) => {
  const text = String(content || '')
  const trimmed = typeof trimmedValue === 'string' ? trimmedValue : text.trim()
  if (!trimmed) return 'text'
  const rawLower = typeof lowerValue === 'string' ? lowerValue : trimmed.toLowerCase()
  const lower = rawLower.replace(/\s+/g, ' ')
  if (lower.startsWith('#!')) return 'meta'
  if (langKey !== 'sql' && shikiGlobalLiteralTokenSet.has(lower)) return 'literal'
  if (shikiNumberTokenReg.test(lower)) return 'number'
  const set = shikiLangKeywordTokens[langKey]
  if (set && set.has(lower)) return 'keyword'
  if (langKey === 'css' && lower.startsWith('@')) return 'keyword'
  const isPunctuation = typeof punctuationValue === 'boolean'
    ? punctuationValue
    : shikiPunctuationTokenReg.test(trimmed)
  if (isPunctuation) return 'punctuation'
  return null
}

const buildShikiRoleContext = (rawScope, tok, lang, opt, preResolvedLangKey = '', tokenContentArg, tokenTrimArg, tokenLowerArg) => {
  const token = (tok && typeof tok === 'object') ? tok : {}
  const tokenContent = (typeof tokenContentArg === 'string') ? tokenContentArg : String(token.content || '')
  const tokenTrim = (typeof tokenTrimArg === 'string') ? tokenTrimArg : tokenContent.trim()
  const tokenLower = (typeof tokenLowerArg === 'string') ? tokenLowerArg : tokenTrim.toLowerCase()
  const scopeCandidates = getShikiScopeCandidates(token, rawScope)
  const langKey = preResolvedLangKey || resolveShikiRoleLang(lang, scopeCandidates, token, opt)
  const lowerScopeCandidates = toLowerScopeCandidates(scopeCandidates)
  const hasAnyScopePatternCached = createScopePatternMatcher(lowerScopeCandidates)
  const isIdentifier = shikiSimpleIdentifierReg.test(tokenTrim)
  const isPunctuation = shikiPunctuationTokenReg.test(tokenTrim)
  const tokenBucket = classifyShikiRoleByToken(tokenContent, langKey, tokenTrim, tokenLower, isPunctuation)
  return {
    rawScope,
    token,
    lang: String(lang || ''),
    langKey,
    scopeCandidates,
    lowerScopeCandidates,
    tokenContent,
    tokenTrim,
    tokenLower,
    isIdentifier,
    isPunctuation,
    tokenBucket,
    hasAnyScopePattern: hasAnyScopePatternCached,
    hasScopePattern: (pattern) => hasAnyScopePatternCached([pattern]),
  }
}

const classifyShikiScopeRoleBaseFromContext = (context) => {
  if (!context || typeof context !== 'object') return 'text'
  let best = 'text'
  let bestScore = shikiRoleBucketScore.text
  const lowerScopeCandidates = Array.isArray(context.lowerScopeCandidates) ? context.lowerScopeCandidates : []
  const hasAnyPattern = (context && typeof context.hasAnyScopePattern === 'function')
    ? context.hasAnyScopePattern
    : (patterns) => hasAnyScopePattern(lowerScopeCandidates, patterns)
  const hasScope = (context && typeof context.hasScopePattern === 'function')
    ? context.hasScopePattern
    : (pattern) => hasAnyPattern([pattern])
  const langKey = String(context.langKey || '')
  if (langKey === 'hcl' || langKey === 'terraform') {
    const hclBucket = classifyShikiHclRoleBucket(lowerScopeCandidates, hasAnyPattern)
    if (hclBucket) return hclBucket
  }
  if (hasJsonYamlPropertyNameScope(lowerScopeCandidates)) return 'type'
  if (langKey === 'yaml' && hasScope('entity.name.tag.yaml')) return 'tag'
  for (let i = 0; i < lowerScopeCandidates.length; i++) {
    const bucket = classifyShikiScopeRoleSingle(lowerScopeCandidates[i])
    const score = shikiRoleBucketScore[bucket] || shikiRoleBucketScore.text
    if (score > bestScore) {
      best = bucket
      bestScore = score
    }
  }
  if (bestScore <= shikiRoleBucketScore.text) {
    const themeRoleBucket = resolveRendererFenceShikiThemeRoleBucket(lowerScopeCandidates)
    if (themeRoleBucket) {
      best = themeRoleBucket
      bestScore = shikiRoleBucketScore.text + 1
    }
  }
  const tokenBucket = context.tokenBucket
  if (tokenBucket) {
    const tokenScore = (shikiRoleBucketScore[tokenBucket] || shikiRoleBucketScore.text) + 1
    if (best !== 'string' && best !== 'string-unquoted' && tokenScore > bestScore) best = tokenBucket
  }
  return best
}

const resolveShikiRoleLangForFence = (lang, opt) => {
  return resolveShikiRoleLang(lang, null, null, opt)
}

const classifyShikiScopeRole = (rawScope, tok, lang, opt, preResolvedRoleLang = '') => {
  const token = (tok && typeof tok === 'object') ? tok : {}
  const tokenContent = String(token.content || '')
  const tokenTrim = tokenContent.trim()
  if (!tokenTrim) return 'text'
  const tokenLower = tokenTrim.toLowerCase()
  const context = buildShikiRoleContext(
    rawScope,
    token,
    lang,
    opt,
    preResolvedRoleLang,
    tokenContent,
    tokenTrim,
    tokenLower,
  )
  const baseBucket = classifyShikiScopeRoleBaseFromContext(context)
  const postBucket = applyShikiRoleLegacyPostRules(baseBucket, context)
  const finalBucket = applyRoleV4Rules(postBucket, context)
  return finalBucket || postBucket || baseBucket
}

export {
  classifyShikiScopeRole,
  getShikiRawScopeName,
  normalizeShikiRoleLangAliasMap,
  resolveShikiRoleLangForFence,
}
