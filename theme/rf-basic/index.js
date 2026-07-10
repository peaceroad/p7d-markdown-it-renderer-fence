import { rendererFenceShikiThemeScopeGroups } from '../../src/custom-highlight/shiki-theme-role.js'

const rfBasicThemeName = 'rf-basic'
const rfBasicShikiThemeName = rfBasicThemeName

const rfBasicSyntaxCssVars = Object.freeze({
  background: 'var(--rf-code-bg)',
  text: 'var(--rf-code-fg)',
  keyword: 'var(--rf-syntax-keyword)',
  string: 'var(--rf-syntax-string)',
  number: 'var(--rf-syntax-number)',
  comment: 'var(--rf-syntax-comment)',
  type: 'var(--rf-syntax-type)',
  title: 'var(--rf-syntax-title)',
  variable: 'var(--rf-syntax-variable)',
  literal: 'var(--rf-syntax-literal)',
  tag: 'var(--rf-syntax-tag)',
  attribute: 'var(--rf-syntax-attribute)',
  punctuation: 'var(--rf-syntax-punctuation)',
  meta: 'var(--rf-syntax-meta)',

  // Backward-friendly role aliases for highlighter APIs that use these names.
  constant: 'var(--rf-syntax-literal)',
  builtIn: 'var(--rf-syntax-variable)',
})

const mergePalette = (palette) => palette
  ? Object.assign({}, rfBasicSyntaxCssVars, palette)
  : rfBasicSyntaxCssVars

const createTokenColor = (scope, foreground) => ({
  scope: Array.isArray(scope) ? scope.slice() : scope,
  settings: { foreground },
})

const createRfBasicShikiTheme = ({
  name = rfBasicShikiThemeName,
  palette = null,
} = {}) => {
  const p = mergePalette(palette)
  return {
    name,
    type: 'light',
    colors: {
      'editor.foreground': p.text,
      'editor.background': p.background,
    },
    tokenColors: [
      { settings: { foreground: p.text } },
      createTokenColor(rendererFenceShikiThemeScopeGroups.comment, p.comment),
      createTokenColor(rendererFenceShikiThemeScopeGroups.string, p.string),
      createTokenColor(rendererFenceShikiThemeScopeGroups.number, p.number),
      createTokenColor(rendererFenceShikiThemeScopeGroups.literal, p.literal),
      createTokenColor(rendererFenceShikiThemeScopeGroups.keyword, p.keyword),
      createTokenColor(rendererFenceShikiThemeScopeGroups.punctuation, p.punctuation),
      createTokenColor(rendererFenceShikiThemeScopeGroups.title, p.title),
      createTokenColor(rendererFenceShikiThemeScopeGroups.type, p.type),
      createTokenColor(rendererFenceShikiThemeScopeGroups.variable, p.variable),
      createTokenColor(rendererFenceShikiThemeScopeGroups.tag, p.tag),
      createTokenColor(rendererFenceShikiThemeScopeGroups.attribute, p.attribute),
    ],
  }
}

const rfBasicShikiTheme = createRfBasicShikiTheme()

const createRfBasicShikiRoleScopeColorVars = (palette = null) => {
  const p = mergePalette(palette)
  return {
    'hl-shiki-role-keyword': p.keyword,
    'hl-shiki-role-type-primitive': p.keyword,
    'hl-shiki-role-number': p.number,
    'hl-shiki-role-string': p.string,
    'hl-shiki-role-string-unquoted': p.string,
    'hl-shiki-role-variable': p.variable,
    'hl-shiki-role-variable-this': p.literal,
    'hl-shiki-role-variable-const': p.variable,
    'hl-shiki-role-variable-member': p.variable,
    'hl-shiki-role-variable-plain': p.variable,
    'hl-shiki-role-variable-property': p.variable,
    'hl-shiki-role-variable-parameter': p.variable,
    'hl-shiki-role-title-function': p.title,
    'hl-shiki-role-title-function-builtin': p.title,
    'hl-shiki-role-title-class': p.type,
    'hl-shiki-role-namespace': p.type,
    'hl-shiki-role-literal': p.literal,
    'hl-shiki-role-comment': p.comment,
    'hl-shiki-role-meta-shebang': p.comment,
    'hl-shiki-role-punctuation': p.punctuation,
    'hl-shiki-role-meta': p.text,
    'hl-shiki-role-type': p.type,
    'hl-shiki-role-type-name': p.type,
    'hl-shiki-role-tag': p.tag,
    'hl-shiki-role-tag-delimiter': p.punctuation,
    'hl-shiki-role-attribute': p.attribute,
    'hl-shiki-role-text': p.text,
  }
}

const rfBasicShikiRoleScopeColorVars = Object.freeze(
  createRfBasicShikiRoleScopeColorVars(),
)

const createHighlightjsHighlightFn = (hljs) => {
  if (!hljs || typeof hljs.highlight !== 'function') return null
  return (code, lang) => {
    const target = (lang && typeof hljs.getLanguage === 'function' && hljs.getLanguage(lang))
      ? lang
      : 'plaintext'
    return hljs.highlight(code, { language: target })
  }
}

const createRfBasicShikiCustomHighlightOptions = ({
  highlighter,
  theme = rfBasicShikiThemeName,
  shikiScopeMode = 'semantic',
  includeScopeStyles = shikiScopeMode === 'role' ? false : true,
  ...overrides
} = {}) => ({
  ...overrides,
  provider: 'shiki',
  highlighter,
  theme,
  shikiScopeMode,
  includeScopeStyles,
})

const createRfBasicShikiRoleCustomHighlightOptions = (options = {}) => {
  return createRfBasicShikiCustomHighlightOptions({
    ...options,
    shikiScopeMode: 'role',
    includeScopeStyles: false,
  })
}

const createRfBasicHighlightjsCustomHighlightOptions = ({
  hljs,
  hljsHighlight,
  highlight,
  includeScopeStyles = false,
  ...overrides
} = {}) => ({
  ...overrides,
  provider: 'hljs',
  includeScopeStyles,
  hljsHighlight: hljsHighlight || highlight || createHighlightjsHighlightFn(hljs),
})

const rfBasicShikiThemeScopeGroups = rendererFenceShikiThemeScopeGroups

export {
  createRfBasicHighlightjsCustomHighlightOptions,
  createRfBasicShikiCustomHighlightOptions,
  createRfBasicShikiRoleCustomHighlightOptions,
  createRfBasicShikiRoleScopeColorVars,
  createRfBasicShikiTheme,
  rfBasicShikiRoleScopeColorVars,
  rfBasicShikiTheme,
  rfBasicShikiThemeName,
  rfBasicShikiThemeScopeGroups,
  rfBasicSyntaxCssVars,
  rfBasicThemeName,
}
