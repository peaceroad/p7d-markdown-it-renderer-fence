import {
  mergeAttrSets,
  parseHtmlAttrs,
} from '../utils/attr-utils.js'
import {
  addTimingMs,
  buildPreAttrs,
  emitFenceDecision,
  prepareFenceRenderContext,
  getNowMs,
  orderTokenAttrs,
  renderFencePre,
  splitFenceBlockToLines,
} from './render-shared.js'
import {
  hasPreTag,
  parsePreCodeWrapper,
} from '../utils/pre-code-wrapper-parser.js'

const markupHighlightPreDisabledFeatures = Object.freeze(['setLineNumber', 'line-number-skip', 'line-number-set', 'setEmphasizeLines', 'lineEndSpanThreshold', 'comment-mark', 'line-notes', 'samp'])
const markupPassthroughDisabledFeatures = Object.freeze([...markupHighlightPreDisabledFeatures, 'wrap', 'wrapIndent', 'setPreWrapStyle'])

// A broken line mapping cannot safely carry extracted comments. Show the original
// source, including any folded definitions, rather than losing the explanation.
const renderOriginalFence = (context, md, opt, slf, keepHighlight) => {
  const source = context.noteSource
  const sidecar = source.meta.__rendererFenceCommentNotes.sidecar
  const original = prepareFenceRenderContext(source, context.idx, opt, md.utils.unescapeAll, true)
  const html = renderFenceMarkup(original, md, keepHighlight ? opt : { ...opt, setHighlight: false }, slf)
  if (!sidecar) return html
  return html + '<pre><code>' + md.utils.escapeHtml(sidecar) + '</code></pre>\n'
}

const renderFenceMarkup = (context, md, opt, slf) => {
  const { token, lang, langAttrs, timings, isSamp, noteSource } = context
  if (noteSource && opt.useHighlightPre && opt.setHighlight && md.options.highlight && lang) {
    return renderOriginalFence(context, md, opt, slf, true)
  }
  let highlighted
  if (opt.setHighlight && md.options.highlight && lang && lang !== 'samp') {
    const highlightStartedAt = timings ? getNowMs() : 0
    highlighted = md.options.highlight(token.content, lang, langAttrs)
    if (timings) addTimingMs(timings, 'highlightMs', getNowMs() - highlightStartedAt)
  }
  let content = highlighted || md.utils.escapeHtml(token.content)
  const wrapper = highlighted && parsePreCodeWrapper(content)
  const hasHighlightPre = !!wrapper
  const preAttrs = wrapper ? parseHtmlAttrs(wrapper.preAttrsText) : []
  if (wrapper) {
    content = wrapper.content
    if (wrapper.codeAttrsText) {
      token.attrs ??= []
      mergeAttrSets(token.attrs, parseHtmlAttrs(wrapper.codeAttrsText))
    }
  } else if (highlighted && opt.useHighlightPre && hasPreTag(content)) {
    if (opt.onFenceDecision) {
      emitFenceDecision(opt, context, {
        renderer: 'markup',
        useHighlightPre: true,
        passthrough: true,
        passthroughReason: 'pre-code-parse-failed',
        hasHighlightPre: false,
        disabledFeatures: markupPassthroughDisabledFeatures,
      })
    }
    return content.endsWith('\n') ? content : content + '\n'
  }

  orderTokenAttrs(token, opt)

  const useHighlightPre = opt.useHighlightPre && hasHighlightPre
  const lines = useHighlightPre ? null : splitFenceBlockToLines(content, context, opt, 'markup', !!highlighted)
  if (noteSource && !lines?.lineNotePlan) return renderOriginalFence(context, md, opt, slf, false)
  buildPreAttrs(context, opt, lines, preAttrs)
  const tag = isSamp && !useHighlightPre ? 'samp' : 'code'
  if (opt.onFenceDecision) {
    emitFenceDecision(opt, context, {
      renderer: 'markup',
      useHighlightPre,
      hasHighlightPre,
      disabledFeatures: useHighlightPre ? markupHighlightPreDisabledFeatures : [],
    })
  }
  return renderFencePre(token, tag, content, lines, preAttrs, opt, slf)
}

export {
  renderFenceMarkup,
}
