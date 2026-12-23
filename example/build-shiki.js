import { createHighlighter } from 'shiki'

// Only the bundled, finite samples pass through this build helper. A timeout
// partway through a line would silently change the checked-in HTML and ranges.
export async function createExampleHighlighter(options) {
  const shiki = await createHighlighter(options)
  return {
    ...shiki,
    codeToHtml: (code, opts) => shiki.codeToHtml(code, { ...opts, tokenizeTimeLimit: 0 }),
    codeToTokens: (code, opts) => shiki.codeToTokens(code, { ...opts, tokenizeTimeLimit: 0 }),
  }
}
