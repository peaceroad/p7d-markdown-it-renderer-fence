// Local comparison for dependency updates. Normal tests never read or write the snapshot.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { samples } from '../../example/src/provider-samples.js'

export const matrix = samples.map(({ lang, code }) => ({ id: 'matrix-' + lang, lang, code }))
const file = new URL('./shiki-role-baseline.json', import.meta.url)
const shiki = createRequire(import.meta.url)('shiki/package.json').version
const results = {}
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 16)

export function record(id, lang, text, candidate, metric) {
  if (Object.hasOwn(results, id)) throw new Error(`Duplicate Shiki sample ${id}`)
  // Compare expanded roles so scope numbering, whitespace ranges and adjacent
  // range coalescing do not register as changes to the visible classification.
  const roles = candidate.scopes.filter((_, i) => !/\s/u.test(text[i]))
  results[id] = {
    source: digest(lang + '\n' + text),
    roles: digest(JSON.stringify(roles)),
    total: roles.length,
    differences: metric.offsets.length,
  }
}

const score = row => (100 * (1 - row.differences / row.total)).toFixed(2) + '%'

export function compareBaseline(update) {
  const current = { shiki, samples: results }
  const count = Object.keys(results).length
  if (update) {
    fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n')
    console.log(`Saved Shiki ${shiki} baseline for ${count} samples.`)
    return
  }

  const previous = JSON.parse(fs.readFileSync(file, 'utf8'))
  console.log(`Shiki ${previous.shiki} → ${shiki} · ${count} samples`)
  let changed = 0
  let regressions = 0
  for (const id of new Set([...Object.keys(previous.samples), ...Object.keys(results)])) {
    const old = previous.samples[id]
    const next = results[id]
    if (!old || !next || old.source !== next.source) {
      const reason = !old ? 'added' : !next ? 'removed' : 'source changed'
      console.log(`  ${id} · ${reason} · no direct comparison`)
    } else {
      const roleChange = old.roles !== next.roles
      if (!roleChange && old.differences === next.differences) continue
      if (next.differences > old.differences) regressions++
      const delta = next.differences - old.differences
      console.log(`  ${id} · ${score(old)} → ${score(next)} · differences ${delta > 0 ? '+' : ''}${delta}${roleChange ? ' · roles changed' : ''}`)
    }
    changed++
  }
  console.log(`${changed} samples changed, ${regressions} with lower non-whitespace agreement.`)
  if (changed) console.log('Review changes before running npm run check:shiki -- --update')
  if (regressions) process.exitCode = 1
}
