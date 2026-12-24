import {
  collectTextSegments,
  findTextPosition,
  getPayloadMapFromScript,
} from '../custom-highlight/runtime-utils.js'
import { getRuntimeScopeName, renderScopeRules, resolveScopeStyles, sameArray } from '../custom-highlight/scope-styles.js'
import {
  customHighlightAppliedAttr,
  customHighlightAppliedSelector,
  customHighlightCodeSelector,
  customHighlightDataScriptId,
  customHighlightPayloadSupportedVersions,
  customHighlightPreAttr,
  customHighlightPreSelector,
  customHighlightStyleTagId,
} from './render-api-constants.js'

const runtimeApplyStateByRoot = new WeakMap()
const strictPayloadVersionSet = new Set(customHighlightPayloadSupportedVersions)

const getRuntimeQueryRoot = (scopeRoot) => {
  if (scopeRoot && typeof scopeRoot.querySelectorAll === 'function') return scopeRoot
  const ownerDocument = scopeRoot && scopeRoot.ownerDocument
  if (ownerDocument && typeof ownerDocument.querySelectorAll === 'function') return ownerDocument
  if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') return document
  return null
}

const getCustomHighlightBlockId = (node) => {
  if (!node || typeof node.getAttribute !== 'function') return null
  return node.getAttribute(customHighlightPreAttr)
}

// Replace only our own rules. Leave unrelated styles and server-authored tags intact.
const syncScopeStyles = (doc, tag, css) => {
  if (!css) {
    if (tag) {
      tag.textContent = ''
      tag.remove?.()
    }
    return null
  }
  if (!tag || tag.isConnected === false) {
    const parent = doc.head || doc.documentElement
    if (!parent || !doc.createElement) return null
    tag = doc.createElement('style')
    if (!doc.getElementById?.(customHighlightStyleTagId)) tag.id = customHighlightStyleTagId
    parent.appendChild(tag)
  }
  if (tag.textContent !== css) tag.textContent = css
  return tag
}

const clearAppliedHighlightNames = (queryRoot, keepStyles = false) => {
  const state = runtimeApplyStateByRoot.get(queryRoot)
  state?.observer?.disconnect()
  if (!keepStyles && state?.styleTag) syncScopeStyles(null, state.styleTag, '')
  runtimeApplyStateByRoot.delete(queryRoot)
  // A removed <pre> no longer carries the names we need to unregister.
  const names = new Set(state?.scopeRanges?.keys() ?? state?.names)
  for (const pre of queryRoot.querySelectorAll(customHighlightAppliedSelector)) {
    const value = String(pre.getAttribute(customHighlightAppliedAttr) || '').trim()
    if (value) {
      for (const name of value.split(/\s+/)) names.add(name)
    }
    pre.removeAttribute(customHighlightAppliedAttr)
  }
  for (const name of names) CSS.highlights.delete(name)
  return names.size
}

// Replacing an interior line can detach a live Range without changing textContent
// or either boundary node. Observe only code/samp content, never the entire page.
const invalidateChangedBlocks = (blocks, records) => {
  for (const record of records) {
    for (let node = record.target; node; node = node.parentElement) {
      const block = blocks.get(node)
      if (block) {
        block.dirty = true
        break
      }
    }
  }
}

const updateBlockObserver = (state, blocks, Observer) => {
  const previous = state.blocks
  state.blocks = blocks
  // A pre can stop matching the selector while its siblings stay active.
  // Replacing only its code child must keep the new child's registration.
  let retired
  if (previous) {
    for (const [node, { pre }] of previous) {
      if (blocks.get(node)?.pre !== pre) {
        retired ??= new Set()
        retired.add(pre)
      }
    }
    if (retired) {
      for (const { pre } of blocks.values()) retired.delete(pre)
      for (const pre of retired) pre.removeAttribute(customHighlightAppliedAttr)
    }
  }
  if (!Observer || (state.observer && !retired && previous.size === blocks.size)) return
  state.observer?.disconnect()
  if (!blocks.size) return
  state.observer ??= new Observer(records => invalidateChangedBlocks(state.blocks, records))
  const options = { childList: true, characterData: true, subtree: true }
  for (const code of blocks.keys()) state.observer.observe(code, options)
}

const collectScopeRanges = (blocks) => {
  if (blocks.size === 1) return blocks.values().next().value.scopeRanges
  const scopes = new Map()
  for (const block of blocks.values()) {
    for (const [name, ranges] of block.scopeRanges) {
      let target = scopes.get(name)
      if (!target) {
        target = []
        scopes.set(name, target)
      }
      for (const range of ranges) target.push(range)
    }
  }
  return scopes
}

const addMediaQueryChangeListener = (queryList, listener) => {
  if (!queryList || typeof listener !== 'function') return null
  if (typeof queryList.addEventListener === 'function' && typeof queryList.removeEventListener === 'function') {
    queryList.addEventListener('change', listener)
    return () => {
      try {
        queryList.removeEventListener('change', listener)
      } catch (e) {}
    }
  }
  if (typeof queryList.addListener === 'function' && typeof queryList.removeListener === 'function') {
    queryList.addListener(listener)
    return () => {
      try {
        queryList.removeListener(listener)
      } catch (e) {}
    }
  }
  return null
}

const getRuntimeSupportedPayloadVersions = (options = {}) => {
  if (options.strictVersion === true) {
    return strictPayloadVersionSet
  }
  let set = null
  if (Number.isSafeInteger(options.supportedVersion)) set = new Set([options.supportedVersion])
  if (Array.isArray(options.supportedVersions)) {
    for (const v of options.supportedVersions) {
      if (!Number.isSafeInteger(v)) continue
      if (!set) set = new Set()
      set.add(v)
    }
  }
  return set
}

const normalizeColorScheme = (value) => {
  const mode = String(value || 'auto').trim().toLowerCase()
  return mode === 'light' || mode === 'dark' ? mode : 'auto'
}

const getColorSchemeQuery = ({ matchMedia }, doc) => {
  const query = '(prefers-color-scheme: dark)'
  try {
    return typeof matchMedia === 'function' ? matchMedia(query) : doc?.defaultView?.matchMedia?.(query)
  } catch (e) {
    return null
  }
}

const resolveRuntimeColorScheme = (options, doc) => {
  const mode = normalizeColorScheme(options.colorScheme)
  if (mode !== 'auto') return mode
  try {
    return getColorSchemeQuery(options, doc)?.matches ? 'dark' : 'light'
  } catch (e) {
    return 'light'
  }
}

const selectVariantKey = (variants, colorScheme, defaultVariant) => {
  if (variants[colorScheme]) return colorScheme
  if (typeof defaultVariant === 'string' && variants[defaultVariant]) return defaultVariant
  return Object.keys(variants)[0] || ''
}

const createSegmentPositionResolver = (segments) => {
  const count = Array.isArray(segments) ? segments.length : 0
  let hint = 0
  let lastOffset = -1
  return (offset) => {
    if (!Number.isSafeInteger(offset) || count === 0) return null
    if (offset >= lastOffset && hint < count) {
      let i = hint
      while (i < count) {
        const seg = segments[i]
        if (offset < seg.start) break
        if (offset <= seg.end) {
          hint = i
          lastOffset = offset
          return { node: seg.node, offset: offset - seg.start }
        }
        i++
      }
    }
    const pos = findTextPosition(segments, offset)
    if (pos) lastOffset = offset
    return pos
  }
}

const applyCustomHighlights = (root, options = {}) => {
  const scopeRoot = root || (typeof document !== 'undefined' ? document : null)
  if (!scopeRoot) return { appliedBlocks: 0, appliedRanges: 0, reason: 'no-document' }
  if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined' || typeof Range === 'undefined') {
    return { appliedBlocks: 0, appliedRanges: 0, reason: 'api-unsupported' }
  }

  const queryRoot = getRuntimeQueryRoot(scopeRoot)
  if (!queryRoot) return { appliedBlocks: 0, appliedRanges: 0, reason: 'no-document' }
  const doc = queryRoot.ownerDocument || (typeof queryRoot.createElement === 'function' ? queryRoot : (typeof document !== 'undefined' ? document : null))
  if (!doc) return { appliedBlocks: 0, appliedRanges: 0, reason: 'no-document' }
  const onRuntimeDiagnostic = (typeof options.onRuntimeDiagnostic === 'function') ? options.onRuntimeDiagnostic : null
  const emitDiag = onRuntimeDiagnostic
    ? (data) => {
        try {
          onRuntimeDiagnostic(data)
        } catch (e) {}
      }
    : null
  const prevState = runtimeApplyStateByRoot.get(queryRoot)
  const codeNodes = queryRoot.querySelectorAll(customHighlightCodeSelector)
  if (!codeNodes || codeNodes.length === 0) {
    if (prevState) clearAppliedHighlightNames(queryRoot)
    return { appliedBlocks: 0, appliedRanges: 0 }
  }
  const incremental = options.incremental === true
  const supplied = options.payloadMap
  const hasMap = supplied && typeof supplied === 'object'
  const scriptCache = incremental && !hasMap ? prevState?.scriptCache ?? new WeakMap() : null
  const payloadMap = hasMap ? supplied
    : getPayloadMapFromScript(queryRoot, options.dataScriptId || customHighlightDataScriptId, scriptCache)
  let resolvedColorScheme
  const supportedVersions = getRuntimeSupportedPayloadVersions(options)
  const prevBlocks = incremental ? prevState?.blocks : null
  const nextBlocks = incremental ? new Map() : null
  const Observer = incremental && doc.defaultView?.MutationObserver
  const needsSnapshot = incremental && !Observer
  if (prevBlocks && prevState.observer) {
    // A synchronous re-apply can run before the mutation callback.
    invalidateChangedBlocks(prevBlocks, prevState.observer.takeRecords())
  }
  let reusedBlocks = 0
  let stylePlan
  const activeVariant = payload => {
    if (supportedVersions && !supportedVersions.has(payload.v)) return null
    if (!payload.variants || typeof payload.variants !== 'object') return ''
    resolvedColorScheme ??= resolveRuntimeColorScheme(options, doc)
    return selectVariantKey(payload.variants, resolvedColorScheme, payload.defaultVariant)
  }
  if (!incremental || prevState?.names) clearAppliedHighlightNames(queryRoot, true)
  let allScopeRanges = incremental ? null : new Map()
  const runtimeScopeNamesByVariant = new Map()
  let appliedBlocks = 0
  let appliedRanges = 0

  for (const codeEl of codeNodes) {
    const pre = codeEl.parentElement
    if (!pre) continue
    const blockId = getCustomHighlightBlockId(pre)
    if (!blockId) {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) emitDiag({ type: 'block-skip', reason: 'missing-block-id' })
      continue
    }
    const payload = payloadMap[blockId]
    if (!payload || !Array.isArray(payload.ranges) || !Array.isArray(payload.scopes)) {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) emitDiag({ type: 'block-skip', blockId, reason: 'missing-payload' })
      continue
    }
    const variantKey = activeVariant(payload)
    if (variantKey === null) {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) emitDiag({ type: 'block-skip', blockId, reason: 'unsupported-version', version: payload.v })
      continue
    }
    const variant = variantKey && payload.variants[variantKey]
    const scopes = Array.isArray(variant?.scopes) ? variant.scopes : payload.scopes
    const tuples = Array.isArray(variant?.ranges) ? variant.ranges : payload.ranges
    if (tuples.length === 0 || scopes.length === 0) {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) emitDiag({ type: 'block-skip', blockId, reason: 'empty-payload' })
      continue
    }

    const styles = Array.isArray(variant?.scopeStyles) ? variant.scopeStyles : payload.scopeStyles
    let styleNames
    if (Array.isArray(styles) && styles.length) {
      stylePlan ??= resolveScopeStyles(payloadMap, activeVariant, scriptCache && prevState?.stylePlan)
      styleNames = stylePlan.names.get(payload)
    }

    // A private parse is immutable until its script text changes. Caller-owned
    // maps can change in place and still require a fresh content comparison.
    const cached = prevBlocks?.get(codeEl)
    const scriptPayload = scriptCache ? payload : null
    let payloadDigest
    if (incremental) {
      payloadDigest = scriptPayload && cached?.scriptPayload === payload ? cached.payloadDigest : JSON.stringify(payload)
    }
    const textSnapshot = needsSnapshot ? codeEl.textContent : null
    const firstRef = needsSnapshot ? codeEl.firstChild : null
    const lastRef = needsSnapshot ? codeEl.lastChild : null
    // Moving an entire <pre> collapses all its live ranges without a mutation inside <code>.
    if (cached && !cached.dirty && !cached.firstRange?.collapsed && cached.pre === pre && cached.blockId === blockId &&
      cached.payloadDigest === payloadDigest && cached.variantKey === variantKey &&
      sameArray(cached.styleNames, styleNames) &&
      cached.textSnapshot === textSnapshot && cached.firstRef === firstRef && cached.lastRef === lastRef) {
      cached.scriptPayload = scriptPayload
      nextBlocks.set(codeEl, cached)
      reusedBlocks++
      if (cached.appliedRangeCount) appliedBlocks++
      appliedRanges += cached.appliedRangeCount
      continue
    }

    const segments = collectTextSegments(codeEl)
    const textLength = segments.length ? segments[segments.length - 1].end : 0
    if (Number.isSafeInteger(payload.textLength) && payload.textLength !== textLength) {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) {
        emitDiag({
          type: 'block-skip',
          blockId,
          reason: 'text-length-mismatch',
          payloadTextLength: payload.textLength,
          actualTextLength: textLength,
        })
      }
      continue
    }
    const resolveTextPos = createSegmentPositionResolver(segments)
    const appliedNames = incremental ? null : new Set()
    const scopeRuntimeNames = new Array(scopes.length)
    let runtimeScopeNameCache = runtimeScopeNamesByVariant.get(variantKey)
    if (!runtimeScopeNameCache) {
      runtimeScopeNameCache = new Map()
      runtimeScopeNamesByVariant.set(variantKey, runtimeScopeNameCache)
    }
    const blockScopeRanges = nextBlocks ? new Map() : allScopeRanges
    const rangeCountBeforeBlock = appliedRanges

    for (let tupleIdx = 0; tupleIdx < tuples.length; tupleIdx++) {
      const tuple = tuples[tupleIdx]
      if (!Array.isArray(tuple) || tuple.length < 3) {
        if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'invalid-tuple', tupleIndex: tupleIdx })
        continue
      }
      const scopeIdx = tuple[0]
      const start = tuple[1]
      const end = tuple[2]
      if (!Number.isSafeInteger(scopeIdx) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) {
        if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'invalid-range', tupleIndex: tupleIdx })
        continue
      }
      if (scopeIdx < 0 || scopeIdx >= scopes.length) {
        if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'invalid-scope-index', tupleIndex: tupleIdx, scopeIdx })
        continue
      }
      const scopeName = scopes[scopeIdx]
      if (!scopeName) {
        if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'missing-scope', tupleIndex: tupleIdx, scopeIdx })
        continue
      }
      const startPos = resolveTextPos(start)
      const endPos = resolveTextPos(end)
      if (!startPos || !endPos) {
        if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'range-out-of-bounds', tupleIndex: tupleIdx, start, end })
        continue
      }
      let runtimeName = scopeRuntimeNames[scopeIdx] || styleNames?.[scopeIdx]
      if (!runtimeName) {
        runtimeName = runtimeScopeNameCache.get(scopeName)
        if (!runtimeName) {
          runtimeName = getRuntimeScopeName(scopeName, variantKey)
          runtimeScopeNameCache.set(scopeName, runtimeName)
        }
      }
      let ranges = blockScopeRanges.get(runtimeName)
      // Equal offsets alone cannot identify a range after the DOM has been replaced.
      let range = cached?.scopeRanges.get(runtimeName)?.[ranges?.length ?? 0]
      if (!range || range.startContainer !== startPos.node || range.startOffset !== startPos.offset ||
        range.endContainer !== endPos.node || range.endOffset !== endPos.offset) {
        try {
          range = doc.createRange()
          range.setStart(startPos.node, startPos.offset)
          range.setEnd(endPos.node, endPos.offset)
        } catch (e) {
          if (emitDiag) emitDiag({ type: 'range-skip', blockId, reason: 'range-create-failed', tupleIndex: tupleIdx })
          continue
        }
      }
      if (!scopeRuntimeNames[scopeIdx]) {
        scopeRuntimeNames[scopeIdx] = runtimeName
        appliedNames?.add(runtimeName)
      }
      if (!ranges) {
        ranges = []
        blockScopeRanges.set(runtimeName, ranges)
      }
      ranges.push(range)
      appliedRanges++
    }

    const names = appliedNames || blockScopeRanges
    if (names.size) {
      pre.setAttribute(customHighlightAppliedAttr, Array.from(names.keys()).join(' '))
      appliedBlocks++
    } else {
      pre.removeAttribute(customHighlightAppliedAttr)
      if (emitDiag) emitDiag({ type: 'block-skip', blockId, reason: 'no-valid-ranges' })
    }
    if (nextBlocks) {
      nextBlocks.set(codeEl, {
        pre,
        blockId,
        variantKey,
        payloadDigest,
        styleNames,
        scriptPayload,
        textSnapshot,
        firstRef,
        lastRef,
        scopeRanges: blockScopeRanges,
        firstRange: blockScopeRanges.values().next().value?.[0],
        appliedRangeCount: appliedRanges - rangeCountBeforeBlock,
      })
    }
  }

  if (incremental) {
    if (reusedBlocks === codeNodes.length && prevBlocks.size === reusedBlocks &&
      prevState.colorScheme === resolvedColorScheme && prevState.payloadDigest === options.payloadDigest) {
      prevState.scriptCache = scriptCache
      prevState.stylePlan = scriptCache && stylePlan
      if (emitDiag) emitDiag({ type: 'runtime-skip', reason: 'unchanged' })
      return { appliedBlocks: 0, appliedRanges: 0, skipped: true, reason: 'unchanged' }
    }
    allScopeRanges = collectScopeRanges(nextBlocks)
    if (prevState?.scopeRanges) {
      for (const name of prevState.scopeRanges.keys()) {
        if (!allScopeRanges.has(name)) CSS.highlights.delete(name)
      }
    }
  }
  for (const [name, ranges] of allScopeRanges) {
    if (incremental && sameArray(prevState?.scopeRanges?.get(name), ranges)) continue
    CSS.highlights.set(name, new Highlight(...ranges))
  }
  const css = stylePlan ? renderScopeRules(stylePlan.rules, allScopeRanges) : ''
  const styleTag = syncScopeStyles(doc, prevState?.styleTag, css)
  if (incremental) {
    const state = prevBlocks ? prevState : {}
    state.styleTag = styleTag
    updateBlockObserver(state, nextBlocks, Observer)
    state.scriptCache = scriptCache
    state.stylePlan = scriptCache && stylePlan
    state.scopeRanges = allScopeRanges
    state.colorScheme = resolvedColorScheme
    state.payloadDigest = options.payloadDigest
    runtimeApplyStateByRoot.set(queryRoot, state)
  } else {
    runtimeApplyStateByRoot.set(queryRoot, { styleTag, names: Array.from(allScopeRanges.keys()) })
  }
  return { appliedBlocks, appliedRanges }
}

const inactiveObserver = (reason, applyNow = () => ({ appliedBlocks: 0, appliedRanges: 0, reason })) => ({
  supported: false,
  reason,
  observe: () => 0,
  disconnect: () => {},
  applyNow,
})

const observeCustomHighlights = (root, options = {}) => {
  const scopeRoot = root || (typeof document !== 'undefined' ? document : null)
  if (!scopeRoot) return inactiveObserver('no-document')

  const applyOptions = options.applyOptions && typeof options.applyOptions === 'object' ? options.applyOptions : {}
  const runtimeApplyOptions = (typeof options.matchMedia === 'function' && typeof applyOptions.matchMedia !== 'function')
    ? Object.assign({}, applyOptions, { matchMedia: options.matchMedia })
    : applyOptions
  const ObserverCtor =
    (typeof options.IntersectionObserver === 'function' && options.IntersectionObserver) ||
    ((typeof IntersectionObserver !== 'undefined') ? IntersectionObserver : null)
  if (typeof ObserverCtor !== 'function') {
    return inactiveObserver('observer-unsupported', () => applyCustomHighlights(scopeRoot, runtimeApplyOptions))
  }

  const queryRoot = getRuntimeQueryRoot(scopeRoot)
  if (!queryRoot) return inactiveObserver('invalid-root')

  const selector = String(options.selector || customHighlightPreSelector)
  const once = options.once !== false
  let isDisposed = false
  let isObserverStopped = false
  let hasApplied = false
  let removeColorSchemeListener = null
  const applyNow = () => {
    const result = applyCustomHighlights(queryRoot, runtimeApplyOptions)
    hasApplied = true
    return result
  }

  const observer = new ObserverCtor((entries) => {
    // A notification queued before disconnect can arrive after the first hit.
    if (isObserverStopped || !Array.isArray(entries)) return
    let shouldApply = false
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]
      if (entry && (entry.isIntersecting || entry.intersectionRatio > 0)) {
        shouldApply = true
        break
      }
    }
    if (!shouldApply) return
    applyNow()
    if (once) {
      observer.disconnect()
      isObserverStopped = true
    }
  }, {
    root: options.root || null,
    rootMargin: options.rootMargin || '200px 0px',
    threshold: options.threshold == null ? 0 : options.threshold,
  })

  const observe = () => {
    if (isObserverStopped) return 0
    const targets = queryRoot.querySelectorAll(selector)
    for (const target of targets) observer.observe(target)
    return targets.length
  }
  const disconnect = () => {
    if (isDisposed) return
    if (removeColorSchemeListener) {
      removeColorSchemeListener()
      removeColorSchemeListener = null
    }
    observer.disconnect()
    isObserverStopped = true
    isDisposed = true
  }

  if (options.watchColorScheme === true && normalizeColorScheme(runtimeApplyOptions.colorScheme) === 'auto') {
    const doc = queryRoot.ownerDocument || queryRoot
    const queryList = getColorSchemeQuery(runtimeApplyOptions, doc)
    removeColorSchemeListener = addMediaQueryChangeListener(queryList, () => {
      if (!isDisposed && hasApplied) applyNow()
    })
  }

  if (options.autoStart !== false) observe()
  return {
    supported: true,
    observe,
    disconnect,
    applyNow,
    observer,
  }
}

const clearCustomHighlights = (root) => {
  const scopeRoot = root || (typeof document !== 'undefined' ? document : null)
  if (!scopeRoot) return { cleared: 0, reason: 'no-document' }
  if (typeof CSS === 'undefined' || !CSS.highlights) return { cleared: 0, reason: 'api-unsupported' }
  const queryRoot = getRuntimeQueryRoot(scopeRoot)
  if (!queryRoot) return { cleared: 0, reason: 'no-document' }
  return { cleared: clearAppliedHighlightNames(queryRoot) }
}

export {
  applyCustomHighlights,
  clearCustomHighlights,
  observeCustomHighlights,
}
