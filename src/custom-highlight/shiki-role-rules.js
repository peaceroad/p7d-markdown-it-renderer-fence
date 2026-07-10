const shikiSimpleIdentifierReg = /^[A-Za-z_$][\w$]*$/
const shikiPunctuationTokenReg = /^[()[\]{}<>.,;:!?~`'"@#$%^&*+=|/\\-]+$/
const shikiFunctionLikeIdentifierReg = /^[A-Za-z_$][\w$]*[!?]?$/
const shikiShellOptionTokenReg = /^-[A-Za-z0-9][A-Za-z0-9-]*$/
const shikiShellTestOperatorSet = new Set(['-n', '-z', '-gt', '-lt', '-ge', '-le', '-eq', '-ne'])

const roleV4GlobalRules = [
  {
    id: 'string-delimiter-punctuation',
    priority: 2300,
    scopeIncludesAny: ['punctuation.definition.string'],
    tokenRegex: /^(?:\$?['"`]+|[<>])$/,
    setBucket: 'punctuation',
  },
  {
    id: 'string-interpolation-punctuation',
    priority: 2295,
    baseIn: ['string', 'string-unquoted'],
    scopeIncludesAny: [
      'punctuation.definition.interpolation',
      'punctuation.section.embedded',
      'punctuation.accessor',
    ],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'variable-prefix-punctuation',
    priority: 2292,
    scopeIncludesAny: ['punctuation.definition.variable'],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'generic-definition-punctuation',
    priority: 2291,
    scopeIncludesAny: ['punctuation.definition.'],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'generic-section-punctuation',
    priority: 2290,
    scopeIncludesAny: ['punctuation.section.'],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'object-literal-key-variable',
    priority: 2289,
    scopeIncludesAny: ['meta.object-literal.key'],
    tokenKind: 'identifier',
    setBucket: 'variable',
  },
  {
    id: 'symbolic-operator-punctuation',
    priority: 2280,
    scopeIncludesAny: [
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
    ],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'json-property-name-delimiter-punctuation',
    priority: 2270,
    scopeIncludesAny: ['punctuation.support.type.property-name'],
    tokenKind: 'punctuation',
    setBucket: 'punctuation',
  },
  {
    id: 'css-color-name-to-literal',
    priority: 2100,
    scopeIncludesAny: ['support.constant.color.w3c-standard-color-name.css'],
    setBucket: 'literal',
  },
  {
    id: 'rust-lifetime-to-type-name',
    priority: 2050,
    lang: ['rust'],
    scopeIncludesAny: ['entity.name.type.lifetime.rust'],
    setBucket: 'type-name',
  },
  {
    id: 'regex-alternative-operator-punctuation',
    priority: 2040,
    scopeIncludesAny: ['keyword.operator.or.regexp'],
    tokenEquals: ['|'],
    setBucket: 'punctuation',
  },
]

const roleV4LangRules = {
  sql: [
    {
      id: 'sql-plain-source-punctuation-text',
      priority: 2010,
      scopeIncludesAny: ['source.sql'],
      scopeExcludesAny: ['keyword.operator', 'punctuation.definition.string'],
      tokenKind: 'punctuation',
      setBucket: 'text',
    },
    {
      id: 'sql-window-function-title',
      priority: 2000,
      scopeIncludesAny: ['support.function.ranking.sql'],
      setBucket: 'title-function',
    },
    {
      id: 'sql-table-database-name-text',
      priority: 1980,
      scopeIncludesAny: ['constant.other.table-name.sql', 'constant.other.database-name.sql'],
      setBucket: 'text',
    },
  ],
  java: [
    {
      id: 'java-storage-modifier-keyword',
      priority: 2000,
      scopeIncludesAny: ['storage.modifier.java', 'storage.modifier.import.java'],
      tokenKind: 'identifier',
      setBucket: 'keyword',
    },
    {
      id: 'java-record-signature-neutral',
      priority: 1995,
      scopeIncludesAny: ['meta.record.identifier.java'],
      tokenRegex: /[(),]/,
      setBucket: 'text',
    },
    {
      id: 'java-package-separator-punctuation',
      priority: 1980,
      scopeIncludesAny: ['punctuation.separator.java'],
      setBucket: 'punctuation',
    },
    {
      id: 'java-generic-bracket-punctuation',
      priority: 1970,
      scopeIncludesAny: ['punctuation.bracket.angle.java'],
      setBucket: 'punctuation',
    },
    {
      id: 'java-record-keyword',
      priority: 1960,
      scopeIncludesAny: ['storage.modifier.java'],
      tokenKind: 'identifier',
      tokenEquals: ['record'],
      setBucket: 'keyword',
    },
    {
      id: 'java-record-type-name',
      priority: 1950,
      scopeIncludesAny: ['entity.name.type.record.java'],
      tokenKind: 'identifier',
      setBucket: 'type-name',
    },
    {
      id: 'java-primitive-keyword',
      priority: 1940,
      scopeIncludesAny: ['storage.type.primitive.java'],
      tokenKind: 'identifier',
      setBucket: 'keyword',
    },
  ],
  php: [
    {
      id: 'php-array-func-builtin',
      priority: 2000,
      scopeIncludesAny: ['support.function.array.php'],
      setBucket: 'title-function-builtin',
    },
    {
      id: 'php-file-and-declare-meta-text',
      priority: 1990,
      scopeIncludesAny: ['constant.other.php'],
      setBucket: 'text',
    },
    {
      id: 'php-core-const-literal',
      priority: 1980,
      scopeIncludesAny: ['support.constant.core.php'],
      setBucket: 'literal',
    },
    {
      id: 'php-enum-const-text',
      priority: 1970,
      scopeIncludesAny: ['constant.enum.php', 'constant.other.class.php'],
      setBucket: 'text',
    },
  ],
  ruby: [
    {
      id: 'ruby-entity-function-title',
      priority: 2000,
      scopeIncludesAny: ['entity.name.function.ruby'],
      setBucket: 'title-function',
    },
    {
      id: 'ruby-instance-variable-token',
      priority: 1990,
      scopeIncludesAny: ['variable.other.readwrite.instance.ruby', 'variable.other.block.ruby'],
      tokenKind: 'identifier',
      setBucket: 'variable',
    },
    {
      id: 'ruby-variable-separator-punctuation',
      priority: 1985,
      scopeIncludesAny: ['punctuation.separator.variable.ruby'],
      tokenKind: 'punctuation',
      setBucket: 'punctuation',
    },
    {
      id: 'ruby-variable-accent',
      priority: 1980,
      scopeIncludesAny: ['variable.ruby'],
      baseIn: ['variable-member'],
      tokenKind: 'identifier',
      setBucket: 'variable',
    },
  ],
  typescript: [
    {
      id: 'ts-support-property-blue',
      priority: 1950,
      scopeIncludesAny: ['support.variable.property.ts'],
      setBucket: 'variable-const',
    },
  ],
  javascript: [
    {
      id: 'js-support-class-blue',
      priority: 1960,
      scopeIncludesAny: ['support.class.'],
      setBucket: 'type',
    },
  ],
  go: [
    {
      id: 'go-storage-type-keyword',
      priority: 1960,
      scopeIncludesAny: ['storage.type.string.go', 'storage.type.boolean.go'],
      setBucket: 'keyword',
    },
    {
      id: 'go-format-placeholder-blue',
      priority: 1940,
      scopeIncludesAny: ['constant.other.placeholder.go'],
      setBucket: 'literal',
    },
  ],
  csharp: [
    {
      id: 'csharp-new-expression-punctuation',
      priority: 1970,
      scopeIncludesAny: ['keyword.operator.expression.new.cs', 'punctuation.parenthesis.open.cs'],
      tokenRegex: /^new\(?$/,
      setBucket: 'punctuation',
    },
    {
      id: 'csharp-keyword-type-keyword',
      priority: 1960,
      scopeIncludesAny: ['keyword.type.string.cs'],
      setBucket: 'keyword',
    },
    {
      id: 'csharp-record-parameter-name-text',
      priority: 1955,
      scopeIncludesAny: ['entity.name.variable.parameter.cs'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
    {
      id: 'csharp-plain-source-identifier-text',
      priority: 1950,
      baseIn: ['type-name', 'type', 'variable-plain'],
      scopeIncludesAny: ['source.cs'],
      scopeExcludesAny: ['entity.name.', 'support.', 'storage.', 'keyword.', 'variable.'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
  ],
  c: [
    {
      id: 'c-array-bracket-keyword',
      priority: 1960,
      scopeIncludesAny: ['storage.modifier.array.bracket.square.c', 'storage-modifier-array-bracket-square-c'],
      setBucket: 'keyword',
    },
    {
      id: 'c-array-bracket-token-keyword',
      priority: 1955,
      baseIn: ['type'],
      tokenEquals: ['[]'],
      setBucket: 'keyword',
    },
    {
      id: 'c-placeholder-blue',
      priority: 1950,
      scopeIncludesAny: ['constant.other.placeholder.c'],
      setBucket: 'string',
    },
    {
      id: 'c-plain-source-identifier-text',
      priority: 1940,
      baseIn: ['variable-plain'],
      scopeIncludesAny: ['source.c'],
      scopeExcludesAny: ['variable.', 'entity.name.', 'support.', 'storage.', 'keyword.', 'constant.'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
  ],
  cpp: [
    {
      id: 'cpp-plain-function-body-fragment-text',
      priority: 1985,
      scopeIncludesAny: ['meta.body.function.definition.cpp'],
      scopeExcludesAny: ['entity.name.', 'support.', 'storage.', 'keyword.', 'variable.', 'constant.', 'string.'],
      tokenRegex: /[A-Za-z_]/,
      setBucket: 'text',
    },
    {
      id: 'cpp-plain-function-body-identifier-text',
      priority: 1980,
      scopeIncludesAny: ['meta.body.function.definition.cpp'],
      scopeExcludesAny: ['entity.name.', 'support.', 'storage.', 'keyword.', 'variable.', 'constant.', 'string.'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
    {
      id: 'cpp-scope-resolution-name-text',
      priority: 1970,
      scopeIncludesAny: ['entity.name.scope-resolution.cpp', 'entity.name.scope-resolution.parameter.cpp'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
    {
      id: 'cpp-reference-modifier-keyword',
      priority: 1960,
      scopeIncludesAny: ['storage.modifier.reference.cpp'],
      setBucket: 'keyword',
    },
  ],
  python: [
    {
      id: 'python-fstring-period-punctuation',
      priority: 1920,
      scopeIncludesAny: ['meta.fstring.python', 'punctuation.separator.period.python'],
      tokenEquals: ['.'],
      setBucket: 'punctuation',
    },
    {
      id: 'python-meta-attribute',
      priority: 1910,
      scopeIncludesAny: ['meta.attribute.python'],
      tokenKind: 'identifier',
      setBucket: 'attribute',
    },
    {
      id: 'python-fstring-conversion-neutral',
      priority: 1900,
      baseIn: ['string'],
      scopeIncludesAny: ['meta.fstring.python'],
      tokenEquals: ['s', 'r', 'a'],
      setBucket: 'text',
    },
    {
      id: 'python-fstring-identifier-neutral',
      priority: 1890,
      baseIn: ['string'],
      scopeIncludesAny: ['meta.fstring.python'],
      tokenKind: 'identifier',
      setBucket: 'text',
    },
  ],
  css: [
    {
      id: 'css-function-title',
      priority: 1940,
      scopeIncludesAny: ['support.function.calc.css', 'support.function.gradient.css'],
      setBucket: 'title-function',
    },
    {
      id: 'css-property-value-literal',
      priority: 1930,
      scopeIncludesAny: ['support.constant.property-value.css'],
      setBucket: 'literal',
    },
  ],
}

const roleV4SortedGlobalRules = roleV4GlobalRules.slice().sort((a, b) => (b.priority || 0) - (a.priority || 0))
const roleV4SortedLangRules = new Map(
  Object.keys(roleV4LangRules).map((lang) => [
    lang,
    roleV4LangRules[lang].slice().sort((a, b) => (b.priority || 0) - (a.priority || 0)),
  ]),
)

const applyShikiRoleLegacyPostRules = (currentBucket, ctx, helper) => {
  const postHelper = helper && typeof helper === 'object' ? helper : (ctx || {})
  const hasAnyScopePattern = typeof postHelper.hasAnyScopePattern === 'function'
    ? postHelper.hasAnyScopePattern
    : () => false
  const hasScopePattern = typeof postHelper.hasScopePattern === 'function'
    ? postHelper.hasScopePattern
    : (pattern) => hasAnyScopePattern([pattern])
  const classifyToken = typeof postHelper.classifyToken === 'function'
    ? postHelper.classifyToken
    : null

  const bucket = String(currentBucket || 'text')
  const langKey = String(ctx && ctx.langKey || '')
  const lowerScopeCandidates = Array.isArray(ctx && ctx.lowerScopeCandidates) ? ctx.lowerScopeCandidates : []
  const tokenContent = String(ctx && ctx.tokenContent || '')
  const trimmed = String(ctx && ctx.tokenTrim || '')
  const tokenLower = (ctx && typeof ctx.tokenLower === 'string') ? ctx.tokenLower : trimmed.toLowerCase()
  const isIdentifier = (ctx && typeof ctx.isIdentifier === 'boolean')
    ? ctx.isIdentifier
    : shikiSimpleIdentifierReg.test(trimmed)
  const isPunctuation = (ctx && typeof ctx.isPunctuation === 'boolean')
    ? ctx.isPunctuation
    : shikiPunctuationTokenReg.test(trimmed)
  if (!trimmed) return 'text'

  if ((langKey === 'bash' || langKey === 'shellscript') && shikiShellOptionTokenReg.test(trimmed)) {
    return shikiShellTestOperatorSet.has(tokenLower) ? 'punctuation' : 'string'
  }
  if ((langKey === 'hcl' || langKey === 'terraform') && trimmed === '=') return 'keyword'
  if (bucket === 'comment' && trimmed.startsWith('#!')) return 'meta-shebang'
  if (bucket === 'string') {
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      hasAnyScopePattern(['entity.name.function.shell', 'entity.name.command.shell'])
    ) return 'title-function'
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      (
        hasAnyScopePattern(['variable.parameter.positional.shell', 'variable.language.special.shell']) ||
        shikiShellOptionTokenReg.test(trimmed) ||
        trimmed.startsWith('${') ||
        trimmed === '}'
      )
    ) return hasAnyScopePattern(['variable.parameter.positional.shell', 'variable.language.special.shell'])
      ? 'variable-plain'
      : 'string'
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      hasAnyScopePattern(['constant.other.option'])
    ) return shikiShellTestOperatorSet.has(tokenLower) ? 'punctuation' : 'string'
    if (langKey === 'python' && hasAnyScopePattern(['storage.type.string.python'])) return 'keyword'
    if (hasAnyScopePattern(['keyword.operator.string'])) return 'keyword'
    if (hasAnyScopePattern(['constant.character.escape', 'constant.character.format.placeholder'])) return 'literal'
    if (hasAnyScopePattern(['variable.other.', 'variable.ruby', 'meta.attribute.python'])) return 'variable-plain'
  }
  if (bucket === 'string-unquoted') {
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      hasAnyScopePattern(['entity.name.function.shell', 'entity.name.command.shell'])
    ) return 'title-function'
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      (
        hasAnyScopePattern(['variable.parameter.positional.shell', 'variable.language.special.shell']) ||
        shikiShellOptionTokenReg.test(trimmed) ||
        trimmed.startsWith('${') ||
        trimmed === '}'
      )
    ) return hasAnyScopePattern(['variable.parameter.positional.shell', 'variable.language.special.shell'])
      ? 'variable-plain'
      : 'string'
    if (
      (langKey === 'bash' || langKey === 'shellscript') &&
      hasAnyScopePattern(['constant.other.option'])
    ) return shikiShellTestOperatorSet.has(tokenLower) ? 'punctuation' : 'string'
    if (hasAnyScopePattern(['entity.name.tag.yaml'])) return 'tag'
    return 'string'
  }
  if (bucket === 'title-function') {
    if (hasAnyScopePattern(['support.function.builtin', 'support.function.kernel', 'support.function.construct'])) return 'title-function-builtin'
    if (hasAnyScopePattern(['storage.type.function.arrow', 'keyword.operator'])) return 'keyword'
    if (hasAnyScopePattern(['punctuation.section.function', 'punctuation.definition.arguments', 'meta.function-call.arguments'])) return 'punctuation'
    if (hasAnyScopePattern(['meta.function']) && !hasAnyScopePattern(['entity.name.function', 'support.function'])) return 'meta'
    if (hasAnyScopePattern(['punctuation.accessor'])) return 'text'
    if (!shikiFunctionLikeIdentifierReg.test(trimmed)) {
      if (isPunctuation) return 'punctuation'
      if (/[.\[\](){}:]/.test(trimmed)) return 'text'
    }
  }
  if (bucket === 'title-function-builtin' && hasAnyScopePattern(['entity.name.function.macro'])) return 'title-function'
  if (bucket === 'type' && langKey === 'csharp' && hasScopePattern('keyword.type.')) return 'keyword'
  if (bucket === 'type' && langKey === 'rust' && hasAnyScopePattern(['entity.name.type.numeric.rust'])) return 'type-name'
  if (bucket === 'type-name' && langKey === 'php' && hasScopePattern('support.class.php')) return 'type'
  if (bucket === 'type-name' && langKey === 'ruby' && hasScopePattern('support.class.ruby')) return 'type'
  if (bucket === 'meta') {
    if (trimmed.startsWith('#!') || hasAnyScopePattern(['meta.shebang'])) return 'meta-shebang'
    if (hasAnyScopePattern(['entity.name.scope-resolution', 'entity.name.namespace'])) return 'namespace'
    if (hasAnyScopePattern(['source.sql', 'source.python', 'source.ruby', 'source.rust'])) return 'text'
    if (hasAnyScopePattern(['punctuation.terminator.statement', 'punctuation.section.block', 'punctuation.brackets.curly', 'meta.body.function.definition'])) return 'punctuation'
  }
  if (bucket === 'variable') {
    if (
      hasAnyScopePattern(['meta.type.annotation']) &&
      isPunctuation
    ) return 'punctuation'
    if (hasAnyScopePattern(['variable.language.this'])) return 'variable-this'
    if (hasAnyScopePattern(['variable.other.constant', 'constant.other.php', 'variable.other.enummember'])) return 'variable-const'
    if (hasAnyScopePattern(['variable.object.property', 'variable.other.property', 'variable.other.member', 'variable.object.c', 'variable.ruby'])) return 'variable-member'
    if (!hasAnyScopePattern(['variable.', 'entity.name.variable']) && hasAnyScopePattern(['source.'])) return 'text'
    if (hasAnyScopePattern(['variable.other.readwrite', 'variable.other.normal', 'variable.other.php', 'entity.name.variable.local'])) return 'variable-plain'
  }
  if (bucket === 'variable-plain') {
    if (hasAnyScopePattern(['variable.other.constant', 'constant.other.php', 'variable.other.enummember'])) return 'variable-const'
    if (langKey === 'csharp' && hasAnyScopePattern(['entity.name.variable.local.cs'])) return 'text'
    if (hasAnyScopePattern(['source.sql', 'source.python', 'source.ruby'])) return 'text'
    if (!isIdentifier && hasAnyScopePattern(['punctuation.'])) return 'punctuation'
  }
  if (bucket === 'variable-member') {
    if (hasAnyScopePattern(['variable.object.property.ts', 'variable-object-property-ts', 'variable.object.property.js', 'variable-object-property-js'])) return 'variable-property'
    if (hasAnyScopePattern(['variable.object.c'])) return 'variable-parameter'
  }
  if (bucket === 'variable-parameter') {
    if (langKey === 'csharp' && hasAnyScopePattern(['entity.name.variable.parameter.cs'])) return 'type-name'
    if (hasAnyScopePattern(['variable.other.constant', 'constant.other.php', 'variable.other.enummember'])) return 'variable-const'
    if (hasAnyScopePattern(['variable.object.property', 'variable.other.property', 'variable.other.member', 'variable.object.c', 'variable.ruby'])) return 'variable-member'
    if (hasAnyScopePattern(['variable.other.readwrite.hcl', 'variable.other.normal.shell', 'meta.block.hcl'])) return 'variable-plain'
    if (hasAnyScopePattern(['storage.type.built-in.primitive', 'keyword.operator.type.annotation', 'keyword.operator.type'])) return 'keyword'
    if (hasAnyScopePattern(['entity.name.type', 'support.type'])) return 'type-name'
    if (!isIdentifier) return 'punctuation'
  }
  if (bucket === 'variable-property') {
    if (hasAnyScopePattern(['variable.object.property', 'variable.other.property'])) return 'variable-parameter'
  }
  if (bucket === 'keyword' && langKey === 'php' && hasAnyScopePattern(['support.function.construct.output.php'])) return 'title-function-builtin'
  if (bucket === 'keyword' && hasAnyScopePattern(['variable.language.this'])) return 'variable-this'
  if (bucket === 'literal' && langKey === 'sql') return 'text'
  if (bucket === 'text') {
    const tokenBucket = classifyToken
      ? classifyToken(tokenContent, langKey)
      : ((ctx && ctx.tokenBucket) || null)
    if (tokenBucket) return tokenBucket
    if (hasAnyScopePattern(['source.sql', 'source.python', 'source.ruby', 'text.html.basic'])) return 'text'
    if (isIdentifier) return 'variable-plain'
  }
  if (!isIdentifier && (bucket === 'text' || bucket === 'meta')) {
    const tokenBucket = classifyToken
      ? classifyToken(tokenContent, langKey)
      : ((ctx && ctx.tokenBucket) || null)
    if (tokenBucket) return tokenBucket
  }
  return bucket
}

const matchRoleV4Rule = (rule, currentBucket, ctx) => {
  const hasAnyScopePattern = (ctx && typeof ctx.hasAnyScopePattern === 'function')
    ? ctx.hasAnyScopePattern
    : (() => false)
  if (!rule) return false
  if (Array.isArray(rule.baseIn) && rule.baseIn.length > 0 && !rule.baseIn.includes(currentBucket)) return false
  if (Array.isArray(rule.lang) && rule.lang.length > 0 && !rule.lang.includes(ctx.langKey)) return false
  if (Array.isArray(rule.scopeIncludesAny) && rule.scopeIncludesAny.length > 0 && !hasAnyScopePattern(rule.scopeIncludesAny)) return false
  if (Array.isArray(rule.scopeExcludesAny) && rule.scopeExcludesAny.length > 0 && hasAnyScopePattern(rule.scopeExcludesAny)) return false
  if (Array.isArray(rule.tokenEquals) && rule.tokenEquals.length > 0 && !rule.tokenEquals.includes(ctx.tokenLower)) return false
  if (rule.tokenRegex instanceof RegExp && !rule.tokenRegex.test(ctx.tokenTrim)) return false
  if (rule.tokenKind === 'identifier' && !ctx.isIdentifier) return false
  if (rule.tokenKind === 'punctuation' && !ctx.isPunctuation) return false
  return true
}

const applyRuleSet = (currentBucket, rules, ctx) => {
  if (!Array.isArray(rules) || rules.length === 0) return currentBucket
  let next = currentBucket
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i]
    if (!matchRoleV4Rule(rule, next, ctx)) continue
    next = rule.setBucket || next
    if (rule.stop !== false) break
  }
  return next
}

const applyRoleV4Rules = (currentBucket, ctx) => {
  let next = applyRuleSet(currentBucket, roleV4SortedGlobalRules, ctx)
  const langRules = roleV4SortedLangRules.get(ctx.langKey)
  next = applyRuleSet(next, langRules, ctx)
  return next
}

export {
  applyRoleV4Rules,
  applyShikiRoleLegacyPostRules,
}
