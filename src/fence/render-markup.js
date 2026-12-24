import {
  mergeAttrSets,
  parseHtmlAttrs,
} from '../utils/attr-utils.js'
import {
  addTimingMs,
  buildPreAttrs,
  canHighlightMarkup,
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
  return renderFenceMarkup(original, md, keepHighlight ? opt : { ...opt, setHighlight: false }, slf)
}

const renderFenceMarkup = (context, md, opt, slf) => {
  const { token, lang, langAttrs, timings, isSamp, noteSource } = context
  // An API fallback reports its own single decision, including any skipped notes.
  const report = opt.onFenceDecision && !opt.customHighlight
  let highlighted
  if (canHighlightMarkup(md, opt, lang)) {
    if (noteSource && opt.useHighlightPre) return renderOriginalFence(context, md, opt, slf, true)
    const highlightStartedAt = timings ? getNowMs() : 0
    highlighted = md.options.highlight(token.content, lang, langAttrs)
    if (timings) addTimingMs(timings, 'highlightMs', getNowMs() - highlightStartedAt)
  }
  let content = highlighted || md.utils.escapeHtml(token.content)
  const wrapper = highlighted && parsePreCodeWrapper(content)
  const hasHighlightPre = !!wrapper
  const useHighlightPre = opt.useHighlightPre && hasHighlightPre
  const passthrough = !wrapper && highlighted && opt.useHighlightPre && hasPreTag(content)
  if ((useHighlightPre || passthrough) && context.lineNotes && opt.onFenceDecision) {
    context.noteSkip = { reason: 'highlighter-owned' }
  }
  const preAttrs = wrapper ? parseHtmlAttrs(wrapper.preAttrsText, md.utils.unescapeAll) : []
  if (wrapper) {
    content = wrapper.content
    if (wrapper.codeAttrsText) {
      token.attrs ??= []
      mergeAttrSets(token.attrs, parseHtmlAttrs(wrapper.codeAttrsText, md.utils.unescapeAll))
    }
  } else if (passthrough) {
    if (report) {
      emitFenceDecision(opt, context, {
        renderer: 'markup',
        useHighlightPre: true,
        passthrough: true,
        passthroughReason: 'pre-code-parse-failed',
        hasHighlightPre: false,
        disabledFeatures: markupPassthroughDisabledFeatures,
      })
    }
    return (content.endsWith('\n') ? content : content + '\n') + renderUnplacedNotes(context.sidecar)
  }

  orderTokenAttrs(token, opt)

  const lines = useHighlightPre ? null : splitFenceBlockToLines(content, context, opt, 'markup', !!highlighted)
  if (noteSource && !lines?.lineNotePlan) return renderOriginalFence(context, md, opt, slf, false)
  buildPreAttrs(context, opt, lines, preAttrs)
  const tag = isSamp && !useHighlightPre ? 'samp' : 'code'
  if (report) {
    emitFenceDecision(opt, context, {
      renderer: 'markup',
      useHighlightPre,
      hasHighlightPre,
      disabledFeatures: useHighlightPre ? markupHighlightPreDisabledFeatures : [],
    })
  }
  return renderFencePre(context, tag, content, lines, preAttrs, opt, slf)
}

export {
  renderFenceMarkup,
}
