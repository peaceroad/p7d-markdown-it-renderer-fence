import {
  escapeHtmlAttr,
  escapeJsonForScript,
} from '../custom-highlight/payload-utils.js'
import {
  addTimingMs,
  buildPreAttrs,
  emitFenceDecision,
  getNowMs,
  lineFeatures,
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
  const lines = splitFenceBlockToLines(content, context, opt, 'api')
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

  const html = renderFencePre(context, tag, content, lines, preAttrs, opt, slf)
  return html + inlinePayloadScript
}

const getFenceHtml = (context, md, opt, slf, env) => {
  const { timings } = context
  const chOpt = opt.customHighlight
  orderTokenAttrs(context.token, opt)
  const providerStartedAt = timings ? getNowMs() : 0
  let payload
  try {
    payload = createApiPayloadForFence(context, chOpt, md, env)
  } catch (err) {
    if (!chOpt._fallbackOnProviderError) throw err
  }
  if (timings) addTimingMs(timings, 'providerMs', getNowMs() - providerStartedAt)

  const html = !payload && chOpt.fallback === 'markup'
    ? renderFenceMarkup(context, md, opt.onFenceDecision ? { ...opt, onFenceDecision: null } : opt, slf)
    : renderApiFence(context, md, opt, slf, env, payload)
  if (opt.onFenceDecision) {
    const decision = {
      renderer: 'api',
      includePayload: !!payload,
      fallbackUsed: !payload,
      lineFeatureStrategy: chOpt.lineFeatureStrategy,
      disabledFeatures: chOpt.lineFeatureStrategy === 'disable' ? lineFeatures : [],
    }
    if (!payload) {
      decision.fallback = chOpt.fallback
      decision.reason = 'provider-error'
    }
    emitFenceDecision(opt, context, decision)
  }
  return html
}

export {
  getFenceHtml,
}
