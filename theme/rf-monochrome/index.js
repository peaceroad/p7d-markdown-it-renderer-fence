import { rendererFenceShikiThemeScopeGroups } from '../../src/custom-highlight/shiki-theme-role.js'

const rfMonochromeThemeName = 'rf-monochrome'
const rfMonochromeShikiThemeName = rfMonochromeThemeName

const createTokenFontStyle = (scope, foreground, fontStyle) => ({
  scope: Array.isArray(scope) ? scope.slice() : scope,
  settings: { foreground, fontStyle },
})

const rfMonochromeNormalScopeOverrides = Object.freeze([
  'comment.line.shebang',
  'comment.line.shebang punctuation.definition.comment',
  'meta.shebang',
  'punctuation.definition.comment.shebang',
  'keyword.operator.or.regexp',
  'keyword.operator.quantifier.regexp',
  // Keep punctuation light without weakening declarations or word operators.
  'keyword.operator.type.annotation.ts',
  'keyword.operator.type.annotation.tsx',
  'keyword.operator.relational.ts',
  'keyword.operator.relational.tsx',
  'keyword.operator.relational.js',
  'keyword.operator.relational.jsx',
  'storage.type.function.arrow.ts',
  'storage.type.function.arrow.tsx',
  'storage.type.function.arrow.js',
  'storage.type.function.arrow.jsx',
  'source.css keyword.other.unit',
  'keyword.operator.key-value.rust',
  'keyword.operator.access.dot.rust',
  'keyword.operator.borrow.and.rust',
  'keyword.operator.arrow.skinny.rust',
])

const rfMonochromeCommentScopeOverrides = Object.freeze([
  'comment.block.documentation.js storage.type.class.jsdoc',
  'comment.block.documentation.ts storage.type.class.jsdoc',
  'comment.block.documentation.js entity.name.type.instance.jsdoc',
  'comment.block.documentation.ts entity.name.type.instance.jsdoc',
  'comment.block.documentation.js variable.other.jsdoc',
  'comment.block.documentation.ts variable.other.jsdoc',
  'comment.block.documentation.js punctuation.definition.block.tag.jsdoc',
  'comment.block.documentation.ts punctuation.definition.block.tag.jsdoc',
  'comment.block.documentation.js punctuation.definition.bracket.curly.begin.jsdoc',
  'comment.block.documentation.ts punctuation.definition.bracket.curly.begin.jsdoc',
  'comment.block.documentation.js punctuation.definition.bracket.curly.end.jsdoc',
  'comment.block.documentation.ts punctuation.definition.bracket.curly.end.jsdoc',
])

const createRfMonochromeShikiTheme = ({
  name = rfMonochromeShikiThemeName,
  foreground = 'currentColor',
  background = 'transparent',
  commentFontStyle = 'italic',
  structuralFontStyle = 'bold',
} = {}) => {
  // These variables survive Shiki's inline styles and a consumer-defined name.
  const surface = `var(--rf-monochrome-bg, ${background})`
  const comment = `var(--rf-monochrome-comment, ${foreground})`
  return {
    name,
    type: 'light',
    colors: {
      'editor.foreground': foreground,
      'editor.background': surface,
    },
    tokenColors: [
      { settings: { foreground, background: surface } },
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.comment, comment, commentFontStyle),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.keyword, foreground, structuralFontStyle),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.type, foreground, structuralFontStyle),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.tag, foreground, structuralFontStyle),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.title, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.string, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.number, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.literal, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.variable, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.attribute, foreground, ''),
      createTokenFontStyle(rendererFenceShikiThemeScopeGroups.punctuation, foreground, ''),
      createTokenFontStyle(rfMonochromeNormalScopeOverrides, foreground, ''),
      createTokenFontStyle(rfMonochromeCommentScopeOverrides, comment, commentFontStyle),
    ],
  }
}

const rfMonochromeShikiTheme = createRfMonochromeShikiTheme()
const rfMonochromeShikiThemeScopeGroups = rendererFenceShikiThemeScopeGroups

export {
  createRfMonochromeShikiTheme,
  rfMonochromeShikiTheme,
  rfMonochromeShikiThemeName,
  rfMonochromeShikiThemeScopeGroups,
  rfMonochromeThemeName,
}
