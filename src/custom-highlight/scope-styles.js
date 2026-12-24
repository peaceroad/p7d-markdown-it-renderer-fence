import { sanitizeHighlightName, uniqueHighlightName } from './scope-name.js'
import { styleToHighlightCss } from './runtime-utils.js'

export const sameArray = (previous, current, equal) => {
  if (previous === current) return true
  if (!previous || !current || previous.length !== current.length) return false
  for (let i = 0; i < current.length; i++) {
    if (equal ? !equal(previous[i], current[i]) : previous[i] !== current[i]) return false
  }
  return true
}

export const getRuntimeScopeName = (scope, variant) => {
  const base = sanitizeHighlightName(scope)
  return variant ? `${base}-v-${sanitizeHighlightName(variant)}` : base
}

// Highlight names are document-global. Reserve every public name before
// assigning suffixes. An unstyled occurrence must keep its external CSS.
export const resolveScopeStyles = (payloadMap, selectVariant, previous) => {
  const payloads = previous?.input === payloadMap ? previous.payloads : Object.values(payloadMap)
  const keys = selectVariant && payloads.map(p => Array.isArray(p?.scopes) ? selectVariant(p) : null)
  // Only private JSON can use identity. Recheck order, versions and variants.
  if (previous && sameArray(previous.payloads, payloads) && sameArray(previous.keys, keys)) return previous
  const groups = new Map()
  const names = new Map()
  const rules = new Map()
  const collect = (payload, key) => {
    const variant = key && payload.variants[key]
    const scopes = Array.isArray(variant?.scopes) ? variant.scopes : payload.scopes
    const supplied = Array.isArray(variant?.scopeStyles) ? variant.scopeStyles : payload.scopeStyles
    const styles = Array.isArray(supplied) ? supplied : null
    const row = selectVariant && styles?.length ? [] : null
    if (row) names.set(payload, row)
    for (let i = 0; i < scopes.length; i++) {
      if (!scopes[i]) continue
      const base = getRuntimeScopeName(scopes[i], key)
      const css = styles ? styleToHighlightCss(styles[i]) : ''
      let group = groups.get(base)
      if (!group) groups.set(base, group = new Map())
      // Keep one record per distinct style, shared across all matching blocks.
      let entry = group.get(css)
      if (!entry) group.set(css, entry = { name: base })
      if (row && css) row[i] = entry
    }
  }
  for (let i = 0; i < payloads.length; i++) {
    const payload = payloads[i]
    if (keys) {
      if (keys[i] != null) collect(payload, keys[i])
    } else if (Array.isArray(payload?.scopes)) {
      const variants = payload.variants && Object.keys(payload.variants)
      if (variants?.length) {
        for (const key of variants) collect(payload, key)
      } else collect(payload, '')
    }
  }
  let used
  for (const [base, group] of groups) {
    let available = !group.has('')
    for (const [css, entry] of group) {
      if (!css) continue
      if (!available) {
        // Allocate the suffix table only on an actual document-wide conflict.
        if (!used) {
          used = new Map()
          for (const name of groups.keys()) used.set(name, 1)
        }
        entry.name = uniqueHighlightName(base, used)
      }
      available = false
      rules.set(entry.name, css)
    }
  }
  for (const row of names.values()) {
    for (let i = 0; i < row.length; i++) row[i] = row[i]?.name
  }
  return { names, rules, payloads, keys, input: payloadMap }
}

export const renderScopeRules = (rules, active) => {
  let css = ''
  for (const [name, value] of rules) {
    if (!active || active.has(name)) css += `::highlight(${name}){${value};}\n`
  }
  return css
}
