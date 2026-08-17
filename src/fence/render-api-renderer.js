import {
  escapeHtmlAttr,
  escapeJsonForScript,
} from '../custom-highlight/payload-utils.js'
import {
  addTimingMs,
  commentLineClass,
  emitFenceDecision,
  finalizeFenceTimings,
  getLogicalLineCount,
  getNowMs,
  orderTokenAttrs,
  preWrapStyle,
  resolveAdvancedLineNumberPlan,
  resolveLineNotesPlan,
  splitFenceBlockToLines,
  wrapFencePreWithLineNotes,
} from './render-shared.js'
import {
  createApiPayloadForFence,
  shouldApplyApiFallbackForReason,
} from './render-api-provider.js'
import {
  customHighlightDataEnvKey,
  customHighlightPreAttr,
  customHighlightSeqEnvKey,
} from './render-api-constants.js'
import {
  renderFenceMarkup,
} from './render-markup.js'

const apiDisableLineFeatureList = Object.freeze(['setLineNumber', 'line-number-skip', 'line-number-set', 'setEmphasizeLines', 'lineEndSpanThreshold', 'comment-mark', 'line-notes'])

let fallbackCustomHighlightSeq = 0

const nextCustomHighlightId = (env, prefix) => {
  if (env && typeof env === 'object') {
    const n = Number.isSafeInteger(env[customHighlightSeqEnvKey]) ? env[customHighlightSeqEnvKey] + 1 : 1
    env[customHighlightSeqEnvKey] = n
    return `${prefix}${n}`
  }
  fallbackCustomHighlightSeq += 1
  return `${prefix}${fallbackCustomHighlightSeq}`
}

const buildApiPreAttrs = (preWrapValue, wrapEnabled, opt) => {
  const preAttrs = []
  if (preWrapValue !== undefined) preAttrs.push(['data-pre-wrap', preWrapValue])
  if (wrapEnabled && opt.setPreWrapStyle !== false) preAttrs.push(['style', preWrapStyle])
  return preAttrs
}

const renderFenceApiOrPlain = (context, md, opt, slf, env, includePayload) => {
  const {
    token,
    lang,
    isSamp,
    startNumber,
    emphasizeLines,
    lineNumberSkipValue,
    lineNumberSetValue,
    wrapEnabled,
    preWrapValue,
    commentMarkValue,
    lineNotes,
    lineNoteIdPrefix,
    timings,
  } = context
  const tag = isSamp ? 'samp' : 'code'
  let content = md.utils.escapeHtml(token.content)
  const lineFeaturesEnabled = opt.customHighlight.lineFeatureStrategy !== 'disable'
  const needLineNumber = lineFeaturesEnabled && opt.setLineNumber && startNumber >= 0
  const needEndSpan = lineFeaturesEnabled && opt.lineEndSpanThreshold > 0
  const needAdvancedLineNumberPlan = needLineNumber && (lineNumberSkipValue !== undefined || lineNumberSetValue !== undefined)
  const needLineNotes = lineFeaturesEnabled && !!(lineNotes && lineNotes.length)
  const logicalLineCount = (needAdvancedLineNumberPlan || needLineNotes)
    ? getLogicalLineCount(token.content)
    : -1
  let lineNumberPlan = null
  if (needAdvancedLineNumberPlan) {
    lineNumberPlan = resolveAdvancedLineNumberPlan(lineNumberSkipValue, lineNumberSetValue, logicalLineCount, logicalLineCount)
  }
  const lineNotePlan = needLineNotes
    ? resolveLineNotesPlan(lineNotes, logicalLineCount, logicalLineCount, lineNoteIdPrefix)
    : null
  if (needLineNumber || needEndSpan || lineNotePlan) {
    const splitStartedAt = timings ? getNowMs() : 0
    const nlIndex = content.indexOf('\n')
    const br = nlIndex > 0 && content[nlIndex - 1] === '\r' ? '\r\n' : '\n'
    content = splitFenceBlockToLines(content, [], needLineNumber, false, needEndSpan, opt.lineEndSpanThreshold, opt.lineEndSpanClass, br, undefined, commentLineClass, lineNumberPlan, lineNotePlan)
    if (timings) addTimingMs(timings, 'lineSplitMs', getNowMs() - splitStartedAt)
  }

  orderTokenAttrs(token, opt)
  const preAttrs = buildApiPreAttrs(preWrapValue, wrapEnabled, opt)
  let inlinePayloadScript = ''

  if (includePayload) {
    const providerStartedAt = timings ? getNowMs() : 0
    const payload = createApiPayloadForFence(token, lang, opt, md, env, emphasizeLines, commentMarkValue)
    if (timings) addTimingMs(timings, 'providerMs', getNowMs() - providerStartedAt)
    const id = nextCustomHighlightId(env, opt.customHighlight.idPrefix)
    preAttrs.push([customHighlightPreAttr, id])

    if (opt.customHighlight.transport === 'env' && env && typeof env === 'object') {
      if (!env[customHighlightDataEnvKey] || typeof env[customHighlightDataEnvKey] !== 'object') env[customHighlightDataEnvKey] = {}
      env[customHighlightDataEnvKey][id] = payload
    } else {
      const payloadJson = escapeJsonForScript(payload)
      const scriptId = escapeHtmlAttr(`pre-highlight-data-${id}`)
      const escapedId = escapeHtmlAttr(id)
      inlinePayloadScript = `<script type="application/json" id="${scriptId}" ${customHighlightPreAttr}="${escapedId}">${payloadJson}</script>\n`
    }
  }

  let preAttrsText = ''
  if (preAttrs.length) {
    const preToken = { attrs: preAttrs }
    orderTokenAttrs(preToken, opt)
    preAttrsText = slf.renderAttrs(preToken)
  }
  const preHtml = `<pre${preAttrsText}><${tag}${slf.renderAttrs(token)}>${content}</${tag}></pre>`
  const html = wrapFencePreWithLineNotes(preHtml, lineNotePlan)
  return inlinePayloadScript ? html + inlinePayloadScript : html
}

const getFenceHtml = (context, md, opt, slf, env) => {
  const timingEnabled = context.timingEnabled
  const timings = context.timings
  const fenceStartedAt = context.fenceStartedAt

  const apiDecisionBase = {
    renderer: 'api',
    includePayload: true,
    fallbackUsed: false,
    lineFeatureStrategy: opt.customHighlight.lineFeatureStrategy,
    disabledFeatures: opt.customHighlight.lineFeatureStrategy === 'disable'
      ? apiDisableLineFeatureList
      : [],
  }
  try {
    const html = renderFenceApiOrPlain(context, md, opt, slf, env, true)
    if (timingEnabled) apiDecisionBase.timings = finalizeFenceTimings(timings, fenceStartedAt)
    emitFenceDecision(opt, apiDecisionBase)
    return html
  } catch (err) {
    if (!shouldApplyApiFallbackForReason(opt.customHighlight, 'provider-error')) throw err
    if (opt.customHighlight.fallback === 'plain') {
      const fallbackDecision = {
        renderer: 'api',
        includePayload: false,
        fallbackUsed: true,
        fallback: 'plain',
        reason: 'provider-error',
        lineFeatureStrategy: opt.customHighlight.lineFeatureStrategy,
      }
      const html = renderFenceApiOrPlain(context, md, opt, slf, env, false)
      if (timingEnabled) fallbackDecision.timings = finalizeFenceTimings(timings, fenceStartedAt)
      emitFenceDecision(opt, fallbackDecision)
      return html
    }
    const fallbackDecision = {
      renderer: 'api',
      includePayload: false,
      fallbackUsed: true,
      fallback: 'markup',
      reason: 'provider-error',
      lineFeatureStrategy: opt.customHighlight.lineFeatureStrategy,
    }
    const markupOpt = typeof opt.onFenceDecision === 'function'
      ? { ...opt, onFenceDecision: null }
      : opt
    const html = renderFenceMarkup(context, md, markupOpt, slf)
    if (timingEnabled) fallbackDecision.timings = finalizeFenceTimings(timings, fenceStartedAt)
    emitFenceDecision(opt, fallbackDecision)
    return html
  }
}

export {
  getFenceHtml,
}
