// Keep the CSS grid only when every right-hand note fits beside its code,
// including soft wraps. Details below the code do not count against that space.
const needsList = block => {
  const layer = block.lastElementChild
  if (!layer || block.ownerDocument.defaultView.getComputedStyle(layer).display !== 'grid') return false
  const targets = block.firstElementChild.getElementsByClassName('pre-line-has-end-note')
  const notes = layer.children
  const count = notes.length
  if (targets.length !== count) return true
  for (let i = 0; i < count; i++) {
    const item = notes[i]
    const note = item.hasAttribute('data-pre-detail') ? item.firstElementChild : item
    if (note.offsetHeight > targets[i].offsetHeight + 1) return true
  }
  return false
}

const restore = block => {
  if (block.dataset.preLineNotesLayout === 'list') block.dataset.preLineNotesLayout = 'grid'
}

const fit = candidates => {
  // Measure all candidates between the two batches of layout changes.
  candidates.forEach(restore)
  const below = []
  for (const block of candidates) if (needsList(block)) below.push(block)
  for (const block of below) block.dataset.preLineNotesLayout = 'list'
}

const selector = '.pre-wrapper-line-notes[data-pre-line-notes-layout="grid"]'

const inactive = () => {}
inactive.refresh = inactive

export const observeLineNotes = (root = document) => {
  const blocks = [...root.querySelectorAll(selector)]
  if (root.matches?.(selector)) blocks.unshift(root)
  if (!blocks.length) return inactive

  const doc = blocks[0].ownerDocument
  const view = doc.defaultView
  if (!view) return inactive
  let observer, pending, frame

  const cancelPending = () => {
    if (frame == null) return
    view.cancelAnimationFrame(frame)
    frame = undefined
    pending.clear()
  }
  const refresh = () => {
    // A full pass also covers any widths already queued for the next frame.
    cancelPending()
    fit(blocks)
  }
  doc.fonts?.addEventListener('loadingdone', refresh)
  const stop = () => {
    observer?.disconnect()
    cancelPending()
    doc.fonts?.removeEventListener('loadingdone', refresh)
    blocks.forEach(restore)
    blocks.length = 0
  }
  // Keep the callable cleanup API. Hosts can remeasure after changing
  // typography or text without replacing blocks or installing an observer.
  stop.refresh = refresh
  if (!view.ResizeObserver) {
    refresh()
    return stop
  }

  const widths = new WeakMap()
  pending = new Set()
  const flush = () => {
    frame = undefined
    fit(pending)
    pending.clear()
  }
  observer = new view.ResizeObserver(entries => {
    if (!blocks.length) return
    for (const { target, contentRect } of entries) {
      // Switching layouts changes the height. Retrying on height would loop.
      if (widths.get(target) === contentRect.width) continue
      widths.set(target, contentRect.width)
      pending.add(target)
    }
    if (pending.size && frame == null) {
      // Changing the observed height inside the callback would cause a resize loop.
      frame = view.requestAnimationFrame(flush)
    }
  })
  blocks.forEach(block => observer.observe(block))
  return stop
}
