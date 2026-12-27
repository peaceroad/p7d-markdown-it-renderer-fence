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

// A broken line mapping cannot safely carry extracted comments. Show the original
// source, including any folded definitions, rather than losing the explanation.
const renderOriginalFence = (context, md, opt, slf, keepHighlight) => {
  const original = prepareFenceRenderContext(context.noteSource, context.idx, opt, md.utils.unescapeAll)
  if (keepHighlight && opt.onFenceDecision) context.noteSkip = { reason: 'highlighter-owned' }
  original.noteSkip = context.noteSkip
  if (context.timings) {
    addTimingMs(context.timings, 'attrNormalizeMs', original.timings.attrNormalizeMs)
    original.timings = context.timings
    original.fenceStartedAt = context.fenceStartedAt
  }
  // The API fallback reports from the same context after this retry.
  Object.assign(context, original)
  return renderFenceMarkup(context, md, keepHighlight ? opt : { ...opt, setHighlight: false }, slf)
}

const renderFenceMarkup = (context, md, opt, slf) => {
  const { token, lang, langAttrs, timings, isSamp, noteSource } = context
  // An API fallback reports its own single decision, including any skipped notes.
  const report = opt.onFenceDecision && !opt.customHighlight
  let highlighted
  const highlight = getMarkupHighlighter(md, opt, lang)
  if (highlight) {
    if (noteSource && opt.useHighlightPre) return renderOriginalFence(context, md, opt, slf, true)
    const highlightStartedAt = timings ? getNowMs() : 0
    highlighted = highlight.call(md.options, token.content, lang, langAttrs)
    if (timings) addTimingMs(timings, 'highlightMs', getNowMs() - highlightStartedAt)
    if (highlighted && typeof highlighted !== 'string') {
      // Rendering is synchronous. A rejected async result must not surface
      // later as an unhandled rejection after we have shown the source.
      if (highlighted instanceof Promise) highlighted.catch(() => {})
      if (opt.onFenceDecision) context.markupIssue = 'invalid-highlight-result'
      highlighted = undefined
    }
  }
  let content = highlighted || md.utils.escapeHtml(token.content)
  const wrapper = highlighted && parsePreCodeWrapper(content)
  const hasHighlightPre = !!wrapper
  const useHighlightPre = opt.useHighlightPre && hasHighlightPre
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
  const lines = useHighlightPre ? null : splitFenceBlockToLines(content, context, opt, highlighted ? 'markup' : 'plain')
  if (noteSource && !lines?.lineNotePlan) return renderOriginalFence(context, md, opt, slf, false)
  const wrapperAttrs = wrapper?.preAttrsText ? parseHtmlAttrs(wrapper.preAttrsText, md.utils.unescapeAll) : null
  const preAttrs = buildPreAttrs(context, opt, lines, wrapperAttrs)
  if (wrapper?.codeAttrsText) {
    token.attrs ??= []
    mergeAttrSets(token.attrs, parseHtmlAttrs(wrapper.codeAttrsText, md.utils.unescapeAll))
    if (opt.fenceAttrsOnPre) removeRepeatedId(preAttrs, token.attrs)
  }
  if (!opt.fenceAttrsOnPre && wrapperAttrs) removeRepeatedId(token.attrs, preAttrs)
  orderTokenAttrs(token, opt)
  const tag = isSamp && !useHighlightPre ? 'samp' : 'code'
  if (report) {
    emitFenceDecision(opt, context, {
      renderer: 'markup',
      useHighlightPre,
      hasHighlightPre,
    })
  }
  return renderFencePre(context, tag, content, lines, preAttrs, opt, slf)
}

export {
  renderFenceMarkup,
}
