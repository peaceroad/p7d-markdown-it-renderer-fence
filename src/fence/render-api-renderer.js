import {
  escapeHtmlAttr,
  escapeJsonForScript,
} from '../custom-highlight/payload-utils.js'
import {
  addTimingMs,
  buildPreAttrs,
  emitFenceDecision,
  getNowMs,
  orderTokenAttrs,
  renderFencePre,
  splitFenceBlockToLines,
} from './render-shared.js'
import {
  createApiPayloadForFence,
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

const renderApiFence = (context, md, opt, slf, env, payload) => {
  const { token, isSamp } = context
  const tag = isSamp ? 'samp' : 'code'
  const content = md.utils.escapeHtml(token.content)
  const lines = opt.customHighlight.lineFeatureStrategy === 'disable'
    ? null
    : splitFenceBlockToLines(content, context, opt, 'api')
  const preAttrs = buildPreAttrs(context, opt, lines)
  let inlinePayloadScript = ''

  if (payload) {
    const id = nextCustomHighlightId(env, opt.customHighlight.idPrefix)
    preAttrs.push([customHighlightPreAttr, id])

    if (opt.customHighlight.transport === 'env' && env && typeof env === 'object') {
      if (!env[customHighlightDataEnvKey] || typeof env[customHighlightDataEnvKey] !== 'object') env[customHighlightDataEnvKey] = {}
      env[customHighlightDataEnvKey][id] = payload
    } else {
      const payloadJson = escapeJsonForScript(payload)
      const escapedId = escapeHtmlAttr(id)
      inlinePayloadScript = `<script type="application/json" id="pre-highlight-data-${escapedId}" ${customHighlightPreAttr}="${escapedId}">${payloadJson}</script>\n`
    }
  }

  const html = renderFencePre(token, tag, content, lines, preAttrs, opt, slf)
  return html + inlinePayloadScript
}

const getFenceHtml = (context, md, opt, slf, env) => {
  const { timings } = context
  const chOpt = opt.customHighlight
  orderTokenAttrs(context.token, opt)
  let payload
  try {
    const providerStartedAt = timings ? getNowMs() : 0
    payload = createApiPayloadForFence(context, chOpt, md, env)
    if (timings) addTimingMs(timings, 'providerMs', getNowMs() - providerStartedAt)
  } catch (err) {
    if (!chOpt._fallbackOnProviderError) throw err
    const html = chOpt.fallback === 'plain'
      ? renderApiFence(context, md, opt, slf, env, null)
      : renderFenceMarkup(context, md, opt.onFenceDecision ? { ...opt, onFenceDecision: null } : opt, slf)
    if (opt.onFenceDecision) {
      emitFenceDecision(opt, context, {
        renderer: 'api',
        includePayload: false,
        fallbackUsed: true,
        fallback: chOpt.fallback,
        reason: 'provider-error',
        lineFeatureStrategy: chOpt.lineFeatureStrategy,
      })
    }
    return html
  }

  const html = renderApiFence(context, md, opt, slf, env, payload)
  if (opt.onFenceDecision) {
    emitFenceDecision(opt, context, {
      renderer: 'api',
      includePayload: true,
      fallbackUsed: false,
      lineFeatureStrategy: chOpt.lineFeatureStrategy,
      disabledFeatures: chOpt.lineFeatureStrategy === 'disable' ? apiDisableLineFeatureList : [],
    })
  }
  return html
}

export {
  getFenceHtml,
}
