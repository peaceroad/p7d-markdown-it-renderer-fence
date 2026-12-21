import {
  getCustomHighlightPayloadMap,
} from '../custom-highlight/payload-utils.js'
import {
  createCommonFenceOptions,
  fenceTransportKey,
  installFenceRenderer,
} from './render-shared.js'
import {
  customHighlightDataEnvKey,
  customHighlightEnvInitRuleName,
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
  runtimeFallbackReasonSet,
  customHighlightSeqEnvKey,
} from './render-api-constants.js'
import {
  normalizeCustomHighlightOpt,
  renderCustomHighlightPayloadScript,
  renderCustomHighlightScopeStyleTag,
  includesFallbackReason,
} from './render-api-provider.js'
import {
  getFenceHtml,
} from './render-api-renderer.js'
import {
  applyCustomHighlights,
  clearCustomHighlights,
  observeCustomHighlights,
} from './render-api-runtime.js'

const shouldRuntimeFallback = (reason, opt = {}) => {
  if (!runtimeFallbackReasonSet.has(reason)) return false
  return includesFallbackReason(opt?.fallbackOn, reason)
}

const mditRendererFenceCustomHighlight = (md, option) => {
  const opt = createCommonFenceOptions(md, option)
  opt.customHighlight = normalizeCustomHighlightOpt(option?.customHighlight, md)

  if (!Object.hasOwn(md, fenceTransportKey)) {
    md.core.ruler.before('block', customHighlightEnvInitRuleName, (state) => {
      const env = state && state.env
      if (!env || typeof env !== 'object') return
      if (md[fenceTransportKey] === 'env') {
        env[customHighlightDataEnvKey] = {}
        env[customHighlightSeqEnvKey] = 0
        return
      }
      delete env[customHighlightDataEnvKey]
      delete env[customHighlightSeqEnvKey]
    })
  }

  installFenceRenderer(md, opt, getFenceHtml)
}

export {
  applyCustomHighlights,
  clearCustomHighlights,
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
  getCustomHighlightPayloadMap,
  observeCustomHighlights,
  renderCustomHighlightPayloadScript,
  renderCustomHighlightScopeStyleTag,
  shouldRuntimeFallback,
}

export default mditRendererFenceCustomHighlight
