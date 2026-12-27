import {
  mergeAttrSets,
  parseHtmlAttrs,
} from '../utils/attr-utils.js'
import {
  addTimingMs,
  buildPreAttrs,
  getMarkupHighlighter,
  emitFenceDecision,
  prepareFenceRenderContext,
  getNowMs,
  lineFeatures,
  orderTokenAttrs,
  renderFencePre,
  splitFenceBlockToLines,
} from './render-shared.js'
import { renderUnplacedNotes } from './render-line-notes.js'
import {
  hasPreTag,
  parsePreCodeWrapper,
} from '../utils/pre-code-wrapper-parser.js'

const markupHighlightPreDisabledFeatures = Object.freeze([...lineFeatures, 'samp'])
const markupPassthroughDisabledFeatures = Object.freeze([...markupHighlightPreDisabledFeatures, 'wrap', 'wrapIndent', 'setPreWrapStyle'])

// A highlighter can echo the fence anchor on the other element.
const removeRepeatedId = (owner, attrs) => {
  const id = owner?.find(pair => pair[0] === 'id')?.[1]
  if (!id) return
  const index = attrs.findIndex(pair => pair[0] === 'id' && pair[1] === id)
  if (index >= 0) attrs.splice(index, 1)
}

// Undo comment extraction when the highlighter owns the wrapper or the
// highlighted lines no longer match. Preserve any folded definitions.
const restoreOriginalFence = (context, md, opt) => {
  const original = prepareFenceRenderContext(context.noteSource, context.idx, opt, md.utils.unescapeAll)
  original.noteSkip = context.noteSkip
  if (context.timings) {
    addTimingMs(context.timings, 'attrNormalizeMs', original.timings.attrNormalizeMs)
    original.timings = context.timings
    original.fenceStartedAt = context.fenceStartedAt
  }
  // The API fallback reports from the same context after this retry.
  Object.assign(context, original)
}

const highlightFence = (context, md, opt, highlight) => {
  if (context.noteSource && opt.useHighlightPre) {
    restoreOriginalFence(context, md, opt)
    if (opt.onFenceDecision) context.noteSkip = { reason: 'highlighter-owned' }
  }
  const { token, lang, langAttrs, timings } = context
  const startedAt = timings ? getNowMs() : 0
  const html = highlight.call(md.options, token.content, lang, langAttrs)
  if (timings) addTimingMs(timings, 'highlightMs', getNowMs() - startedAt)
  if (!html || typeof html === 'string') return html
  // Rendering is synchronous. A rejected async result must not surface
  // later as an unhandled rejection after we have shown the source.
  if (html instanceof Promise) html.catch(() => {})
  if (opt.onFenceDecision) context.markupIssue = 'invalid-highlight-result'
}

const renderFenceMarkup = (context, md, opt, slf) => {
  // An API fallback reports its own single decision, including any skipped notes.
  const report = opt.onFenceDecision && !opt.customHighlight
  const highlight = getMarkupHighlighter(md, opt, context.lang)
  const highlighted = highlight && highlightFence(context, md, opt, highlight)
  let content = highlighted || md.utils.escapeHtml(context.token.content)
  let wrapper = highlighted && parsePreCodeWrapper(content)
  const useHighlightPre = opt.useHighlightPre && !!wrapper
  const passthrough = !wrapper && highlighted && opt.useHighlightPre && hasPreTag(content)
  if (opt.onFenceDecision && (useHighlightPre || passthrough)) {
    context.disabledFeatures = passthrough ? markupPassthroughDisabledFeatures : markupHighlightPreDisabledFeatures
    if (context.lineNotes) context.noteSkip = { reason: 'highlighter-owned' }
  }
  if (passthrough) {
    if (report) {
      emitFenceDecision(opt, context, {
        renderer: 'markup',
        useHighlightPre: true,
        passthrough: true,
        passthroughReason: 'pre-code-parse-failed',
        hasHighlightPre: false,
      })
    }
    return (content.endsWith('\n') ? content : content + '\n') + renderUnplacedNotes(context.sidecar)
  }

  if (wrapper) content = wrapper.content
  let lines = useHighlightPre ? null : splitFenceBlockToLines(content, context, opt, highlighted ? 'markup' : 'plain')
  if (context.noteSource && !lines?.lineNotePlan) {
    restoreOriginalFence(context, md, opt)
    wrapper = null
    content = md.utils.escapeHtml(context.token.content)
    lines = splitFenceBlockToLines(content, context, opt, 'plain')
  }
  const { token } = context
  const wrapperAttrs = wrapper?.preAttrsText ? parseHtmlAttrs(wrapper.preAttrsText, md.utils.unescapeAll) : null
  const preAttrs = buildPreAttrs(context, opt, lines, wrapperAttrs)
  if (wrapper?.codeAttrsText) {
    token.attrs ??= []
    mergeAttrSets(token.attrs, parseHtmlAttrs(wrapper.codeAttrsText, md.utils.unescapeAll))
    if (opt.fenceAttrsOnPre) removeRepeatedId(preAttrs, token.attrs)
  }
  if (!opt.fenceAttrsOnPre && wrapperAttrs) removeRepeatedId(token.attrs, preAttrs)
  orderTokenAttrs(token, opt)
  const tag = useHighlightPre ? 'code' : context.tag
  if (report) {
    emitFenceDecision(opt, context, {
      renderer: 'markup',
      useHighlightPre,
      hasHighlightPre: !!wrapper,
    })
  }
  return renderFencePre(context, tag, content, lines, preAttrs, opt, slf)
}

export {
  renderFenceMarkup,
}
