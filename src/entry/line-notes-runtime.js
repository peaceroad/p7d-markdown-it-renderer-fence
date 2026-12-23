// Keep the CSS grid only when every right-hand note fits beside its code,
// including soft wraps. Details below the code do not count against that space.
const needsList = block => {
  const layer = block.lastElementChild
  if (!layer || block.ownerDocument.defaultView.getComputedStyle(layer).display !== 'grid') return false
  const targets = block.firstElementChild.querySelectorAll('.pre-line-has-end-note')
  const notes = layer.children
  if (targets.length !== notes.length) return true
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i].hasAttribute('data-pre-detail') ? notes[i].firstElementChild : notes[i]
    if (note.offsetHeight > targets[i].offsetHeight + 1) return true
  }
  return false
}

const selector = '.pre-wrapper-line-notes[data-pre-line-notes-layout="grid"]'

export const observeLineNotes = (root = document) => {
  const blocks = [...root.querySelectorAll(selector)]
  if (root.matches?.(selector)) blocks.unshift(root)
  if (!blocks.length) return () => {}

  const doc = blocks[0].ownerDocument
  const view = doc.defaultView
  if (!view) return () => {}
  const restore = block => {
    if (block.dataset.preLineNotesLayout === 'list') block.dataset.preLineNotesLayout = 'grid'
  }
  const fit = candidates => {
    // Batch writes on either side of one layout read across all changed fences.
    candidates.forEach(restore)
    for (const block of candidates.filter(needsList)) block.dataset.preLineNotesLayout = 'list'
  }
  const refresh = () => fit(blocks)
  doc.fonts?.addEventListener('loadingdone', refresh)
  const stop = () => {
    doc.fonts?.removeEventListener('loadingdone', refresh)
    blocks.forEach(restore)
    blocks.length = 0
  }
  if (!view.ResizeObserver) {
    refresh()
    return stop
  }

  const widths = new WeakMap()
  const pending = new Set()
  let frame
  const observer = new view.ResizeObserver(entries => {
    if (!blocks.length) return
    for (const { target, contentRect } of entries) {
      // Switching layouts changes the height. Retrying on height would loop.
      if (widths.get(target) === contentRect.width) continue
      widths.set(target, contentRect.width)
      pending.add(target)
    }
    if (pending.size && frame == null) {
      // Changing the observed height inside the callback would cause a resize loop.
      frame = view.requestAnimationFrame(() => {
        frame = undefined
        fit([...pending])
        pending.clear()
      })
    }
  })
  blocks.forEach(block => observer.observe(block))
  return () => {
    if (!blocks.length) return
    observer.disconnect()
    if (frame != null) view.cancelAnimationFrame(frame)
    pending.clear()
    stop()
  }
}
