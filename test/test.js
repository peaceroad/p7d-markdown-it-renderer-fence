import assert from 'assert'
import fs from 'fs'
import path from 'path'
import mdit from 'markdown-it'

import mditFigureWithPCaption from '@peaceroad/markdown-it-figure-with-p-caption'
import mditRendererFence, {
  applyCustomHighlights,
  clearCustomHighlights,
  customHighlightPayloadSchemaVersion,
  customHighlightPayloadSupportedVersions,
  getCustomHighlightPayloadMap,
  observeCustomHighlights,
  renderCustomHighlightPayloadScript,
  renderCustomHighlightScopeStyleTag,
  shouldRuntimeFallback,
} from '../index.js'
import {
  applyCustomHighlights as applyCustomHighlightsRuntimeOnly,
  clearCustomHighlights as clearCustomHighlightsRuntimeOnly,
  observeCustomHighlights as observeCustomHighlightsRuntimeOnly,
} from '../src/entry/custom-highlight-runtime.js'
import mditRendererFenceMarkup from '../src/entry/markup-highlight.js'
import { parseHtmlAttrs } from '../src/utils/attr-utils.js'
import { parsePreCodeWrapper } from '../src/utils/pre-code-wrapper-parser.js'
import mditAttrs from '@peaceroad/markdown-it-attrs'
import highlightjs from 'highlight.js'
import { createHighlighter } from 'shiki'
import { prewarmShikiHighlighter } from './custom-highlight/shiki-prewarm.js'


let opt = {}

const md = mdit({ html: true }).use(mditRendererFence).use(mditAttrs)
const mdHighlightJs = mdit({
  html: true,
  langPrefix: 'language-',
  typographer: false,
  highlight: (str, lang) => {
    if (lang && highlightjs.getLanguage(lang)) {
      try {
        return highlightjs.highlight(str, { language: lang }).value
      } catch (__) {}
    }
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, opt).use(mditAttrs)
const mdLIneEndSpan = mdit({ html: true }).use(mditRendererFence, { lineEndSpanThreshold: 8 }).use(mditAttrs)
const mdVoidTags = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'mock') return 'line1<br>\nline2\n'
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, opt).use(mditAttrs)
const mdCommentLineMismatch = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'mock') {
      return str.split('\n').map((line) => `<span>${line}</span>\n<span class="extra">X</span>`).join('\n')
    }
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, opt).use(mditAttrs)
const shikiHighlighter = await createHighlighter({
  themes: ['github-light', 'github-dark'],
  langs: ['javascript', 'typescript', 'python', 'shellscript', 'csharp', 'cpp', 'c', 'php', 'hcl'],
})
const shikiPrewarmSamples = [
  { lang: 'javascript', code: 'const a = 1\nnext\n' },
  { lang: 'typescript', code: 'type User = { id: number }\nconst u: User = { id: 1 }\n' },
  { lang: 'python', code: 'def inc(x):\n    return x + 1\n' },
  { lang: 'shellscript', code: 'name=world\necho \"$name\"\n' },
  { lang: 'csharp', code: 'public class App { public static void Main() { var x = 1; } }\n' },
  { lang: 'cpp', code: 'int main() { return 0; }\n' },
  { lang: 'c', code: 'int main(void) { return 0; }\n' },
  { lang: 'php', code: '<?php\necho 1;\n' },
  { lang: 'hcl', code: 'resource \"x\" \"y\" {}\n' },
]
prewarmShikiHighlighter(shikiHighlighter, shikiPrewarmSamples, 'github-light', { includeExplanation: true })
prewarmShikiHighlighter(shikiHighlighter, shikiPrewarmSamples, 'github-dark', { includeExplanation: true })
const mdShiki = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'javascript') {
      const html = shikiHighlighter.codeToHtml(str, {
        lang: 'javascript',
        theme: 'github-light',
        structure: 'inline',
      })
      return html.replace(/<br\s*\/?>/g, '\n')
    }
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, opt).use(mditAttrs)
const mdShikiClassic = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'javascript') {
      return shikiHighlighter.codeToHtml(str, {
        lang: 'javascript',
        theme: 'github-light',
        structure: 'classic',
      })
    }
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, opt).use(mditAttrs)
const mdShikiClassicPass = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'javascript') {
      return shikiHighlighter.codeToHtml(str, {
        lang: 'javascript',
        theme: 'github-light',
        structure: 'classic',
      })
    }
    return md.utils.escapeHtml(str)
  }
}).use(mditRendererFence, { useHighlightPre: true }).use(mditAttrs)
const mdMarkupPreAttrs = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang === 'edge-quoted') {
      return `<pre data-title="a > b"><code data-tip="x > y">${str}</code></pre>`
    }
    if (lang === 'edge-variants') {
      return `<pre data-a=alpha data-b='x > y'><code data-c="1" data-d='two words'>${str}</code></pre>`
    }
    if (lang === 'edge-bool') {
      return `<pre data-flag disabled style="color:red"><code data-x="from-highlight" readonly style="font-weight:700">${str}</code></pre>`
    }
    return md.utils.escapeHtml(str)
  },
}).use(mditRendererFence, { useHighlightPre: true }).use(mditAttrs)
const mdApiCustom = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'custom',
    getRanges: (code) => ({
      ranges: [
        { scope: 'keyword.control.flow.js', start: 0, end: Math.min(5, code.length) },
      ],
    }),
  },
}).use(mditAttrs)
const mdApiCustomAlias = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'custom-highlight-api',
  customHighlight: {
    provider: 'custom',
    getRanges: (code) => ({
      ranges: [
        { scope: 'keyword.control.flow.js', start: 0, end: Math.min(5, code.length) },
      ],
    }),
  },
}).use(mditAttrs)
const mdApiFallbackPlain = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'custom',
    getRanges: () => {
      throw new Error('provider failed')
    },
    fallback: 'plain',
  },
}).use(mditAttrs)
const mdApiFallbackMarkup = mdit({
  html: true,
  langPrefix: 'language-',
  highlight: (str, lang) => {
    if (lang && highlightjs.getLanguage(lang)) {
      try {
        return highlightjs.highlight(str, { language: lang }).value
      } catch (__) {}
    }
    return md.utils.escapeHtml(str)
  },
}).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'custom',
    getRanges: () => {
      throw new Error('provider failed')
    },
    fallback: 'markup',
  },
}).use(mditAttrs)
const mdApiInlineScript = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'custom',
    transport: 'inline-script',
    getRanges: (code) => ({
      ranges: [
        ['keyword.control.flow.js', 0, Math.min(5, code.length)],
      ],
    }),
  },
}).use(mditAttrs)
const mdApiShikiProvider = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: 'github-light',
  },
}).use(mditAttrs)
const mdApiShikiProviderMultiTheme = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: {
      light: 'github-light',
      dark: 'github-dark',
      default: 'light',
    },
    shikiScopeMode: 'color',
  },
}).use(mditAttrs)
const mdApiShikiProviderMissingHighlighter = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
  },
}).use(mditAttrs)
const mdApiShikiProviderNoStyles = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: 'github-light',
    includeScopeStyles: false,
  },
}).use(mditAttrs)
const mdApiShikiProviderRole = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: 'github-light',
    includeScopeStyles: false,
    shikiScopeMode: 'role',
  },
}).use(mditAttrs)
const mdApiShikiProviderRoleClassifier = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: 'github-light',
    includeScopeStyles: false,
    shikiScopeMode: 'role',
    shikiRoleClassifier: (rawScope) => {
      const text = String(rawScope || '')
      if (text.includes('entity.name.function')) return 'fn'
      if (text.includes('constant.numeric')) return 'num'
      return null
    },
  },
}).use(mditAttrs)
const mdApiShikiProviderRoleLangResolver = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: {
      codeToTokens: () => ([
        [
          { content: 'const', explanation: [{ scopes: ['source.js'] }] },
          { content: ' value', explanation: [{ scopes: ['source.js'] }] },
        ],
      ]),
      getLoadedLanguages: () => ['javascript', 'js'],
      getLanguage: (name) => ({ name: (name === 'js') ? 'javascript' : String(name || '') }),
    },
    includeScopeStyles: false,
    shikiScopeMode: 'role',
  },
}).use(mditAttrs)
const mdApiShikiProviderRoleLangResolverHook = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: {
      codeToTokens: () => ([
        [
          { content: 'const' },
          { content: ' value' },
        ],
      ]),
      getLoadedLanguages: () => ['javascript', 'js'],
      getLanguage: (name) => ({ name: (name === 'js') ? 'javascript' : String(name || '') }),
    },
    includeScopeStyles: false,
    shikiScopeMode: 'role',
    shikiRoleLangResolver: (lang) => {
      if (lang === 'x-unknown') return 'javascript'
      return null
    },
  },
}).use(mditAttrs)
const mdApiShikiProviderScopeModeSemantic = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'shiki',
    highlighter: shikiHighlighter,
    theme: 'github-light',
    includeScopeStyles: false,
    shikiScopeMode: 'semantic',
  },
}).use(mditAttrs)
const mdApiHljsProvider = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
  highlightRenderer: 'api',
  customHighlight: {
    provider: 'hljs',
    hljsHighlight: (code, lang) => {
      const target = (lang && highlightjs.getLanguage(lang)) ? lang : 'plaintext'
      return highlightjs.highlight(code, { language: target })
    },
  },
}).use(mditAttrs)

let __dirname = path.dirname(new URL(import.meta.url).pathname)
const isWindows = (process.platform === 'win32')
if (isWindows) {
  __dirname = __dirname.replace(/^\/+/, '').replace(/\//g, '\\')
}

const testData = {
  noOption: __dirname + path.sep +  'examples.txt',
  highlightjs: __dirname + path.sep +  'examples-highlightjs.txt',
  sampComment: __dirname + path.sep + 'example-samp-comment.txt',
  linesEmphasis: __dirname + path.sep +  'example-lines-emphasis.txt',
  lineEndSpan: __dirname + path.sep +  'example-line-end-span.txt',
  startInvalid: __dirname + path.sep + 'example-start-invalid.txt',
  lineNumberAdvanced: __dirname + path.sep + 'example-line-number-advanced.txt',
  lineNotes: __dirname + path.sep + 'example-line-notes.txt',
  commentLineMismatch: __dirname + path.sep + 'example-comment-line-mismatch.txt',
  voidTags: __dirname + path.sep + 'example-void-tags.txt',
  markupPreAttrs: __dirname + path.sep + 'example-markup-pre-attrs.txt',
  shiki: __dirname + path.sep + 'examples-shiki.txt',
  shikiClassic: __dirname + path.sep + 'examples-shiki-classic.txt',
  shikiClassicPass: __dirname + path.sep + 'examples-shiki-classic-pass.txt',
}
const customHighlightData = {
  apiEnvBasicMd: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-env-basic.md',
  apiEnvBasicHtml: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-env-basic.html',
  apiEnvBasicPayload: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-env-basic.payload.json',
  apiFallbackPlainMd: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-fallback-plain.md',
  apiFallbackPlainHtml: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-fallback-plain.html',
  apiFallbackMarkupMd: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-fallback-markup.md',
  apiFallbackMarkupHtml: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-fallback-markup.html',
  apiInlineScriptMd: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-inline-script.md',
  apiInlineScriptHtml: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-inline-script.html',
  apiShikiProviderMd: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-shiki-provider.md',
  apiShikiProviderHtml: __dirname + path.sep + 'custom-highlight' + path.sep + 'api-shiki-provider.html',
}

const getTestData = (pat) => {
  let ms = [];
  if(!fs.existsSync(pat)) {
    console.log('No exist: ' + pat)
    return ms
  }
  const exampleCont = fs.readFileSync(pat, 'utf-8').trim();

  let ms0 = exampleCont.split(/\n*\[Markdown\]\n/);
  let n = 1;
  while(n < ms0.length) {
    let mhs = ms0[n].split(/\n+\[HTML[^\]]*?\]\n/);
    let i = 1;
    while (i < 2) {
      if (mhs[i] === undefined) {
        mhs[i] = '';
      } else {
        mhs[i] = mhs[i].replace(/$/,'\n');
      }
      i++;
    }
    ms[n] = {
      "markdown": mhs[0],
      "html": mhs[1],
    };
    n++;
  }
  return ms
}

const runTest = (process, pat, pass, testId) => {
  console.log('===========================================================')
  console.log(pat)
  let ms = getTestData(pat)
  if (ms.length === 0) return
  let n = 1;
  let end = ms.length - 1
  if(testId) {
    if (testId[0]) n = testId[0]
    if (testId[1]) {
      if (ms.length >= testId[1]) {
        end = testId[1]
      }
    }
  }
  //console.log(n, end)

  while(n <= end) {
    if (!ms[n]
    //|| n != 14
    ) {
      n++
      continue
    }

    const m = ms[n].markdown;
    const h = process.render(m)
    console.log('Test: ' + n + ' >>>');
    try {
      assert.strictEqual(h, ms[n].html);
    } catch(e) {
      pass = false
      //console.log('Test: ' + n + ' >>>');
      //console.log(opt);
      console.log(ms[n].markdown);
      console.log('incorrect:');
      console.log('H: ' + h +'C: ' + ms[n].html);
    }
    n++;
  }
  return pass
}

const readTextFile = (pat) => {
  if (!fs.existsSync(pat)) throw new Error(`No exist: ${pat}`)
  return fs.readFileSync(pat, 'utf-8')
}

const runApiFixture = ({ label, mdInstance, markdownPath, htmlPath, payloadPath, verify }) => {
  console.log('===========================================================')
  console.log(label)
  try {
    const markdown = readTextFile(markdownPath)
    const expectedHtml = readTextFile(htmlPath)
    const env = {}
    const actualHtml = mdInstance.render(markdown, env)
    assert.strictEqual(actualHtml, expectedHtml)
    if (payloadPath) {
      const expectedPayload = JSON.parse(readTextFile(payloadPath))
      assert.ok(env.rendererFenceCustomHighlights)
      assert.ok(env.rendererFenceCustomHighlights['hl-1'])
      assert.deepStrictEqual(env.rendererFenceCustomHighlights['hl-1'], expectedPayload)
    }
    if (typeof verify === 'function') verify(env, actualHtml)
    console.log('Test: ' + label + ' >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const withMockHighlightApi = (run) => {
  const prevCss = globalThis.CSS
  const prevHighlight = globalThis.Highlight
  const prevRange = globalThis.Range
  const store = new Map()
  let setCount = 0
  let deleteCount = 0
  globalThis.CSS = {
    highlights: {
      set: (name, value) => {
        setCount++
        store.set(name, value)
      },
      has: (name) => store.has(name),
      delete: (name) => {
        deleteCount++
        store.delete(name)
      },
    },
  }
  globalThis.Highlight = class MockHighlight {
    constructor(...ranges) {
      this.ranges = ranges
    }
  }
  globalThis.Range = class MockRange {}
  try {
    return run({
      store,
      getSetCount: () => setCount,
      getDeleteCount: () => deleteCount,
      resetCounts: () => {
        setCount = 0
        deleteCount = 0
      },
    })
  } finally {
    if (prevCss === undefined) delete globalThis.CSS
    else globalThis.CSS = prevCss
    if (prevHighlight === undefined) delete globalThis.Highlight
    else globalThis.Highlight = prevHighlight
    if (prevRange === undefined) delete globalThis.Range
    else globalThis.Range = prevRange
  }
}

const createMockRuntimeRoot = () => {
  const byId = new Map()
  const headNodes = []
  const documentElementNodes = []
  let aggregateScriptId = 'pre-highlight-data'
  const aggregateScript = {
    textContent: '{}',
    getAttribute: (name) => (name === 'id' ? aggregateScriptId : null),
  }
  const inlineScripts = []
  const blocks = []
  let walkerCallCount = 0
  const doc = {
    head: {
      appendChild: (node) => {
        headNodes.push(node)
        if (node && node.id) byId.set(node.id, node)
        node.remove = () => {
          headNodes.splice(headNodes.indexOf(node), 1)
          byId.delete(node.id)
        }
      },
    },
    documentElement: {
      appendChild: (node) => {
        documentElementNodes.push(node)
        if (node && node.id) byId.set(node.id, node)
      },
    },
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => ({ tagName: String(tag || '').toUpperCase(), id: '', textContent: '' }),
    createRange: () => ({
      setStart(node, offset) {
        this.startContainer = node
        this.startOffset = offset
      },
      setEnd(node, offset) {
        this.endContainer = node
        this.endOffset = offset
      },
    }),
    createTreeWalker: (node) => {
      walkerCallCount++
      const textNodes = Array.isArray(node.__textNodes) ? node.__textNodes : []
      let idx = 0
      return {
        nextNode: () => {
          if (idx >= textNodes.length) return null
          return textNodes[idx++]
        },
      }
    },
  }
  const root = {
    ownerDocument: doc,
    querySelectorAll: (selector) => {
      if (selector === 'script[type="application/json"][id], script[type="application/json"][data-pre-highlight]') return [aggregateScript, ...inlineScripts]
      if (selector.includes('script[type="application/json"][data-pre-highlight]')) return inlineScripts
      if (selector.includes('pre[data-pre-highlight] > code')) return blocks.map((pre) => pre.codeEl)
      if (selector === 'pre[data-pre-highlight]') return blocks
      if (selector === 'pre[data-pre-highlight-applied]') return blocks.filter((pre) => pre.getAttribute('data-pre-highlight-applied'))
      return []
    },
  }

  const setPayloadMap = (payloadMap, scriptId = 'pre-highlight-data') => {
    aggregateScriptId = String(scriptId)
    aggregateScript.textContent = JSON.stringify(payloadMap || {})
  }
  const setInlinePayload = (payloadById) => {
    inlineScripts.length = 0
    if (!payloadById || typeof payloadById !== 'object') return
    for (const [id, payload] of Object.entries(payloadById)) {
      inlineScripts.push({
        textContent: JSON.stringify(payload),
        getAttribute: (name) => (name === 'data-pre-highlight' ? id : null),
      })
    }
  }
  const setBlocks = (items) => {
    blocks.length = 0
    for (const item of items) {
      const textNode = { ownerDocument: doc, nodeValue: item.text }
      const codeEl = { ownerDocument: doc, parentElement: null, __textNodes: [textNode] }
      Object.defineProperty(codeEl, 'firstChild', {
        get() {
          return this.__textNodes[0] || null
        },
      })
      Object.defineProperty(codeEl, 'lastChild', {
        get() {
          return this.__textNodes.length ? this.__textNodes[this.__textNodes.length - 1] : null
        },
      })
      Object.defineProperty(codeEl, 'textContent', {
        get() {
          let out = ''
          for (let i = 0; i < this.__textNodes.length; i++) out += this.__textNodes[i].nodeValue || ''
          return out
        },
      })
      const attrs = { 'data-pre-highlight': item.id }
      const pre = {
        ownerDocument: doc,
        codeEl,
        attrs,
        getAttribute: (name) => (Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null),
        setAttribute: (name, value) => {
          attrs[name] = String(value)
        },
        removeAttribute: (name) => {
          delete attrs[name]
        },
      }
      codeEl.parentElement = pre
      blocks.push(pre)
    }
  }
  const getStyleText = () => {
    const node = byId.get('pre-highlight-style')
    return node ? node.textContent : ''
  }
  const getWalkerCallCount = () => walkerCallCount
  const resetWalkerCallCount = () => {
    walkerCallCount = 0
  }

  return {
    root,
    doc,
    setBlocks,
    setPayloadMap,
    setInlinePayload,
    inlineScripts,
    blocks,
    getStyleText,
    headNodes,
    documentElementNodes,
    getWalkerCallCount,
    resetWalkerCallCount,
  }
}

const runRuntimeApiReapplyTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-reapply')
  try {
    withMockHighlightApi(({ store }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
          scopeStyles: [{ color: '#ff0000' }],
        },
      })

      const first = applyCustomHighlights(runtime.root)
      assert.deepStrictEqual(first, { appliedBlocks: 1, appliedRanges: 1 })
      const firstApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(firstApplied)
      assert.ok(store.has(firstApplied))
      assert.ok(runtime.getStyleText().includes('::highlight('))

      runtime.blocks[0].setAttribute('data-pre-highlight', 'hl-2')
      runtime.blocks[0].codeEl.__textNodes = [{ ownerDocument: runtime.doc, nodeValue: 'let value' }]
      runtime.setPayloadMap({
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 9,
          scopes: ['hl-identifier'],
          ranges: [[0, 4, 9]],
          scopeStyles: [{ color: '#00aa00' }],
        },
      })

      const second = applyCustomHighlights(runtime.root)
      assert.deepStrictEqual(second, { appliedBlocks: 1, appliedRanges: 1 })
      const secondApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(secondApplied)
      assert.notStrictEqual(secondApplied, firstApplied)
      assert.ok(!store.has(firstApplied))
      assert.ok(store.has(secondApplied))

      const cleared = clearCustomHighlights(runtime.root)
      assert.strictEqual(cleared.cleared, 1)

      assert.ok(!store.has(secondApplied))
    })
    console.log('Test: custom-highlight-runtime-reapply >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimePayloadScriptIdTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-payload-script-id')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-11', text: 'throw 2' }])
      runtime.setPayloadMap({
        'hl-11': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 7,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      }, 'payload:id with spaces')
      const result = applyCustomHighlights(runtime.root, { dataScriptId: 'payload:id with spaces' })
      assert.deepStrictEqual(result, { appliedBlocks: 1, appliedRanges: 1 })
    })
    console.log('Test: custom-highlight-runtime-payload-script-id >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeInvalidRootTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-invalid-root')
  try {
    withMockHighlightApi(() => {
      assert.deepStrictEqual(
        applyCustomHighlights({}),
        { appliedBlocks: 0, appliedRanges: 0, reason: 'no-document' },
      )
      assert.deepStrictEqual(
        clearCustomHighlights({}),
        { cleared: 0, reason: 'no-document' },
      )
      for (const [handle, reason] of [
        [observeCustomHighlights(null), 'no-document'],
        [observeCustomHighlights({}, { IntersectionObserver: class {} }), 'invalid-root'],
      ]) {
        assert.strictEqual(handle.reason, reason)
        assert.strictEqual(handle.supported, false)
        assert.strictEqual(handle.observe(), 0)
        assert.deepStrictEqual(handle.applyNow(), { appliedBlocks: 0, appliedRanges: 0, reason })
        handle.disconnect()
      }
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'x' }])
      const payloadMap = { 'hl-1': { v: 1, scopes: ['keyword'], ranges: [[0, 0, 1]] } }
      const manual = observeCustomHighlights(runtime.root, { applyOptions: { payloadMap } })
      assert.strictEqual(manual.reason, 'observer-unsupported')
      assert.deepStrictEqual(manual.applyNow(), { appliedBlocks: 1, appliedRanges: 1 })
    })
    console.log('Test: custom-highlight-runtime-invalid-root >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeInlineScriptTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-inline-script')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-10', text: 'return 1' }])
      runtime.setPayloadMap({})
      runtime.setInlinePayload({
        'hl-10': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 8,
          scopes: ['hl-keyword'],
          ranges: [[0, 7, 8], [0, 0, 6]],
          scopeStyles: [],
        },
      })
      const result = applyCustomHighlights(runtime.root)
      assert.deepStrictEqual(result, { appliedBlocks: 1, appliedRanges: 2 })
      const applied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(applied)
      const cleared = clearCustomHighlights(runtime.root)
      assert.strictEqual(cleared.cleared, 1)
    })
    console.log('Test: custom-highlight-runtime-inline-script >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeIncrementalSkipTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-incremental-skip')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      })
      const first = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(first, { appliedBlocks: 1, appliedRanges: 1 })
      const second = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(second, { appliedBlocks: 0, appliedRanges: 0, skipped: true, reason: 'unchanged' })
      const revised = { incremental: true, payloadDigest: 'revision-2' }
      assert.deepStrictEqual(applyCustomHighlights(runtime.root, revised), first)
      assert.deepStrictEqual(applyCustomHighlights(runtime.root, revised), second)
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 6, 11]],
        },
      })
      const third = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(third, { appliedBlocks: 1, appliedRanges: 1 })
    })
    console.log('Test: custom-highlight-runtime-incremental-skip >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeScriptUpdateTest = () => {
  withMockHighlightApi(({ store }) => {
    const runtime = createMockRuntimeRoot()
    runtime.setBlocks([{ id: 'a', text: 'abc' }])
    const first = { v: 1, scopes: ['hl-a'], ranges: [[0, 0, 1]] }
    const last = { ...first, ranges: [[0, 2, 3]] }
    const apply = (opts = {}) => applyCustomHighlights(runtime.root, { incremental: true, ...opts })
    const start = () => store.get('hl-a').ranges[0].startOffset

    runtime.setPayloadMap({ a: first })
    runtime.setInlinePayload({ a: last })
    assert.strictEqual(apply().appliedRanges, 1)
    assert.strictEqual(start(), 2, 'later inline script wins')
    runtime.resetWalkerCallCount()
    assert.strictEqual(apply().skipped, true)
    assert.strictEqual(runtime.getWalkerCallCount(), 0)

    const inline = runtime.inlineScripts[0]
    inline.textContent = '{'
    apply()
    assert.strictEqual(start(), 0, 'ignore a malformed replacement')
    inline.textContent = JSON.stringify(last)
    apply()
    assert.strictEqual(start(), 2)
    inline.textContent = ''
    runtime.setPayloadMap({ a: last }, 'other')
    apply()
    assert.ok(!store.has('hl-a'))
    assert.strictEqual(apply({ dataScriptId: 'other' }).appliedRanges, 1)

    // An equivalent caller-owned map may subsequently change in place.
    const payloadMap = { a: last }
    assert.strictEqual(apply({ payloadMap }).skipped, true)
    last.ranges[0][1] = 1
    apply({ payloadMap })
    assert.strictEqual(start(), 1)
    apply({ dataScriptId: 'other' })
    assert.strictEqual(start(), 2, 'script data stays independent of caller mutations')
    clearCustomHighlights(runtime.root)
    assert.strictEqual(apply({ dataScriptId: 'other' }).appliedRanges, 1)
  })
}

const runRuntimeDomReplacementTest = () => {
  withMockHighlightApi(({ store, getSetCount, resetCounts }) => {
    const runtime = createMockRuntimeRoot()
    const blocks = [{ id: 'hl-1', text: 'a b' }]
    const payload = { v: 1, scopes: ['hl-a', 'hl-b'], ranges: [[0, 0, 1], [1, 2, 3]] }
    let mediaCalls = 0
    const options = {
      payloadMap: { 'hl-1': payload },
      incremental: true,
      matchMedia() { mediaCalls++ },
    }
    const apply = () => applyCustomHighlights(runtime.root, options)
    runtime.setBlocks(blocks)
    apply()

    // The same id, text and offsets now refer to different DOM nodes.
    runtime.setBlocks(blocks)
    resetCounts()
    apply()
    assert.strictEqual(getSetCount(), 2)
    const code = runtime.blocks[0].codeEl
    assert.strictEqual(store.get('hl-a').ranges[0].startContainer, code.firstChild)

    code.__textNodes = [{ ownerDocument: runtime.doc, nodeValue: 'a b' }]
    apply()
    assert.strictEqual(store.get('hl-b').ranges[0].endContainer, code.lastChild)

    resetCounts()
    payload.ranges[0][2] = 2
    apply()
    assert.strictEqual(getSetCount(), 1)
    assert.strictEqual(store.get('hl-a').ranges[0].endOffset, 2)
    assert.strictEqual(apply().skipped, true)
    assert.strictEqual(mediaCalls, 0, 'single-theme blocks do not need the browser color scheme')
  })
}

const runRuntimeRemovedBlocksTest = () => {
  withMockHighlightApi(({ store }) => {
    for (const incremental of [true, false]) {
      const runtime = createMockRuntimeRoot()
      const payloadMap = { a: { v: 1, scopes: ['hl-a'], ranges: [[0, 0, 1]] } }
      for (const clear of [true, false]) {
        runtime.setBlocks([{ id: 'a', text: 'a' }])
        applyCustomHighlights(runtime.root, { payloadMap, incremental })
        assert.ok(store.has('hl-a'))
        runtime.setBlocks([])
        if (clear) assert.deepStrictEqual(clearCustomHighlights(runtime.root), { cleared: 1 })
        else assert.deepStrictEqual(applyCustomHighlights(runtime.root), { appliedBlocks: 0, appliedRanges: 0 })
        assert.strictEqual(store.size, 0)
      }
    }
  })
}

const runRuntimeIncrementalPartialReuseTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-incremental-partial-reuse')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([
        { id: 'hl-1', text: 'const value' },
        { id: 'hl-2', text: 'let value' },
      ])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 9,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 3]],
        },
      })
      runtime.resetWalkerCallCount()
      const first = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(first, { appliedBlocks: 2, appliedRanges: 2 })
      assert.strictEqual(runtime.getWalkerCallCount(), 2)

      runtime.blocks[1].codeEl.__textNodes = [{ ownerDocument: runtime.doc, nodeValue: 'let updated' }]
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 3]],
        },
      })
      runtime.resetWalkerCallCount()
      const second = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(second, { appliedBlocks: 2, appliedRanges: 2 })
      assert.strictEqual(runtime.getWalkerCallCount(), 1)
    })
    console.log('Test: custom-highlight-runtime-incremental-partial-reuse >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeIncrementalScopeDiffUpdateTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-incremental-scope-diff-update')
  try {
    withMockHighlightApi(({ getSetCount, getDeleteCount, resetCounts }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([
        { id: 'hl-1', text: 'const value' },
        { id: 'hl-2', text: '12345' },
      ])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'txt',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 5,
          scopes: ['hl-number'],
          ranges: [[0, 0, 5]],
        },
      })

      const first = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(first, { appliedBlocks: 2, appliedRanges: 2 })
      assert.strictEqual(getSetCount(), 2)

      resetCounts()
      runtime.blocks[1].codeEl.__textNodes = [{ ownerDocument: runtime.doc, nodeValue: '987654' }]
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'txt',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 6,
          scopes: ['hl-number'],
          ranges: [[0, 0, 6]],
        },
      })
      const second = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(second, { appliedBlocks: 2, appliedRanges: 2 })
      assert.strictEqual(getSetCount(), 1)
      assert.strictEqual(getDeleteCount(), 0)

      resetCounts()
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      })
      const third = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(third, { appliedBlocks: 1, appliedRanges: 1 })
      assert.strictEqual(getSetCount(), 0)
      assert.strictEqual(getDeleteCount(), 1)
    })
    console.log('Test: custom-highlight-runtime-incremental-scope-diff-update >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

// Names are shared by the whole document. Preserve CSS-managed and explicit
// suffixes, even when a conflict appears or disappears on a later apply.
for (const incremental of [false, true]) withMockHighlightApi(({ store }) => {
  const runtime = createMockRuntimeRoot()
  const parser = mdit().use(mditRendererFence, {
    highlightRenderer: 'api',
    customHighlight: { provider: 'custom', includeScopeStyles: true, getRanges(text) {
      const [word, color] = text.trim().split(' ')
      return [[word, 0, 1, color ? { color } : null]]
    } },
  })
  const env = {}
  const samples = ['mark red', 'mark blue', 'mark red', 'mark-2']
  parser.render(samples.map(text => '~~~js\n' + text + '\n~~~\n').join(''), env)
  const payloadMap = env.rendererFenceCustomHighlights
  runtime.setBlocks(samples.map((text, i) => ({ id: 'hl-' + (i + 1), text: text + '\n' })))
  const apply = () => applyCustomHighlights(runtime.root, { payloadMap, incremental })
  const names = () => runtime.blocks.map(pre => pre.getAttribute('data-pre-highlight-applied'))
  const check = () => {
    const css = runtime.getStyleText().trim()
    assert.equal(css, renderCustomHighlightScopeStyleTag(env).replace(/^<style[^>]*>|<\/style>$/g, '').trim())
    return css
  }
  apply()
  const initial = check()
  const [red, blue, again, reserved] = names()
  assert.equal(again, red)
  assert.equal(reserved, 'hl-mark-2')
  assert.equal(new Set([red, blue, reserved]).size, 3)
  assert.equal(store.get(red).ranges.length, 2)
  assert.ok(initial.includes('::highlight(' + red + '){color:red;}'))
  assert.ok(initial.includes('::highlight(' + blue + '){color:blue;}'))
  apply()
  assert.equal(check(), initial)
  payloadMap['hl-1'].scopeStyles = []
  apply()
  assert.equal(names()[0], 'hl-mark')
  assert.ok(!check().includes('::highlight(hl-mark){'))
  assert.ok(check().includes('::highlight(' + names()[2] + '){color:red;}'))
  delete payloadMap['hl-2'].scopeStyles
  delete payloadMap['hl-3'].scopeStyles
  apply()
  assert.equal(runtime.getStyleText(), '')
  assert.equal(renderCustomHighlightScopeStyleTag(env), '')
  assert.deepEqual(names(), ['hl-mark', 'hl-mark', 'hl-mark', reserved])
  payloadMap['hl-1'].scopeStyles = [{ color: 'green' }]
  apply()
  assert.match(check(), /color:green/)
  clearCustomHighlights(runtime.root)
  assert.equal(runtime.getStyleText(), '')
  assert.equal(store.size, 0)
})

// Private aggregate JSON can reuse a plan only while the payloads, their
// order, supported versions and selected variants still agree.
withMockHighlightApi(({ store }) => {
  const runtime = createMockRuntimeRoot()
  runtime.setBlocks([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }])
  const apply = options => applyCustomHighlights(runtime.root, { incremental: true, ...options })
  const a = { v: 1, scopes: ['shared'], ranges: [[0, 0, 1]], scopeStyles: [{ color: 'red' }] }
  const b = { ...a, v: 2, scopeStyles: [{ color: 'blue' }] }
  const base = () => store.get('shared').ranges[0].startContainer.nodeValue
  runtime.setPayloadMap({ a, b })
  apply()
  const original = runtime.getStyleText()
  assert.equal(base(), 'A')
  assert.equal(apply().skipped, true)
  assert.equal(runtime.getStyleText(), original)
  apply({ supportedVersion: 2 })
  assert.equal(base(), 'B')
  assert.doesNotMatch(runtime.getStyleText(), /color:red;/)
  runtime.setPayloadMap({ b, a })
  apply()
  assert.equal(base(), 'B')
  assert.match(runtime.getStyleText(), /highlight\(shared\)\{color:blue;/)
  const themed = { ...a, variants: { light: {}, dark: { scopeStyles: [{ color: 'green' }] } } }
  runtime.setPayloadMap({ a: themed })
  apply({ colorScheme: 'light' })
  assert.match(runtime.getStyleText(), /shared-v-light\)\{color:red;/)
  apply({ colorScheme: 'dark' })
  assert.match(runtime.getStyleText(), /shared-v-dark\)\{color:green;/)
  assert.doesNotMatch(runtime.getStyleText(), /color:red;/)
  const server = renderCustomHighlightScopeStyleTag({ rendererFenceCustomHighlights: { a: themed } })
  assert.match(server, /shared-v-light\)\{color:red;/)
  assert.match(server, /shared-v-dark\)\{color:green;/)
  runtime.setBlocks([])
  apply()
  assert.equal(runtime.getStyleText(), '')
})

const runRuntimeStyleUpdateSameNameTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-style-update-same-name')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
          scopeStyles: [{ color: '#111111' }],
        },
      })

      const first = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(first, { appliedBlocks: 1, appliedRanges: 1 })
      assert.ok(runtime.getStyleText().includes('#111111'))

      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
          scopeStyles: [{ color: '#222222' }],
        },
      })
      const second = applyCustomHighlights(runtime.root, { incremental: true })
      assert.deepStrictEqual(second, { appliedBlocks: 1, appliedRanges: 1 })
      assert.ok(runtime.getStyleText().includes('#222222'))
    })
    console.log('Test: custom-highlight-runtime-style-update-same-name >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeColorSchemeVariantTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-color-scheme-variant')
  try {
    withMockHighlightApi(({ store }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'shiki',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
          scopeStyles: [{ color: '#111111' }],
          defaultVariant: 'light',
          variants: {
            light: {},
            dark: {
              scopeStyles: [{ color: '#eeeeee' }],
            },
          },
        },
      })

      const first = applyCustomHighlights(runtime.root, { incremental: true, colorScheme: 'light' })
      assert.deepStrictEqual(first, { appliedBlocks: 1, appliedRanges: 1 })
      const lightApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(lightApplied)
      assert.ok(lightApplied.includes('-v-light'))
      assert.ok(runtime.getStyleText().includes('#111111'))
      assert.ok(store.has(lightApplied))

      const second = applyCustomHighlights(runtime.root, { incremental: true, colorScheme: 'dark' })
      assert.deepStrictEqual(second, { appliedBlocks: 1, appliedRanges: 1 })
      const darkApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(darkApplied)
      assert.ok(darkApplied.includes('-v-dark'))
      assert.notStrictEqual(darkApplied, lightApplied)
      assert.ok(runtime.getStyleText().includes('#eeeeee'))
      assert.ok(!store.has(lightApplied))
      assert.ok(store.has(darkApplied))

      const third = applyCustomHighlights(runtime.root, { incremental: true, colorScheme: 'dark' })
      assert.deepStrictEqual(third, { appliedBlocks: 0, appliedRanges: 0, skipped: true, reason: 'unchanged' })
    })
    console.log('Test: custom-highlight-runtime-color-scheme-variant >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeVersionPolicyTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-version-policy')
  try {
    withMockHighlightApi(() => {
      const futureVersion = customHighlightPayloadSchemaVersion + 1
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: futureVersion,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      })
      const strict = applyCustomHighlights(runtime.root, { strictVersion: true })
      assert.deepStrictEqual(strict, { appliedBlocks: 0, appliedRanges: 0 })
      assert.deepStrictEqual(applyCustomHighlights(runtime.root, { supportedVersion: futureVersion }),
        { appliedBlocks: 1, appliedRanges: 1 })
      const strictWithCustomAccepted = applyCustomHighlights(runtime.root, {
        strictVersion: true,
        supportedVersion: futureVersion,
        supportedVersions: [futureVersion],
      })
      assert.deepStrictEqual(strictWithCustomAccepted, { appliedBlocks: 0, appliedRanges: 0 })
      const customAccepted = applyCustomHighlights(runtime.root, {
        incremental: true,
        supportedVersions: [futureVersion],
      })
      assert.deepStrictEqual(customAccepted, { appliedBlocks: 1, appliedRanges: 1 })
      const rejected = applyCustomHighlights(runtime.root, { incremental: true, strictVersion: true })
      assert.deepStrictEqual(rejected, { appliedBlocks: 0, appliedRanges: 0 })
      assert.strictEqual(runtime.blocks[0].getAttribute('data-pre-highlight-applied'), null)
    })
    console.log('Test: custom-highlight-runtime-version-policy >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeOnlyEntryParityTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-only-entry')
  try {
    assert.strictEqual(applyCustomHighlightsRuntimeOnly, applyCustomHighlights)
    assert.strictEqual(observeCustomHighlightsRuntimeOnly, observeCustomHighlights)
    assert.strictEqual(clearCustomHighlightsRuntimeOnly, clearCustomHighlights)
    console.log('Test: custom-highlight-runtime-only-entry >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeDiagnosticsHookTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-diagnostics-hook')
  try {
    withMockHighlightApi(() => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([
        { id: 'hl-1', text: 'const value' },
        { id: 'hl-2', text: 'short' },
        { id: 'hl-3', text: 'noop' },
        { id: 'hl-4', text: 'abc' },
      ])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
        'hl-2': {
          v: 1,
          engine: 'custom',
          lang: 'txt',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 999,
          scopes: ['hl-text'],
          ranges: [[0, 0, 5]],
        },
        'hl-4': {
          v: 1,
          engine: 'custom',
          lang: 'txt',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 3,
          scopes: ['hl-text'],
          ranges: [
            [0, 1],
            [2, 0, 1],
          ],
        },
      })
      const diagnostics = []
      const result = applyCustomHighlights(runtime.root, {
        onRuntimeDiagnostic: (data) => diagnostics.push(data),
      })
      assert.deepStrictEqual(result, { appliedBlocks: 1, appliedRanges: 1 })
      assert.ok(diagnostics.some((d) => d.type === 'block-skip' && d.blockId === 'hl-2' && d.reason === 'text-length-mismatch'))
      assert.ok(diagnostics.some((d) => d.type === 'block-skip' && d.blockId === 'hl-3' && d.reason === 'missing-payload'))
      assert.ok(diagnostics.some((d) => d.type === 'range-skip' && d.blockId === 'hl-4' && d.reason === 'invalid-tuple'))
      assert.ok(diagnostics.some((d) => d.type === 'range-skip' && d.blockId === 'hl-4' && d.reason === 'invalid-scope-index'))
      assert.ok(diagnostics.some((d) => d.type === 'block-skip' && d.blockId === 'hl-4' && d.reason === 'no-valid-ranges'))
    })
    console.log('Test: custom-highlight-runtime-diagnostics-hook >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeLazyObserverTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-lazy-observer')
  const prevObserver = globalThis.IntersectionObserver
  let observerInstance = null
  globalThis.IntersectionObserver = class MockIntersectionObserver {
    constructor(callback, opt) {
      this.callback = callback
      this.options = opt
      this.targets = []
      this.disconnected = false
      observerInstance = this
    }
    observe(target) {
      this.targets.push(target)
    }
    disconnect() {
      this.disconnected = true
    }
    trigger(entries) {
      this.callback(entries)
    }
  }
  try {
    withMockHighlightApi(({ store }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      })
      const lazy = observeCustomHighlights(runtime.root, {
        autoStart: true,
        once: true,
        rootMargin: '120px',
        threshold: [0, 0.5],
      })
      assert.strictEqual(lazy.supported, true)
      assert.strictEqual(observerInstance.options.rootMargin, '120px')
      assert.deepStrictEqual(observerInstance.options.threshold, [0, 0.5])
      assert.strictEqual(observerInstance.targets.length, 1)
      observerInstance.trigger([{ target: runtime.blocks[0], isIntersecting: false, intersectionRatio: 0 }])
      assert.strictEqual(runtime.blocks[0].getAttribute('data-pre-highlight-applied'), null)
      observerInstance.trigger([{ target: runtime.blocks[0], isIntersecting: true, intersectionRatio: 1 }])
      const appliedName = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(appliedName)
      assert.ok(store.has(appliedName))
      assert.strictEqual(observerInstance.disconnected, true)
      const firstHighlight = store.get(appliedName)
      assert.strictEqual(lazy.observe(), 0)
      observerInstance.trigger([{ target: runtime.blocks[0], isIntersecting: true }])
      assert.strictEqual(store.get(appliedName), firstHighlight, 'queued intersection after once')
      assert.deepStrictEqual(lazy.applyNow(), { appliedBlocks: 1, appliedRanges: 1 })
    })
    console.log('Test: custom-highlight-runtime-lazy-observer >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  } finally {
    if (prevObserver === undefined) delete globalThis.IntersectionObserver
    else globalThis.IntersectionObserver = prevObserver
  }
}

const runRuntimeLazyObserverColorSchemeWatchTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-lazy-observer-color-scheme-watch')
  const prevObserver = globalThis.IntersectionObserver
  let observerInstance = null
  globalThis.IntersectionObserver = class MockIntersectionObserver {
    constructor(callback, opt) {
      this.callback = callback
      this.options = opt
      this.targets = []
      this.disconnected = false
      observerInstance = this
    }
    observe(target) {
      this.targets.push(target)
    }
    disconnect() {
      this.disconnected = true
    }
    trigger(entries) {
      this.callback(entries)
    }
  }
  try {
    withMockHighlightApi(({ store }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      runtime.setPayloadMap({
        'hl-1': {
          v: 1,
          engine: 'shiki',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
          scopeStyles: [{ color: '#111111' }],
          defaultVariant: 'light',
          variants: {
            light: {},
            dark: {
              scopeStyles: [{ color: '#eeeeee' }],
            },
          },
        },
      })

      const listeners = new Set()
      const mql = {
        matches: false,
        addEventListener: (type, fn) => {
          if (type === 'change') listeners.add(fn)
        },
        removeEventListener: (type, fn) => {
          if (type === 'change') listeners.delete(fn)
        },
        trigger: () => {
          for (const fn of listeners) fn({ matches: mql.matches })
        },
      }

      const lazy = observeCustomHighlights(runtime.root, {
        autoStart: true,
        once: true,
        watchColorScheme: true,
        matchMedia: () => mql,
        applyOptions: {
          incremental: true,
          colorScheme: 'auto',
        },
      })
      assert.strictEqual(lazy.supported, true)
      assert.ok(observerInstance)
      observerInstance.trigger([{ target: runtime.blocks[0], isIntersecting: true, intersectionRatio: 1 }])

      const lightApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(lightApplied)
      assert.ok(lightApplied.includes('-v-light'))
      assert.ok(store.has(lightApplied))

      mql.matches = true
      mql.trigger()
      const darkApplied = runtime.blocks[0].getAttribute('data-pre-highlight-applied')
      assert.ok(darkApplied)
      assert.ok(darkApplied.includes('-v-dark'))
      assert.notStrictEqual(darkApplied, lightApplied)
      assert.ok(store.has(darkApplied))
      assert.ok(!store.has(lightApplied))

      lazy.disconnect()
      assert.strictEqual(listeners.size, 0)

      const nested = observeCustomHighlights(runtime.root, {
        watchColorScheme: true,
        autoStart: false,
        applyOptions: { matchMedia: () => mql },
      })
      nested.applyNow()
      assert.strictEqual(listeners.size, 1)
      mql.matches = false
      mql.trigger()
      assert.ok(store.has(lightApplied))
      nested.disconnect()
      assert.strictEqual(listeners.size, 0)
    })
    console.log('Test: custom-highlight-runtime-lazy-observer-color-scheme-watch >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  } finally {
    if (prevObserver === undefined) delete globalThis.IntersectionObserver
    else globalThis.IntersectionObserver = prevObserver
  }
}

const runApiHljsProviderTest = () => {
  console.log('===========================================================')
  console.log('api-hljs-provider')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    const html = mdApiHljsProvider.render(markdown, env)
    assert.ok(html.includes('<pre data-pre-highlight="hl-1"><code class="language-javascript">const x = 1'))
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'hljs')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(Array.isArray(payload.ranges) && payload.ranges.length > 0)
    assert.ok(payload.scopes.every(name => name.startsWith('hl-hljs-')))
    console.log('Test: api-hljs-provider >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiHljsHtmlStringProviderTest = () => {
  console.log('===========================================================')
  console.log('api-hljs-html-string-provider')
  try {
    const mdInstance = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight: {
        provider: 'hljs',
        hljsHighlight: () => '<pre><code><span class="other hljs-keyword">if<spanish></spanish> ok</span> &amp; <span class="hljs-string other">&quot;x&quot;</span><br></code></pre>',
      },
    })
    const env = {}
    mdInstance.render('```js\nif ok & "x"\n```\n', env)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.strictEqual(payload.textLength, 12)
    const keywordIndex = payload.scopes.indexOf('hl-hljs-keyword')
    const stringIndex = payload.scopes.indexOf('hl-hljs-string')
    assert.ok(keywordIndex >= 0)
    assert.ok(stringIndex >= 0)
    assert.ok(payload.ranges.some((range) => range[0] === keywordIndex && range[1] === 0 && range[2] === 5))
    assert.ok(payload.ranges.some((range) => range[0] === stringIndex && range[1] === 8 && range[2] === 11))
    console.log('Test: api-hljs-html-string-provider >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

{
  const attrs = mdit().use(mditRendererFence)
  const html = attrs.render("~~~js {title=\"My book\" .guide #intro data-label='a = b' wrap}\nx\n~~~\n")
  assert.match(html, /<pre class="guide" id="intro"[^>]*><code class="language-js">/)
  assert.match(html, /title="My book"/)
  assert.match(html, /data-label="a = b"/)
  assert.match(html, /data-pre-wrap="true"/)
  assert.doesNotMatch(html, /book&quot;/)
  const wrapped = mdit({ highlight: text =>
    '<pre title="A &amp; B"><code data-caption="&quot;My book&quot; \\*">' + text + '</code></pre>',
  }).use(mditRendererFence).render('~~~js\nx\n~~~\n')
  assert.match(wrapped, /title="A &amp; B"/)
  assert.match(wrapped, /data-caption="&quot;My book&quot; \\\*"/)

  for (const threshold of [2, 3, 4]) {
    const common = { lineEndSpanThreshold: threshold }
    const markup = mdit({ highlight: text => text.trimEnd().split('\n').map(line =>
      '<span class="tok">' + attrs.utils.escapeHtml(line) + '</span>').join('\r\n') }).use(mditRendererFence, common)
    const api = mdit().use(mditRendererFence, { ...common, highlightRenderer: 'api',
      customHighlight: { provider: 'custom', getRanges: () => [] } })
    const plain = mdit().use(mditRendererFence, common)
    for (const md of [plain, markup, api]) {
      const sample = '~~~js {start=1 comment-mark="//"}\nあ\n😀\n<\n&\nxy\n//&\n~~~\n'
      const html = md.render(sample)
      const rows = html.split(/<span class="pre-line">/).slice(1)
      assert.deepEqual(rows.map(row => row.includes('pre-lineend-spacer')), [2, 2, 1, 1, 2, 3].map(n => n >= threshold))
    }
  }
}

const runLineEndSpanHighlightedMarkupTest = () => {
  console.log('===========================================================')
  console.log('line-end-span-highlighted-markup')
  try {
    const mdInstance = mdit({
      html: true,
      highlight: () => '<span class="tok">abcdef</span>\n',
    }).use(mditRendererFence, {
      lineEndSpanThreshold: 6,
    })
    const html = mdInstance.render('```txt\nabcdef\n```\n')
    assert.ok(html.includes('<span class="tok">abcdef<span class="pre-lineend-spacer"></span></span>'))
    console.log('Test: line-end-span-highlighted-markup >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runMarkupFalsyHighlightFallbackTest = () => {
  console.log('===========================================================')
  console.log('markup-falsy-highlight-fallback')
  try {
    const options = {
      html: true,
      highlight: () => '',
    }
    const markdown = '```js\nif (a < b) return true\n```\n'
    const expected = mdit(options).render(markdown)
    const actual = mdit(options).use(mditRendererFence).render(markdown)
    assert.strictEqual(actual, expected)
    console.log('Test: markup-falsy-highlight-fallback >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

// The markup renderer and API markup fallback share the same HTML contract.
for (const api of [false, true]) {
  const decisions = []
  const options = {
    highlightRenderer: api ? 'api' : 'markup',
    customHighlight: { provider: 'custom', fallback: 'markup', getRanges() { throw Error('unavailable') } },
    onFenceDecision: event => decisions.push(event),
  }
  const input = '~~~js {start=7 em-lines=1 comment-mark="//" wrap style="color:red"}\n// <title>\nx & y\n~~~\n'
  const plain = mdit().use(mditRendererFenceMarkup).render(input)
  const parser = mdit().use(mditRendererFence, options)
  for (const highlight of [
    () => ({ value: '<b>wrong shape</b>' }), async () => '<b>async</b>',
    async () => { throw Error('async failure') }, () => true,
  ]) {
    parser.options.highlight = highlight
    decisions.length = 0
    assert.strictEqual(parser.render(input), plain)
    assert.strictEqual(decisions.length, 1)
    assert.strictEqual(decisions[0].markupIssue, 'invalid-highlight-result')
    if (api) assert.strictEqual(decisions[0].reason, 'provider-error')
  }
  parser.options.highlight = () => null
  assert.strictEqual(parser.render(input), plain)
  assert.strictEqual(decisions.at(-1).markupIssue, undefined)
  parser.options.highlight = () => { throw Error('sync failure') }
  assert.throws(() => parser.render(input), /sync failure/)

  for (const wrapper of ['parsed', 'passthrough', 'invalid']) {
    const original = 'x // meaning [note]\n'
    const owned = mdit({ highlight(code) {
      assert.strictEqual(this, owned.options)
      assert.strictEqual(code, original)
      if (wrapper === 'invalid') return { value: code }
      return wrapper === 'parsed' ? '<pre><code>' + code + '</code></pre>' : '<pre>' + code + '</pre>'
    } }).use(mditRendererFence, { ...options, lineNoteComments: true, useHighlightPre: true })
    decisions.length = 0
    const html = owned.render('~~~js {start=1 wrap}\n' + original + '~~~\n')
    assert.ok(html.includes(original))
    assert.strictEqual(decisions.length, 1)
    const [event] = decisions
    assert.strictEqual(event.lineNotes.reason, 'highlighter-owned')
    if (api) assert.strictEqual(event.reason, 'provider-error')
    assert.strictEqual(event.disabledFeatures.includes('setLineNumber'), wrapper !== 'invalid')
    assert.strictEqual(event.disabledFeatures.includes('samp'), wrapper !== 'invalid')
    assert.strictEqual(event.disabledFeatures.includes('wrap'), wrapper === 'passthrough')
    assert.strictEqual(event.markupIssue, wrapper === 'invalid' ? 'invalid-highlight-result' : undefined)
  }

  for (const [info, output] of [
    ['start=7', 'second\n'], ['em-lines=1', 'second\n'],
    ['start=7', '<span class="line">second</span>\n<span class="line"></span>'],
    ['em-lines=1', '<span class="hljs-comment">second\r\n</span>'],
    ['start=7 em-lines=1', 'extra\r\nfirst\nsecond\r'],
    ['start=7 em-lines=1 line-number-skip=1 line-number-set=2:42', 'second'],
  ]) {
    parser.options.highlight = () => output
    const source = '~~~js {' + info + '}\nfirst\nsecond\n~~~\n'
    decisions.length = 0
    const html = parser.render(source)
    assert.ok(html.endsWith('>' + output + '</code></pre>\n'))
    assert.doesNotMatch(html, /class="pre-line|counter-set/)
    assert.strictEqual(decisions.length, 1)
    assert.strictEqual(decisions[0].markupIssue, 'line-count-mismatch')
    assert.ok(decisions[0].disabledFeatures.includes('setEmphasizeLines'))
    if (api) assert.strictEqual(decisions[0].reason, 'provider-error')
  }
  const wrapped = mdit({ highlight: () =>
    '<pre class="outer"><code style="color:blue"><i>second</i>\n</code></pre>',
  }).use(mditRendererFence, { ...options, lineEndSpanThreshold: 1 })
  const tokens = wrapped.parse(input + '~~~notes\n1: <note>\n~~~\n', {})
  const before = JSON.stringify(tokens)
  const render = () => wrapped.renderer.render(tokens, wrapped.options, {})
  const html = render()
  assert.strictEqual(render(), html)
  assert.strictEqual(JSON.stringify(tokens), before)
  assert.match(html, /class="outer" data-pre-wrap="true"/)
  assert.match(html, /style="color:red; white-space: pre-wrap; overflow-wrap: anywhere;"><code [^>]*data-pre-start="7".*style="color:blue"><i>second<\/i>/)
  assert.doesNotMatch(html, /counter-set|class="pre-line|data-pre-line-notes|pre-lineend-spacer/)
  assert.strictEqual(html.split('1: &lt;note&gt;').length, 2)
  assert.strictEqual(decisions.at(-1).lineNotes.reason, 'line-count-mismatch')
}

{
  const source = '~~~js {start=2 comment-mark="//" em-lines=2}\n  // <test>\nx\n~~~\n'
  const plain = mdit().use(mditRendererFenceMarkup).render(source)
  assert.match(plain, /class="pre-line-comment">  \/\/ &lt;test&gt;<\/span>/)
  const reject = async () => { throw Error('async failure') }
  for (const customHighlight of [
    { provider: 'custom', getRanges: reject },
    { provider: 'hljs', fallback: 'markup' },
    { provider: 'shiki', highlighter: { codeToTokens: reject } },
  ]) {
    const parser = mdit({ highlight: reject }).use(mditRendererFence, { highlightRenderer: 'api', customHighlight })
    assert.strictEqual(parser.render(source), plain)
  }
  for (const fallback of ['plain', 'markup']) {
    const args = []
    const parser = mdit({ highlight(code, lang, context) {
      args.push(context)
      return null
    } }).use(mditRendererFence, {
      highlightRenderer: 'api', setHighlight: false, customHighlight: { provider: 'hljs', fallback },
    })
    const env = {}
    assert.strictEqual(parser.render(source, env), plain)
    assert.deepStrictEqual(env.rendererFenceCustomHighlights, {})
    assert.strictEqual(args.length, 1)
    assert.strictEqual(args[0].md, parser)
  }
  console.log('Test: markup output validation and fallback line features >>>')
}

const runMarkupHighlightLangAttrsTest = () => {
  console.log('===========================================================')
  console.log('markup-highlight-lang-attrs')
  try {
    const markdown = [
      'js {title="example" start="2"}',
      'js\ttitle="example"  extra',
      'c&#43;&#43; extra &amp; more',
    ].map(info => `~~~${info}\nconst value = 1\n~~~\n`).join('\n')
    const defaultCalls = []
    const pluginCalls = []
    mdit({
      highlight: (...args) => {
        defaultCalls.push(args)
        return ''
      },
    }).render(markdown)
    mdit({
      highlight: (...args) => {
        pluginCalls.push(args)
        return ''
      },
    }).use(mditRendererFence).render(markdown)
    assert.strictEqual(defaultCalls.length, 3)
    assert.deepStrictEqual(pluginCalls, defaultCalls)
    console.log('Test: markup-highlight-lang-attrs >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiRendererAliasTest = () => {
  console.log('===========================================================')
  console.log('api-renderer-alias')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    const html = mdApiCustomAlias.render(markdown, env)
    assert.ok(html.includes('data-pre-highlight="hl-1"'))
    assert.ok(env.rendererFenceCustomHighlights)
    assert.ok(env.rendererFenceCustomHighlights['hl-1'])
    console.log('Test: api-renderer-alias >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiLineFeatureDisableDecisionTest = () => {
  console.log('===========================================================')
  console.log('api-line-feature-disable-decision')
  try {
    const calls = []
    const mdApiDisableLineFeatures = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
      highlightRenderer: 'api',
      onFenceDecision: (data) => calls.push(data),
      customHighlight: {
        provider: 'custom',
        lineFeatureStrategy: 'disable',
        getRanges: () => ({ ranges: [] }),
      },
    }).use(mditAttrs)
    const env = {}
    const html = mdApiDisableLineFeatures.render('```js {start="1" em-lines="1" comment-mark="//"}\n// comment\n```\n', env)
    assert.doesNotMatch(html, /<span/)
    assert.deepStrictEqual(env.rendererFenceCustomHighlights['hl-1'].ranges, [])
    assert.ok(calls.length > 0)
    const last = calls[calls.length - 1]
    assert.strictEqual(last.renderer, 'api')
    assert.strictEqual(last.lineFeatureStrategy, 'disable')
    assert.ok(Array.isArray(last.disabledFeatures))
    assert.ok(last.disabledFeatures.includes('setLineNumber'))
    assert.ok(last.disabledFeatures.includes('setEmphasizeLines'))
    assert.ok(last.disabledFeatures.includes('comment-mark'))
    assert.ok(last.disabledFeatures.includes('line-notes'))
    console.log('Test: api-line-feature-disable-decision >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderNoStylesTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-no-scope-styles')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    mdApiShikiProviderNoStyles.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(Array.isArray(payload.ranges) && payload.ranges.length > 0)
    assert.ok(!Object.prototype.hasOwnProperty.call(payload, 'scopeStyles'))
    console.log('Test: api-shiki-provider-no-scope-styles >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderMultiThemeTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-multi-theme')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    mdApiShikiProviderMultiTheme.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.strictEqual(payload.defaultVariant, 'light')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(Array.isArray(payload.ranges) && payload.ranges.length > 0)
    assert.ok(Array.isArray(payload.scopeStyles))
    assert.ok(payload.variants && typeof payload.variants === 'object')
    assert.ok(Object.prototype.hasOwnProperty.call(payload.variants, 'light'))
    assert.ok(Object.prototype.hasOwnProperty.call(payload.variants, 'dark'))
    const darkVariant = payload.variants.dark
    assert.ok(darkVariant && typeof darkVariant === 'object')
    assert.ok(
      Array.isArray(darkVariant.scopeStyles) ||
      Array.isArray(darkVariant.scopes) ||
      Array.isArray(darkVariant.ranges),
    )
    console.log('Test: api-shiki-provider-multi-theme >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderMissingHighlighterTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-missing-highlighter')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    const html = mdApiShikiProviderMissingHighlighter.render(markdown, env)
    assert.ok(html.includes('<pre><code class=\"language-javascript\">const x = 1'))
    assert.ok(env.rendererFenceCustomHighlights)
    assert.strictEqual(Object.keys(env.rendererFenceCustomHighlights).length, 0)
    console.log('Test: api-shiki-provider-missing-highlighter >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiFallbackMarkupDecisionTest = () => {
  console.log('===========================================================')
  console.log('api-fallback-markup-decision')
  try {
    const calls = []
    const mdApiFallbackDecision = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str) => `<mark>${md.utils.escapeHtml(str)}</mark>`,
    }).use(mditRendererFence, {
      highlightRenderer: 'api',
      onFenceDecision: (data) => calls.push(data),
      customHighlight: {
        provider: 'custom',
        fallback: 'markup',
        getRanges: () => {
          throw new Error('provider failed')
        },
      },
    }).use(mditAttrs)
    const html = mdApiFallbackDecision.render('```js\nconst x = 1\n```\n', {})
    assert.ok(html.includes('<mark>const x = 1'))
    assert.strictEqual(calls.length, 1)
    assert.strictEqual(calls[0].renderer, 'api')
    assert.strictEqual(calls[0].fallbackUsed, true)
    assert.strictEqual(calls[0].fallback, 'markup')
    assert.strictEqual(calls[0].reason, 'provider-error')
    console.log('Test: api-fallback-markup-decision >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiFallbackOnProviderErrorExcludedTest = () => {
  console.log('===========================================================')
  console.log('api-fallback-on-provider-error-excluded')
  try {
    const mdApiFallbackExcluded = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight: {
        provider: 'custom',
        getRanges: () => {
          throw new Error('provider failed')
        },
        fallback: 'markup',
        fallbackOn: ['api-unsupported'],
      },
    }).use(mditAttrs)
    assert.throws(
      () => mdApiFallbackExcluded.render('```js\nconst x = 1\n```\n', {}),
      /provider failed/,
    )
    console.log('Test: api-fallback-on-provider-error-excluded >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderRoleTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-role')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    mdApiShikiProviderRole.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.every(name => name.startsWith('hl-shiki-role-')))
    assert.ok(payload.scopes.some(name => name.endsWith('-keyword')))
    assert.ok(payload.scopes.some(name => name.endsWith('-number')))
    assert.ok(payload.scopes.every(name => !name.endsWith('-js')))
    assert.ok(payload.scopes.every(name => !name.includes('object-object')))
    assert.ok(!Object.prototype.hasOwnProperty.call(payload, 'scopeStyles'))
    console.log('Test: api-shiki-provider-role >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderScopeModeSemanticTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-scope-mode-semantic')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    mdApiShikiProviderScopeModeSemantic.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.some(name => name.includes('storage-type-js')))
    assert.ok(payload.scopes.every(name => !name.includes('object-object')))
    assert.ok(!Object.prototype.hasOwnProperty.call(payload, 'scopeStyles'))
    console.log('Test: api-shiki-provider-scope-mode-semantic >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderScopeModeRoleTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-scope-mode-role')
  try {
    const env = {}
    mdApiShikiProviderRole.render('```php\n$list = [1, 2];\n$next = array_slice($list, 0, 1);\n```\n', env)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.every(name => name.startsWith('hl-shiki-role-')))
    assert.ok(payload.scopes.some(name => name.endsWith('-title-function-builtin') || name.endsWith('-variable-const') || name.endsWith('-keyword')))
    assert.ok(payload.scopes.every(name => !name.endsWith('-php')))

    console.log('Test: api-shiki-provider-scope-mode-role >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderRoleClassifierTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-role-classifier')
  try {
    const env = {}
    const markdown = '```javascript\nconst x = 1\n```\n'
    mdApiShikiProviderRoleClassifier.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.some(name => name.endsWith('-num')))
    assert.ok(payload.scopes.some(name => name.endsWith('-keyword')))
    console.log('Test: api-shiki-provider-role-classifier >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderRoleLangResolverTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-role-lang-resolver')
  try {
    const env = {}
    const markdown = '```x-unknown\nconst value\n```\n'
    mdApiShikiProviderRoleLangResolver.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.some(name => name.endsWith('-keyword')), `expected role bucket in scopes: ${payload.scopes.join(', ')}`)
    console.log('Test: api-shiki-provider-role-lang-resolver >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderRoleLangResolverHookTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-role-lang-resolver-hook')
  try {
    const env = {}
    const markdown = '```x-unknown\nconst value\n```\n'
    mdApiShikiProviderRoleLangResolverHook.render(markdown, env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(payload.scopes.some(name => name.endsWith('-keyword')), `expected role bucket in scopes: ${payload.scopes.join(', ')}`)
    console.log('Test: api-shiki-provider-role-lang-resolver-hook >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiShikiProviderRoleAliasCoverageTest = () => {
  console.log('===========================================================')
  console.log('api-shiki-provider-role-alias-coverage')
  try {
    const cases = [
      { lang: 'js', code: 'const x = 1', bucket: 'keyword' },
      { lang: 'ts', code: 'interface User {}', bucket: 'keyword' },
      { lang: 'shell', code: 'if [ -n \"$x\" ]; then', bucket: 'keyword' },
      { lang: 'c#', code: 'namespace App {', bucket: 'keyword' },
      { lang: 'c++', code: 'template <typename T>', bucket: 'keyword' },
      { lang: 'php', code: 'function hello() {', bucket: 'keyword' },
      { lang: 'hcl', code: 'resource \"null_resource\" \"x\" {', bucket: 'title-class' },
      { lang: 'terraform', code: 'resource \"null_resource\" \"x\" {', bucket: 'text' },
    ]
    for (const item of cases) {
      const env = {}
      const markdown = `\`\`\`${item.lang}\n${item.code}\n\`\`\`\n`
      mdApiShikiProviderRole.render(markdown, env)
      assert.ok(env.rendererFenceCustomHighlights, `missing payload map for ${item.lang}`)
      const payload = env.rendererFenceCustomHighlights['hl-1']
      assert.ok(payload, `missing payload block for ${item.lang}`)
      assert.strictEqual(payload.engine, 'shiki')
      assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0, `missing scopes for ${item.lang}`)
      assert.ok(
        payload.scopes.some((name) => name.endsWith('-' + item.bucket)),
        `expected ${item.bucket} bucket for ${item.lang}, scopes=${payload.scopes.join(', ')}`,
      )
    }
    console.log('Test: api-shiki-provider-role-alias-coverage >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runFenceDecisionHookTest = () => {
  console.log('===========================================================')
  console.log('fence-decision-hook')
  try {
    const calls = []
    const mdHook = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str, lang) => {
        if (lang === 'javascript') return `<pre><code>${str}</code></pre>`
        return str
      },
    }).use(mditRendererFence, {
      useHighlightPre: true,
      onFenceDecision: (data) => calls.push(data),
    }).use(mditAttrs)
    mdHook.render('```javascript\nconst a = 1\n```\n')
    assert.ok(calls.length > 0)
    const last = calls[calls.length - 1]
    assert.strictEqual(last.renderer, 'markup')
    assert.strictEqual(last.useHighlightPre, true)
    assert.ok(Array.isArray(last.disabledFeatures))
    assert.ok(last.disabledFeatures.includes('setLineNumber'))
    console.log('Test: fence-decision-hook >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runFenceDecisionTimingHookTest = () => {
  console.log('===========================================================')
  console.log('fence-decision-hook-timing')
  try {
    const calls = []
    const mdHook = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str) => str,
    }).use(mditRendererFence, {
      onFenceDecision: (data) => calls.push(data),
      onFenceDecisionTiming: true,
    }).use(mditAttrs)
    mdHook.render('```javascript\nconst a = 1\n```\n')
    assert.ok(calls.length > 0)
    const last = calls[calls.length - 1]
    assert.ok(last.timings && typeof last.timings === 'object')
    assert.ok(Number.isFinite(last.timings.totalMs))
    console.log('Test: fence-decision-hook-timing >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runCustomHighlightOptionValidationWarnOnceTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-option-validation-warn-once')
  const prevWarn = console.warn
  const prevNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  const warns = []
  console.warn = (msg) => warns.push(String(msg || ''))
  try {
    const createMdWithUnknownOpt = () => {
      return mdit({ html: true, langPrefix: 'language-' })
        .use(mditAttrs)
        .use(mditRendererFence, {
          highlightRenderer: 'api',
          customHighlight: {
            provider: 'custom',
            getRanges: () => ({ ranges: [[0, 0, 1]], scopes: ['x'] }),
            transport: 'bad-transport',
            lineFeatureStrategy: 'bad-line-feature-strategy',
            shikiScopeMode: 'bad-scope-mode',
            unknownFlagForWarnOnce: true,
            theme: { light: 123, default: 'invalid' },
          },
        })
    }
    const md1 = createMdWithUnknownOpt()
    const md2 = createMdWithUnknownOpt()
    md1.render('```txt\na\n```\n')
    md2.render('```txt\na\n```\n')
    const hits = warns.filter((msg) => msg.includes('unknownFlagForWarnOnce'))
    assert.strictEqual(hits.length, 1)
    const themeHits = warns.filter((msg) => msg.includes('customHighlight.theme.light should'))
    assert.strictEqual(themeHits.length, 1)
    const transportHits = warns.filter((msg) => msg.includes('Invalid customHighlight.transport'))
    assert.strictEqual(transportHits.length, 1)
    const strategyHits = warns.filter((msg) => msg.includes('Invalid customHighlight.lineFeatureStrategy'))
    assert.strictEqual(strategyHits.length, 1)
    const scopeModeHits = warns.filter((msg) => msg.includes('Invalid customHighlight.shikiScopeMode'))
    assert.strictEqual(scopeModeHits.length, 1)

    process.env.NODE_ENV = 'production'
    mdit({ html: true, langPrefix: 'language-' })
      .use(mditAttrs)
      .use(mditRendererFence, {
        highlightRenderer: 'api',
        customHighlight: {
          provider: 'custom',
          getRanges: () => ({ ranges: [[0, 0, 1]], scopes: ['x'] }),
          unknownProdOnlyFlag: true,
        },
      })
      .render('```txt\na\n```\n')
    const productionHits = warns.filter((msg) => msg.includes('unknownProdOnlyFlag'))
    assert.strictEqual(productionHits.length, 0)

    console.log('Test: custom-highlight-option-validation-warn-once >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  } finally {
    console.warn = prevWarn
    process.env.NODE_ENV = prevNodeEnv
  }
}

const runPayloadScriptHelperTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-payload-helper')
  try {
    const env = {}
    mdApiCustom.render('```js\nconst y = 2\n```\n', env)
    const payloadMap = getCustomHighlightPayloadMap(env)
    assert.ok(payloadMap && payloadMap['hl-1'])
    const script = renderCustomHighlightPayloadScript(env)
    assert.ok(script.startsWith('<script type="application/json" id="pre-highlight-data">'))
    assert.ok(script.endsWith('</script>'))
    const jsonText = script.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')
    const parsed = JSON.parse(jsonText)
    assert.ok(parsed['hl-1'])

    const styleTag = renderCustomHighlightScopeStyleTag(env)
    assert.strictEqual(styleTag, '')

    const envShiki = {}
    mdApiShikiProvider.render('```javascript\nconst z = 3\n```\n', envShiki)
    const styleTagShiki = renderCustomHighlightScopeStyleTag(envShiki)
    assert.ok(styleTagShiki.startsWith('<style id="pre-highlight-scope-style">'))
    assert.ok(styleTagShiki.includes('::highlight('))
    console.log('Test: custom-highlight-payload-helper >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runPayloadSchemaVersionContractTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-payload-schema-version')
  try {
    assert.ok(customHighlightPayloadSupportedVersions.includes(customHighlightPayloadSchemaVersion))
    const env = {}
    mdApiCustom.render('```js\nconst p = 9\n```\n', env)
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.v, customHighlightPayloadSchemaVersion)
    console.log('Test: custom-highlight-payload-schema-version >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runEnvReuseResetTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-env-reuse-reset')
  try {
    const env = {}
    mdApiCustom.render('```js\nconst x = 1\n```\n', env)
    assert.ok(env.rendererFenceCustomHighlights)
    assert.strictEqual(Object.keys(env.rendererFenceCustomHighlights).length, 1)
    assert.ok(env.rendererFenceCustomHighlights['hl-1'])

    mdApiCustom.render('```js\nconst y = 2\n```\n', env)
    assert.ok(env.rendererFenceCustomHighlights)
    assert.strictEqual(Object.keys(env.rendererFenceCustomHighlights).length, 1)
    assert.ok(env.rendererFenceCustomHighlights['hl-1'])
    assert.ok(!env.rendererFenceCustomHighlights['hl-2'])
    console.log('Test: custom-highlight-env-reuse-reset >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runDuplicateUseCustomHighlightEnvInitTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-duplicate-use-env-init')
  try {
    const mdDuplicate = mdit({ html: true, langPrefix: 'language-' })
      .use(mditRendererFence, {
        highlightRenderer: 'api',
        customHighlight: {
          provider: 'custom',
          getRanges: () => [{ scope: 'first', start: 0, end: 1 }],
        },
      })
      .use(mditRendererFence, {
        highlightRenderer: 'api',
        customHighlight: {
          provider: 'custom',
          getRanges: () => [{ scope: 'second', start: 0, end: 1 }],
        },
      })

    const rules = mdDuplicate.core.ruler.__rules__ || []
    const envInitRuleCount = rules.filter((rule) => rule && rule.name === 'renderer_fence_custom_highlight_env_init').length
    assert.strictEqual(envInitRuleCount, 1)

    const env = {}
    mdDuplicate.render('```txt\nabc\n```\n', env)
    const payload = env.rendererFenceCustomHighlights && env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.ok(payload.scopes.includes('hl-second'))
    assert.ok(!payload.scopes.includes('hl-first'))

    const api = transport => ({
      highlightRenderer: 'custom-highlight-api',
      customHighlight: { provider: 'custom', getRanges: () => [], transport },
    })
    const input = '~~~js\nx\n~~~'
    mdDuplicate.use(mditRendererFenceMarkup)
    assert.doesNotMatch(mdDuplicate.render(input, env), /data-pre-highlight/)
    assert.deepStrictEqual(env, {})
    mdDuplicate.use(mditRendererFence, api('inline-script'))
    assert.match(mdDuplicate.render(input, env), /<script [^>]*data-pre-highlight="hl-1"/)
    assert.ok(!('rendererFenceCustomHighlights' in env))
    mdDuplicate.use(mditRendererFence, api('env'))
    mdDuplicate.render(input, env)
    assert.deepStrictEqual(Object.keys(env.rendererFenceCustomHighlights), ['hl-1'])
    assert.strictEqual(rules.filter(r => r.name === 'renderer_fence_custom_highlight_env_init').length, 1)
    console.log('Test: custom-highlight-duplicate-use-env-init >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runPreCodeAttrParserEdgeTest = () => {
  console.log('===========================================================')
  console.log('pre-code-attr-parser-edge')
  try {
    const wrapper = parsePreCodeWrapper('<pre data-title="a > b" data-width=\'10ch\' disabled><code class="language-js" data-note=\'x > y\' data-empty>const x = 1\n</code></pre>')
    assert.ok(wrapper)
    assert.strictEqual(wrapper.content, 'const x = 1\n')

    const preAttrs = parseHtmlAttrs(wrapper.preAttrsText)
    const codeAttrs = parseHtmlAttrs(wrapper.codeAttrsText)
    assert.deepStrictEqual(preAttrs, [
      ['data-title', 'a > b'],
      ['data-width', '10ch'],
      ['disabled', ''],
    ])
    assert.deepStrictEqual(codeAttrs, [
      ['class', 'language-js'],
      ['data-note', 'x > y'],
      ['data-empty', ''],
    ])

    assert.strictEqual(
      parsePreCodeWrapper('<pre><code title="unterminated>x</code></pre>'),
      null,
      'unterminated quoted attr should fail closed',
    )
    console.log('Test: pre-code-attr-parser-edge >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runMarkdownItFenceLfNormalizationTest = () => {
  console.log('===========================================================')
  console.log('markdown-it-fence-lf-normalization')
  try {
    const mdPlain = mdit({ html: true })
    const markdown = '```txt\r\na\r\nb\n\rc\n```\r\n'
    const tokens = mdPlain.parse(markdown, {})
    const fence = tokens.find((token) => token.type === 'fence')
    assert.ok(fence)
    assert.strictEqual(fence.content, 'a\nb\n\nc\n')
    assert.strictEqual(fence.content.indexOf('\r'), -1)
    console.log('Test: markdown-it-fence-lf-normalization >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runAdvancedLineNumberMismatchFallbackTest = () => {
  console.log('===========================================================')
  console.log('advanced-line-number-mismatch-fallback')
  try {
    const mdMismatch = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str, lang) => {
        if (lang === 'mock') {
          return str.split('\n').map((line) => `<span>${line}</span>\n<span class="extra">X</span>`).join('\n')
        }
        return md.utils.escapeHtml(str)
      },
    }).use(mditRendererFence, opt).use(mditAttrs)

    const html = mdMismatch.render('```mock {start="10" line-number-skip="2" line-number-set="3:30"}\na\nb\n```\n')
    assert.ok(html.includes('data-pre-line-number-skip="2"'))
    assert.ok(html.includes('data-pre-line-number-set="3:30"'))
    assert.ok(!html.includes('pre-line-no-number'))
    assert.ok(!html.includes('counter-set:pre-line-number 30;'))
    console.log('Test: advanced-line-number-mismatch-fallback >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesNonAdjacentFenceTest = () => {
  console.log('===========================================================')
  console.log('line-notes-non-adjacent-fence')
  try {
    const markdown = '```txt\na\n```\n\ntext\n\n```notes\n1: note\n```\n'
    const html = md.render(markdown)
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('<p>text</p>'))
    assert.ok(html.includes('<pre><code class="language-notes">1: note\n</code></pre>\n'))
    console.log('Test: line-notes-non-adjacent-fence >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesMismatchFallbackTest = () => {
  console.log('===========================================================')
  console.log('line-notes-mismatch-fallback')
  try {
    const markdown = '```mock\na\nb\n```\n```notes\n2: note\n```\n'
    const html = mdCommentLineMismatch.render(markdown)
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('2: note'))
    assert.ok(!html.includes('pre-wrapper-line-notes'))
    assert.ok(!html.includes('pre-line-note-layer'))
    assert.ok(!html.includes('class="pre-line-note"'))
    console.log('Test: line-notes-mismatch-fallback >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesInvalidFailClosedTest = () => {
  console.log('===========================================================')
  console.log('line-notes-invalid-fail-closed')
  try {
    const markdown = '```txt\na\n```\n```notes\nnot a valid note line\n```\n'
    const html = md.render(markdown)
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('<pre><code class="language-txt">a\n</code></pre>\n'))
    assert.ok(html.includes('<pre><code class="language-notes">not a valid note line\n</code></pre>\n'))
    console.log('Test: line-notes-invalid-fail-closed >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesPartialInvalidFailClosedTest = () => {
  console.log('===========================================================')
  console.log('line-notes-partial-invalid-fail-closed')
  try {
    const markdown = '```txt\na\nb\n```\n```notes\n2: note\nbroken\n```\n'
    const html = md.render(markdown)
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('<pre><code class="language-txt">a\nb\n</code></pre>\n'))
    assert.ok(html.includes('<pre><code class="language-notes">2: note\nbroken\n</code></pre>\n'))
    console.log('Test: line-notes-partial-invalid-fail-closed >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesDuplicateStartFailClosedTest = () => {
  console.log('===========================================================')
  console.log('line-notes-duplicate-start-fail-closed')
  try {
    const markdown = '```txt\na\nb\nc\n```\n```notes\n2: first\n2-3: duplicate\n```\n'
    const html = md.render(markdown)
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('<pre><code class="language-txt">a\nb\nc\n</code></pre>\n'))
    assert.ok(html.includes('<pre><code class="language-notes">2: first\n2-3: duplicate\n</code></pre>\n'))
    console.log('Test: line-notes-duplicate-start-fail-closed >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesHighlightPreDisabledTest = () => {
  console.log('===========================================================')
  console.log('line-notes-highlight-pre-disabled')
  try {
    const mdHighlightPre = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str, lang) => {
        if (lang === 'mock') return `<pre class="from-highlight"><code><span>${str.replace(/\n/g, '</span>\n<span>')}</span></code></pre>`
        return md.utils.escapeHtml(str)
      },
    }).use(mditRendererFence, { useHighlightPre: true }).use(mditAttrs)

    const html = mdHighlightPre.render('```mock\na\nb\n```\n```notes\n2: note\n```\n')
    assert.ok(!html.includes('data-pre-line-notes="true"'))
    assert.ok(html.includes('2: note'))
    assert.ok(!html.includes('pre-wrapper-line-notes'))
    assert.ok(!html.includes('pre-line-note-layer'))
    assert.ok(!html.includes('class="pre-line-note"'))
    console.log('Test: line-notes-highlight-pre-disabled >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesWidthAttrTest = () => {
  console.log('===========================================================')
  console.log('line-notes-width-attr')
  try {
    const markdown = '```txt\na\nb\n```\n```notes\n2: note {width="9em"}\n```\n'
    const html = md.render(markdown)
    assert.ok(html.includes('data-pre-row="2"'))
    assert.ok(html.includes('role="note" tabindex="-1" data-pre-note-width="9em">note</span>'))
    assert.ok(!html.includes(' style='))
    console.log('Test: line-notes-width-attr >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesMultilineAttrOnlyContinuationTest = () => {
  console.log('===========================================================')
  console.log('line-notes-multiline-attr-only-continuation')
  try {
    const markdown = '```txt\na\nb\nc\n```\n```notes\n2-3:\n  setup window\n  keep paired steps\n  {width="11rem"}\n```\n'
    const html = md.render(markdown)
    assert.ok(html.includes('data-pre-line-note-label="2-3" data-pre-row="2"'))
    assert.ok(html.includes('data-pre-note-width="11rem"'))
    assert.ok(html.includes('>setup window\nkeep paired steps</span>'))
    console.log('Test: line-notes-multiline-attr-only-continuation >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiLineNotesTest = () => {
  console.log('===========================================================')
  console.log('api-line-notes')
  try {
    const env = {}
    const markdown = '```js {start="2"}\na\nb\nc\n```\n```notes\n1-2: setup\n3：result\n```\n'
    const html = mdApiCustom.render(markdown, env)
    assert.ok(html.includes('<pre data-pre-highlight="hl-1">'))
    assert.ok(html.includes('data-pre-start="2"'))
    assert.ok(html.includes('aria-describedby="pre-line-note-1-1-1"><span class="pre-line">a\n</span><span class="pre-line">b\n</span>'))
    assert.ok(html.includes('href="#pre-line-note-1-1-3-ref"'))
    assert.strictEqual(env.rendererFenceCustomHighlights['hl-1'].textLength, 'a\nb\nc\n'.length)
    console.log('Test: api-line-notes >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

{
  // Resolve links after sorting and clipping. Line labels can be reset or hidden.
  const src = '~~~txt {start=41 line-number-skip=2 line-number-set="4:8" em-lines=2-3}\nfirst\n😀\n\nlast\n~~~\n'
  const notes = '~~~notes\n4-6: end {value}\n2: <b>&</b>\n3：blank\n~~~\n'
  for (const instance of [md, mdApiCustom, mdApiInlineScript]) {
    const html = instance.render(src + notes + src + notes, {})
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1])
    assert.strictEqual(new Set(ids).size, ids.length)
    const links = [...html.matchAll(/ href="#([^"]+)"/g)].map(match => match[1])
    assert.strictEqual(links.length, 12)
    for (const target of links) assert.ok(ids.includes(target))
    assert.ok(html.includes('>end {value}</span>'))
    assert.ok(html.includes('>&lt;b&gt;&amp;&lt;/b&gt;</span>'))
    assert.ok(!html.includes('<br '))
    assert.ok(html.includes('class="pre-lines-emphasis" data-pre-row-span="2"'))
    assert.ok(html.includes('data-pre-line-note-label="4" data-pre-row="4"'))
    const blocks = [...html.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g)]
    assert.strictEqual(blocks.length, 2)
    for (const [, code] of blocks) {
      assert.strictEqual(code.replace(/<[^>]+>/g, ''), 'first\n😀\n\nlast\n')
      assert.deepStrictEqual([...code.matchAll(/data-pre-note-index="(\d+)"/g)].map(match => match[1]), ['1', '2', '3'])
    }
  }
  const unsafeWidth = md.render(src + '~~~notes\n1: end {width="1rem;color:red"}\n~~~\n')
  assert.ok(!unsafeWidth.includes('data-pre-note-width='))
  assert.ok(unsafeWidth.includes('end {width="1rem;color:red"}'))
  for (const invalid of ['1:\n   ', '9007199254740992: unsafe']) {
    assert.ok(md.render(src + '~~~notes\n' + invalid + '\n~~~\n').includes('class="language-notes"'))
  }
}

const runLineNotesMapMergeTest = () => {
  console.log('===========================================================')
  console.log('line-notes-map-merge')
  try {
    const markdown = '```txt\na\n```\n```notes\n1: note\n```\n'
    const tokens = md.parse(markdown, {})
    const fences = tokens.filter((token) => token.type === 'fence')
    assert.strictEqual(fences.length, 1)
    assert.deepStrictEqual(fences[0].map, [0, 6])
    console.log('Test: line-notes-map-merge >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runLineNotesDenseCompactionTest = () => {
  console.log('===========================================================')
  console.log('line-notes-dense-compaction')
  try {
    const mdInstance = mdit({ html: true }).use(mditRendererFence, { setHighlight: false })
    let originalTokens = null
    let originalSplice = null
    let sameTokenArray = false
    let spliceCalls = 0
    mdInstance.core.ruler.before('renderer_fence_line_notes', 'line_notes_compaction_before', (state) => {
      originalTokens = state.tokens
      originalSplice = state.tokens.splice
      state.tokens.splice = function (...args) {
        spliceCalls++
        return originalSplice.apply(this, args)
      }
    })
    mdInstance.core.ruler.after('renderer_fence_line_notes', 'line_notes_compaction_after', (state) => {
      sameTokenArray = state.tokens === originalTokens
      state.tokens.splice = originalSplice
    })
    let markdown = ''
    for (let i = 0; i < 20; i++) {
      markdown += `\`\`\`js\nconst value${i} = ${i}\n\`\`\`\n\`\`\`notes\n1: note ${i}\n\`\`\`\n`
    }
    const html = mdInstance.render(markdown)
    assert.strictEqual(sameTokenArray, true)
    assert.strictEqual(spliceCalls, 0)
    assert.strictEqual((html.match(/role="note"/g) || []).length, 20)
    assert.ok(!html.includes('<code class="language-notes">'))
    console.log('Test: line-notes-dense-compaction >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runAdvancedLineNumberHighlightPreDisabledTest = () => {
  console.log('===========================================================')
  console.log('advanced-line-number-highlight-pre-disabled')
  try {
    const mdHighlightPre = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str, lang) => {
        if (lang === 'mock') return `<pre class="from-highlight"><code><span>${str.replace(/\n/g, '</span>\n<span>')}</span></code></pre>`
        return md.utils.escapeHtml(str)
      },
    }).use(mditRendererFence, { useHighlightPre: true }).use(mditAttrs)

    const html = mdHighlightPre.render('```mock {start="5" line-number-skip="2" line-number-set="3:30"}\na\nb\n```\n')
    assert.ok(html.includes('data-pre-line-number-skip="2"'))
    assert.ok(html.includes('data-pre-line-number-set="3:30"'))
    assert.ok(!html.includes('pre-line-no-number'))
    assert.ok(!html.includes('<span class="pre-line">'))
    assert.ok(!html.includes('counter-set:pre-line-number 30;'))
    console.log('Test: advanced-line-number-highlight-pre-disabled >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runApiAdvancedLineNumberTest = () => {
  console.log('===========================================================')
  console.log('api-advanced-line-number')
  try {
    const env = {}
    const markdown = '```js {start="2" line-number-skip="2" line-number-set="3:10"}\na\nb\nc\n```\n'
    const html = mdApiCustom.render(markdown, env)
    const expected = '<pre data-pre-highlight="hl-1"><code class="language-js" data-pre-start="2" data-pre-line-number-skip="2" data-pre-line-number-set="3:10" style="counter-set:pre-line-number 2;"><span class="pre-line">a\n</span><span class="pre-line pre-line-no-number">b\n</span><span class="pre-line" style="counter-set:pre-line-number 10;">c\n</span></code></pre>\n'
    assert.strictEqual(html, expected)
    assert.ok(env.rendererFenceCustomHighlights)
    assert.ok(env.rendererFenceCustomHighlights['hl-1'])
    console.log('Test: api-advanced-line-number >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runAdvancedLineNumberTaggedMarkupTest = () => {
  console.log('===========================================================')
  console.log('advanced-line-number-tagged-markup')
  try {
    const mdTagged = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str, lang) => {
        if (lang !== 'mock') return md.utils.escapeHtml(str)
        const lines = str.split('\n')
        if (lines.length && lines[lines.length - 1] === '') lines.pop()
        return lines.map((line) => `<span class="tok">${line}</span>`).join('\n') + '\n'
      },
    }).use(mditRendererFence, opt).use(mditAttrs)

    const markdown = '```mock {start="2" line-number-skip="2" line-number-set="3:10"}\na\nb\nc\n```\n'
    const expected = '<pre><code class="language-mock" data-pre-start="2" data-pre-line-number-skip="2" data-pre-line-number-set="3:10" style="counter-set:pre-line-number 2;"><span class="pre-line"><span class="tok">a</span>\n</span><span class="pre-line pre-line-no-number"><span class="tok">b</span>\n</span><span class="pre-line" style="counter-set:pre-line-number 10;"><span class="tok">c</span>\n</span></code></pre>\n'
    assert.strictEqual(mdTagged.render(markdown), expected)
    console.log('Test: advanced-line-number-tagged-markup >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runAdvancedLineNumberSetOverlapInvalidTest = () => {
  console.log('===========================================================')
  console.log('advanced-line-number-set-overlap-invalid')
  try {
    const html = md.render('```txt {start="1" line-number-skip="3" line-number-set="3:136"}\na\nb\nc\nd\n```\n')
    assert.ok(html.includes('data-pre-line-number-skip="3"'))
    assert.ok(html.includes('data-pre-line-number-set="3:136"'))
    assert.ok(html.includes('<span class="pre-line pre-line-no-number">c\n</span>'))
    assert.ok(!html.includes('counter-set:pre-line-number 136;'))
    console.log('Test: advanced-line-number-set-overlap-invalid >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRemovedLineNumberResetAttrTest = () => {
  console.log('===========================================================')
  console.log('removed-line-number-reset-attr')
  try {
    const html = md.render('```txt {start="1" line-number-reset="3:136"}\na\nb\nc\n```\n')
    assert.ok(!html.includes('data-pre-line-number-reset='))
    assert.ok(!html.includes('counter-set:pre-line-number 136;'))
    assert.ok(html.includes('style="counter-set:pre-line-number 1;"'))
    console.log('Test: removed-line-number-reset-attr >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

// Only counts too wide for the default gutter need extra HTML.
for (const parser of [md, mdApiCustom, mdApiFallbackPlain, mdApiFallbackMarkup,
  mdit().use(mditRendererFence, { omitInlineStyles: true })]) {
  const render = (attrs, withNotes = true) => parser.render(
    '~~~txt {wrap ' + attrs + '}\na\nb\nc\n~~~\n' + (withNotes ? '~~~notes\n1-2: pair\n~~~\n' : ''), {})
  assert.doesNotMatch(render('start=97'), /data-pre-line-digits/)
  assert.match(render('start=98'), /<pre [^>]*data-pre-line-digits="3"/)
  assert.doesNotMatch(render('start=98', false), /data-pre-line-digits/)
  assert.match(render('start=998', false), /<pre [^>]*data-pre-line-digits="4"/)
  assert.match(render('start=999 line-number-set="3:1"'), /data-pre-line-digits="4"/)
  assert.match(render('start=1 line-number-set="2:9999"'), /data-pre-line-digits="5"/)
  assert.doesNotMatch(render('start=98 line-number-skip=2 line-number-set="2:9999"'), /data-pre-line-digits/)
  assert.doesNotMatch(render('start=bad line-number-set="1:9999"'), /data-pre-line-digits/)
}

let pass = true
pass = runTest(md, testData.noOption, pass)
pass = runTest(md, testData.sampComment, pass)
pass = runTest(mdHighlightJs, testData.highlightjs, pass)
pass = runTest(md, testData.linesEmphasis, pass)
pass = runTest(mdLIneEndSpan, testData.lineEndSpan, pass)
pass = runTest(md, testData.startInvalid, pass)
pass = runTest(md, testData.lineNumberAdvanced, pass)
pass = runTest(md, testData.lineNotes, pass)
pass = runTest(mdCommentLineMismatch, testData.commentLineMismatch, pass)
pass = runTest(mdVoidTags, testData.voidTags, pass)
pass = runTest(mdMarkupPreAttrs, testData.markupPreAttrs, pass)
pass = runTest(mdShiki, testData.shiki, pass)
pass = runTest(mdShikiClassic, testData.shikiClassic, pass)
pass = runTest(mdShikiClassicPass, testData.shikiClassicPass, pass)

console.log('shiki-classic-final-line')
{
  const source = '~~~javascript {start=1 line-number-skip=2 comment-mark="//" em-lines="2-"}\n// note\nconst x = 1\n~~~\n'
  const html = mdShikiClassic.render(source + '~~~notes\n2: declaration\n~~~\n')
  assert.match(html, /class="pre-line-comment"><span class="line">/)
  assert.match(html, /class="pre-lines-emphasis"><span class="pre-line pre-line-no-number pre-line-has-end-note"/)
  assert.match(html, /<\/span><span class="line"><\/span><\/code>/)
  assert.match(html, /role="note"/)
  assert.strictEqual((html.match(/class="pre-line(?: |")/g) || []).length, 2)
  assert.doesNotMatch(mdShikiClassicPass.render(source), /class="pre-line/)

  const text = mdit({ highlight: code => shikiHighlighter.codeToHtml(code, { lang: 'text', theme: 'github-light' }) })
    .use(mditRendererFenceMarkup)
  const settings = text.render('~~~text {start=1 comment-mark="#" em-lines=3}\n  # Settings\n\nlimit = 12\n~~~\n')
  assert.strictEqual((settings.match(/class="pre-line"/g) || []).length, 3)
  assert.match(settings, /class="pre-line-comment">.*# Settings/)
  assert.match(settings, /class="pre-lines-emphasis">.*limit = 12/)

  // An extra visible line still invalidates source-relative features.
  const changed = mdit({ highlight: code => code + '<span class="line">extra</span>' }).use(mditRendererFence)
  assert.doesNotMatch(changed.render(source), /class="pre-line|counter-set/)

  // An actual blank source line still receives its row after a removed final LF.
  const blank = mdit({ highlight: () => 'first\n<span class="line"></span>' }).use(mditRendererFence)
  const htmlBlank = blank.render('~~~js {start=1}\nfirst\n\n~~~\n')
  assert.strictEqual((htmlBlank.match(/class="pre-line"/g) || []).length, 2)
}

console.log('===========================================================')
console.log('mixed-newline-inline')
const mixedNewlineMarkdown = '```txt {start=\"1\" comment-mark=\"#\"}\r\n# a\nline\r\n# b\n```\r\n'
const mixedNewlineExpected = '<pre><code class="language-txt" data-pre-start="1" data-pre-comment-mark="#" style="counter-set:pre-line-number 1;"><span class="pre-line"><span class="pre-line-comment"># a</span>\n</span><span class="pre-line">line\n</span><span class="pre-line"><span class="pre-line-comment"># b</span>\n</span></code></pre>\n'
try {
  assert.strictEqual(md.render(mixedNewlineMarkdown), mixedNewlineExpected)
  console.log('Test: mixed-newline-inline >>>')
} catch (e) {
  pass = false
  console.log('incorrect:')
  console.log(md.render(mixedNewlineMarkdown))
}

console.log('===========================================================')
console.log('canonical-data-pre-emphasis-inline')
const canonicalDataPreEmphasisMarkdown = '```txt {data-pre-emphasis="2"}\na\nb\nc\n```\n'
const canonicalDataPreEmphasisExpected = '<pre><code class="language-txt" data-pre-emphasis="2">a\n<span class="pre-lines-emphasis">b\n</span>c\n</code></pre>\n'
try {
  assert.strictEqual(md.render(canonicalDataPreEmphasisMarkdown), canonicalDataPreEmphasisExpected)
  console.log('Test: canonical-data-pre-emphasis-inline >>>')
} catch (e) {
  pass = false
  console.log('incorrect:')
  console.log(md.render(canonicalDataPreEmphasisMarkdown))
}

console.log('===========================================================')
console.log('normalized-overlapping-emphasis-inline')
const normalizedOverlappingEmphasisMarkdown = '```txt {em-lines="3,1-2,2-4"}\na\nb\nc\nd\n```\n'
const normalizedOverlappingEmphasisExpected = '<pre><code class="language-txt" data-pre-emphasis="3,1-2,2-4"><span class="pre-lines-emphasis">a\nb\nc\nd\n</span></code></pre>\n'
try {
  assert.strictEqual(md.render(normalizedOverlappingEmphasisMarkdown), normalizedOverlappingEmphasisExpected)

  const env = {}
  const apiHtml = mdApiCustom.render(normalizedOverlappingEmphasisMarkdown, env)
  assert.strictEqual(apiHtml, normalizedOverlappingEmphasisExpected.replace('<pre>', '<pre data-pre-highlight="hl-1">'))
  const payload = env.rendererFenceCustomHighlights['hl-1']
  const emphasisScopeIndex = payload.scopes.indexOf('hl-pre-lines-emphasis')
  assert.ok(emphasisScopeIndex >= 0)
  assert.deepStrictEqual(
    payload.ranges.filter((range) => range[0] === emphasisScopeIndex),
    [[emphasisScopeIndex, 0, 7]],
  )
  const beyond = '~~~txt {start=1 em-lines=5- line-number-skip=5-}\na\nb\nc\n~~~\n'
  assert.doesNotMatch(md.render(beyond), /pre-lines-emphasis|pre-line-no-number/)
  const beyondEnv = {}
  assert.doesNotMatch(mdApiCustom.render(beyond, beyondEnv), /pre-lines-emphasis|pre-line-no-number/)
  assert.ok(!beyondEnv.rendererFenceCustomHighlights['hl-1'].scopes.includes('hl-pre-lines-emphasis'))
  console.log('Test: normalized-overlapping-emphasis-inline >>>')
} catch (e) {
  pass = false
  console.log('incorrect:')
  console.log(e)
}

console.log('===========================================================')
console.log('api-emphasis-options-and-fallback')
{
  const source = '~~~txt {em-lines=2}\nfirst\n<&\n~~~\n'
  const mdDisabled = mdit().use(mditRendererFence, {
    highlightRenderer: 'api',
    setEmphasizeLines: false,
    customHighlight: { provider: 'custom', getRanges: () => [] },
  })
  const env = {}
  assert.doesNotMatch(mdDisabled.render(source, env), /<span/)
  assert.deepStrictEqual(env.rendererFenceCustomHighlights['hl-1'].ranges, [])
  const expected = md.render(source)
  assert.ok(expected.includes('<span class="pre-lines-emphasis">&lt;&amp;\n</span>'))
  assert.strictEqual(mdApiFallbackPlain.render(source), expected)
  assert.strictEqual(mdApiFallbackMarkup.render(source), expected)

  // Bypass markdown-it's LF normalization to exercise renderer input from other plugins.
  const rawEnv = {}
  const tokens = mdApiCustom.parse('~~~txt {start=1 em-lines="2,4-" comment-mark="#"}\nx\n~~~\n', rawEnv)
  tokens[0].content = '😀\r\n <&\rb\n\n# note'
  const html = mdApiCustom.renderer.render(tokens, mdApiCustom.options, rawEnv)
  assert.ok(html.includes('<span class="pre-lines-emphasis"><span class="pre-line"> &lt;&amp;\r</span></span>'))
  assert.ok(html.endsWith('<span class="pre-lines-emphasis"><span class="pre-line">\n</span><span class="pre-line"># note</span></span></code></pre>\n'))
  const { scopes, ranges } = rawEnv.rendererFenceCustomHighlights['hl-1']
  const emphasis = scopes.indexOf('hl-pre-lines-emphasis')
  assert.deepStrictEqual(ranges.filter(([idx]) => idx === emphasis), [[emphasis, 4, 7], [emphasis, 10, 17]])
  assert.deepStrictEqual(ranges.at(-1), [scopes.indexOf('hl-pre-line-comment'), 11, 17])

  // The plain path slices escaped HTML. API offsets address the original text.
  // Include an empty CRLF row and a final run without a terminating newline.
  for (const fragment of ['xy', '<&']) {
    const input = '😀A\r\n\r\n' + fragment + '\n# test\r\n終\r6\n# end'
    const fields = 'em-lines="2, 5-4, 7-" em-style=numbers'
    const expected = '😀A\r\n<span class="pre-lines-emphasis">\r\n</span>' +
      md.utils.escapeHtml(fragment) + '\n<span class="pre-lines-emphasis"># test\r\n終\r</span>' +
      '6\n<span class="pre-lines-emphasis"># end</span>'
    for (const parser of [md, mdApiCustom]) {
      const attrs = parser === md ? fields : fields + ' comment-mark="#"'
      const editor = parser.parse('~~~txt {' + attrs + '}\nx\n~~~\n', {})
      editor[0].content = input
      const env = {}
      const html = parser.renderer.render(editor, parser.options, env)
      assert.equal(html.slice(html.indexOf('>', html.indexOf('<code')) + 1, html.indexOf('</code>')), expected)
      if (parser === md) continue
      const { scopes, ranges } = env.rendererFenceCustomHighlights['hl-1']
      assert.deepEqual(ranges.slice(1).map(([i, a, b]) => [scopes[i], a, b]), [
        ['hl-pre-lines-emphasis', 10, 19], ['hl-pre-lines-emphasis', 22, 27],
        ['hl-pre-line-comment', 10, 16], ['hl-pre-line-comment', 22, 27],
      ])
    }
  }

  // Empty rows retain structural emphasis. Later comments still need ranges
  // when the final selected line is blank or lies outside the source.
  for (const spec of ['1,3', '1,3,7-']) {
    const editor = mdApiCustom.parse('~~~txt {em-lines="' + spec + '" comment-mark="#"}\nx\n~~~\n', {})
    editor[0].content = 'a\r\nb\n\r# end\r\n'
    const env = {}
    const html = mdApiCustom.renderer.render(editor, mdApiCustom.options, env)
    assert.strictEqual((html.match(/class="pre-lines-emphasis"/g) || []).length, 2)
    const { scopes, ranges } = env.rendererFenceCustomHighlights['hl-1']
    assert.deepStrictEqual(ranges.slice(1).map(([i, start, end]) => [scopes[i], start, end]), [
      ['hl-pre-lines-emphasis', 0, 1], ['hl-pre-line-comment', 6, 11],
    ])
  }
}

console.log('===========================================================')
console.log('invalid-decimal-emphasis-inline')
const invalidDecimalEmphasisMarkdown = '```txt {em-lines="2.5"}\na\nb\nc\n```\n'
const invalidDecimalEmphasisExpected = '<pre><code class="language-txt" data-pre-emphasis="2.5">a\nb\nc\n</code></pre>\n'
try {
  assert.strictEqual(md.render(invalidDecimalEmphasisMarkdown), invalidDecimalEmphasisExpected)
  console.log('Test: invalid-decimal-emphasis-inline >>>')
} catch (e) {
  pass = false
  console.log('incorrect:')
  console.log(md.render(invalidDecimalEmphasisMarkdown))
}

console.log('===========================================================')
console.log('samp-lang-option-inline')
const mdNoExtraSampLang = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, { sampLang: '' }).use(mditAttrs)
const mdSpecialSampLang = mdit({ html: true, langPrefix: 'language-' }).use(mditRendererFence, { sampLang: 'c++' }).use(mditAttrs)
try {
  assert.strictEqual(mdNoExtraSampLang.render('```\na\n```\n'), '<pre><code>a\n</code></pre>\n')
  assert.strictEqual(mdNoExtraSampLang.render('```shell\na\n```\n'), '<pre><code class="language-shell">a\n</code></pre>\n')
  assert.strictEqual(mdNoExtraSampLang.render('```samp\na\n```\n'), '<pre><samp>a\n</samp></pre>\n')
  assert.strictEqual(mdSpecialSampLang.render('```c++\na\n```\n'), '<pre><samp class="language-c++">a\n</samp></pre>\n')
  assert.strictEqual(mdNoExtraSampLang.render('```bash {samp}\na\n```\n'), '<pre><samp class="language-bash">a\n</samp></pre>\n')
  assert.strictEqual(md.render('```shell {code}\na\n```\n'), '<pre><code class="language-shell">a\n</code></pre>\n')
  assert.strictEqual(mdNoExtraSampLang.render('```bash {samp=false}\na\n```\n'), '<pre><code class="language-bash">a\n</code></pre>\n')
  assert.strictEqual(md.render('```shell {code=false}\na\n```\n'), '<pre><samp class="language-shell">a\n</samp></pre>\n')
  assert.ok(mdApiCustom.render('```bash {samp}\na\n```\n', {}).includes('<samp class="language-bash">'))
  assert.ok(mdApiCustom.render('```shell {code}\na\n```\n', {}).includes('<code class="language-shell">'))
  console.log('Test: samp-lang-option-inline >>>')
} catch (e) {
  pass = false
  console.log('incorrect:')
  console.log(e)
}

{
  // The caption plugin owns each figure. Only a placed note gets an inner
  // layout wrapper, even when an API payload follows it inside the figure.
  const markdown = [
    'Code. Logging example.', '',
    '~~~js {start=2}', 'log(1)', '~~~',
    '~~~notes', '1: message', '~~~', '',
    'Terminal. Working directory.', '',
    '~~~samp', '$ pwd', '~~~', '',
    'リスト2　記事数を表示する', '',
    '~~~ts', 'console.log(count)', '~~~', '',
    '端末2　実行結果', '',
    '~~~samp {notes=below}', '42  # 件数。 [note:count]', '~~~',
    '~~~notes', 'count: 公開記事のみ。', '~~~',
  ].join('\n')
  for (const plugins of [
    [mditFigureWithPCaption, mditRendererFence, mditAttrs],
    [mditAttrs, mditRendererFence, mditFigureWithPCaption],
  ]) {
    for (const mode of ['markup', 'env', 'inline-script']) {
      const parser = mdit()
      const options = { lineNoteComments: true }
      if (mode !== 'markup') {
        options.highlightRenderer = 'api'
        options.customHighlight = { provider: 'custom', transport: mode, getRanges: () => [] }
      }
      for (const plugin of plugins) parser.use(plugin, plugin === mditRendererFence ? options : undefined)
      const env = { locale: 'ja' }
      const html = parser.render(markdown, env)
      const figures = [...html.matchAll(/<figure class="f-pre-(code|samp)">\n<figcaption>(.*?)<\/figcaption>\n([\s\S]*?)\n<\/figure>/g)]
      assert.deepEqual(figures.map(m => m[1]), ['code', 'samp', 'code', 'samp'])
      const titles = ['Logging example.', 'Working directory.', '記事数を表示する', '実行結果']
      const bodies = figures.map(([, , caption, body], i) => {
        assert.ok(caption.endsWith(titles[i]))
        const script = /\n<script type="application\/json" [^>]*>.*<\/script>$/
        assert.equal(script.test(body), mode === 'inline-script')
        return body.replace(script, '')
      })
      const [codeNotes, terminal, code, terminalNotes] = bodies
      assert.match(codeNotes, /^<div class="pre-wrapper-line-notes" data-pre-line-notes-layout="grid"[^>]*><pre[^>]*><code class="language-js" data-pre-start="2"/)
      assert.match(codeNotes, /<\/code><\/pre><ol [^>]*>.*>message<\/span>.*<\/ol><\/div>$/)
      assert.match(terminal, /^<pre[^>]*><samp>\$ pwd\n<\/samp><\/pre>$/)
      assert.match(code, /^<pre[^>]*><code class="language-ts">console\.log\(count\)\n<\/code><\/pre>$/)
      assert.match(terminalNotes, /^<div class="pre-wrapper-line-notes" data-pre-line-notes-layout="list"><pre[^>]*><samp /)
      assert.match(terminalNotes, /<\/samp><\/pre><ol [^>]*>.*件数。.*公開記事のみ。.*<\/ol><\/div>$/)
      assert.equal((html.match(/<figure\b/g) || []).length, 4)
      assert.equal((html.match(/<ol class="pre-line-note-layer"/g) || []).length, 2)
      if (mode === 'env') assert.equal(Object.keys(env.rendererFenceCustomHighlights).length, 4)
    }
  }
  console.log('Test: figure-caption-fence-integration >>>')
}

const runDisabledLineNumberNoCounterStyleTest = () => {
  console.log('===========================================================')
  console.log('disabled-line-number-no-counter-style')
  try {
    const mdNoLineNumber = mdit({ html: true }).use(mditRendererFence, {
      setLineNumber: false,
      setHighlight: false,
    }).use(mditAttrs)
    const html = mdNoLineNumber.render('```txt {start="3" line-number-skip="2" line-number-set="2:20"}\na\nb\n```\n')
    assert.ok(html.includes('data-pre-start="3"'))
    assert.ok(html.includes('data-pre-line-number-skip="2"'))
    assert.ok(html.includes('data-pre-line-number-set="2:20"'))
    assert.ok(!html.includes('counter-set:pre-line-number'))
    assert.ok(!html.includes('class="pre-line"'))
    console.log('Test: disabled-line-number-no-counter-style >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

{
  // Re-render parsed tokens without accumulating metadata from the previous render.
  const input = '~~~js {#id .user start=3 wrap style="color:red"}\na\n~~~\n'
  for (const mode of ['markup', 'api', 'fallback', 'throw']) {
    for (const withAttrs of [false, true]) {
      const seen = []
      const parser = mdit({ highlight: s => `<pre><code class="hl">${s}</code></pre>` }).use(mditRendererFence, {
        highlightRenderer: mode === 'markup' ? 'markup' : 'api',
        attrsOrder: ['id', 'class', 'style', 'data-*'],
        customHighlight: {
          provider: 'custom', fallback: 'markup', fallbackOn: mode === 'throw' ? [] : ['provider-error'],
          getRanges(code, lang, { token }) {
            seen.push([token.attrGet('class'), token.attrGet('data-pre-start')])
            if (mode !== 'api') throw new Error('unavailable')
            return []
          },
        },
      })
      if (withAttrs) parser.use(mditAttrs)
      const tokens = parser.parse(input, {})
      const initial = JSON.stringify(tokens)
      const attrs = tokens[0].attrs
      const render = () => parser.renderer.render(tokens, parser.options, {})
      if (mode === 'throw') {
        assert.throws(render, /unavailable/)
      } else {
        const first = render()
        assert.strictEqual(render(), first)
        assert.match(first, /<pre id="id" class="user" style="color:red; white-space: pre-wrap; overflow-wrap: anywhere;" data-pre-wrap="true"/)
        assert.match(first, /<code class="language-js(?: hl)?" style="counter-set:pre-line-number 3;" data-pre-start="3">/)
      }
      assert.strictEqual(seen.length, mode === 'markup' ? 0 : mode === 'throw' ? 1 : 2)
      for (const values of seen) assert.deepStrictEqual(values, ['language-js user', '3'])
      assert.strictEqual(tokens[0].attrs, attrs)
      assert.strictEqual(JSON.stringify(tokens), initial)
    }
  }
  console.log('Test: reusable-fence-tokens >>>')
}

{
  const input = '~~~js {start=1}\na\nb\n~~~\n'
  for (const useHighlightPre of [false, true]) {
    const parser = mdit({
      highlight: () => '<PrE class="p"><CoDe class="h"><span title="</code>">a</span>\nb\n</CoDe></pRe>',
    }).use(mditRendererFenceMarkup, { useHighlightPre })
    const html = parser.render(input)
    assert.ok(html.startsWith('<pre class="p"><code class="language-js h"'))
    assert.strictEqual(html.includes('class="pre-line"'), !useHighlightPre)
    for (const fragment of ['<pre-view>a</pre-view>', '<span title="<pre>">a</span>', '<!-- <pre> -->a']) {
      parser.options.highlight = () => fragment + '\nb\n'
      assert.ok(parser.render(input).includes(`<span class="pre-line">${fragment}\n</span>`))
    }
    if (useHighlightPre) {
      parser.options.highlight = () => '<div><pRE>a\nb\n</pRE></div>'
      assert.strictEqual(parser.render(input), parser.options.highlight() + '\n')
    }
  }
  console.log('Test: highlight-pre-boundaries >>>')
}

{
  const parser = mdit({ highlight: (s, language) => highlightjs.highlight(s, { language }).value }).use(mditRendererFence)
  const render = info => parser.render(`~~~js {${info}}\n/* open\n * middle\n end */\n~~~\n`)
  const comment = text => `<span class="hljs-comment">${text}</span>`
  const first = comment('/* open')
  const middle = comment(' * middle')
  const last = comment(' end */')
  assert.ok(render('em-lines=1').includes(`<span class="pre-lines-emphasis">${first}\n</span>${comment(' * middle\n end */')}`))
  assert.ok(render('em-lines=2').includes(`${first}\n<span class="pre-lines-emphasis">${middle}\n</span>${last}`))
  assert.ok(render('comment-mark=*').includes(`${first}\n<span class="pre-line-comment">${middle}</span>\n${last}`))
  assert.ok(render('em-lines=3').includes(`${comment('/* open\n * middle')}\n<span class="pre-lines-emphasis">${last}\n</span>`))
  console.log('Test: multiline-highlight-without-numbers >>>')
}

const runTrimmedHighlightLineFeatureTest = () => {
  console.log('===========================================================')
  console.log('trimmed-highlight-line-features')
  try {
    const mdTrimmedHighlight = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str) => md.utils.escapeHtml(str.trimEnd()),
    }).use(mditRendererFence).use(mditAttrs)
    const html = mdTrimmedHighlight.render('```txt {start="1" em-lines="2"}\na\nb\n```\n')
    assert.strictEqual((html.match(/class="pre-line"/g) || []).length, 2)
    assert.ok(html.includes('<span class="pre-lines-emphasis"><span class="pre-line">b</span></span>'))
    console.log('Test: trimmed-highlight-line-features >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

{
  const parser = mdit({ highlight: str => `<span class="hljs">${str}</span>` }).use(mditRendererFence)
  // A final closing tag on its own line is not another source line.
  const numbered = parser.render('~~~js {start=2 em-lines=2}\na\nb\n~~~\n')
  assert.strictEqual((numbered.match(/class="pre-line"/g) || []).length, 2)
  assert.match(numbered, /class="pre-lines-emphasis"><span class="pre-line"><span class="hljs">b<\/span>\n<\/span><\/span><\/code>/)
  assert.strictEqual(
    parser.render('~~~js {em-lines="2"}\na\n~~~\n'),
    '<pre><code class="language-js" data-pre-emphasis="2"><span class="hljs">a\n</span></code></pre>\n',
  )
  assert.strictEqual(
    parser.render('~~~js {em-lines="1"}\n~~~\n'),
    '<pre><code class="language-js" data-pre-emphasis="1"><span class="hljs"></span></code></pre>\n',
  )
  console.log('Test: highlight-trailing-fragment >>>')
}

{
  const parser = mdit({ highlight: (code, language) => highlightjs.highlight(code, { language }).value }).use(mditRendererFence)
  const markdown = '~~~js {start=1}\n/* first\nsecond */\n~~~\n'
  const html = parser.render(markdown)
  assert.ok(html.includes('<span class="pre-line"><span class="hljs-comment">second */</span>\n</span>'))
  parser.options.highlight = () => '<span id="once"><span style="color:red">a\nb</span></span>\n'
  const nested = parser.render(markdown)
  assert.ok(nested.includes('<span class="pre-line"><span><span style="color:red">b</span></span>\n</span>'))
  assert.strictEqual(nested.match(/id="once"/g).length, 1)
  console.log('Test: multiline-highlight-styles >>>')
}

{
  const parser = mdit({ highlight: () => 'a\r\n# b\nc\rd' }).use(mditRendererFence)
  const html = parser.render('~~~txt {start=1 line-number-skip=2,4 line-number-set=2:5,3:0 comment-mark="#" em-lines=2-3}\na\n# b\nc\nd\n~~~\n')
  assert.ok(html.includes(
    '<span class="pre-line">a\r\n</span>' +
    '<span class="pre-lines-emphasis"><span class="pre-line pre-line-no-number"><span class="pre-line-comment"># b</span>\n</span>' +
    '<span class="pre-line" style="counter-set:pre-line-number 0;">c\r</span>' +
    '</span><span class="pre-line pre-line-no-number">d</span>',
  ))
  console.log('Test: mixed-highlight-newlines >>>')
}

{
  const parser = mdit().use(mditRendererFence)
  for (const attrs of ['em-lines=1 data-pre-emphasis=2', 'data-pre-emphasis=1 emphasize-lines=2']) {
    const html = parser.render(`~~~js {${attrs} start=3 data-pre-start=4 pre-start=5}\na\nb\n~~~\n`)
    assert.ok(html.includes('data-pre-emphasis="2" data-pre-start="5" style="counter-set:pre-line-number 5;"'))
    assert.ok(html.includes('<span class="pre-lines-emphasis"><span class="pre-line">b\n</span>'))
    assert.strictEqual(html.match(/data-pre-emphasis=/g).length, 1)
    assert.strictEqual(html.match(/data-pre-start=/g).length, 1)
  }
  console.log('Test: canonical-and-alias-precedence >>>')
}

{
  const parser = mdit().use(mditRendererFence, {
    get customHighlight() { assert.fail('markup must not read the API provider') },
    lineEndSpanThreshold: 0,
    setLineEndSpan: 1,
    lineEndSpanClass: { toString() { assert.fail('disabled spacer must not format its class') } },
  })
  assert.doesNotMatch(parser.render('~~~txt {start=1}\nlong line\n~~~\n'), /pre-lineend-spacer/)
  assert.match(mdit().use(mditRendererFenceMarkup, { setLineEndSpan: 1 }).render('~~~\nx\n~~~\n'), /pre-lineend-spacer/)
  console.log('Test: inactive-markup-options >>>')
}

const runHighlightPreSampContractTest = () => {
  console.log('===========================================================')
  console.log('highlight-pre-samp-contract')
  try {
    const mdHighlightPre = mdit({
      html: true,
      langPrefix: 'language-',
      highlight: (str) => `<pre class="from-highlight"><code>${md.utils.escapeHtml(str)}</code></pre>`,
    }).use(mditRendererFence, { useHighlightPre: true }).use(mditAttrs)
    const html = mdHighlightPre.render('```shell\necho ok\n```\n')
    assert.ok(html.includes('<pre class="from-highlight"><code class="language-shell">'))
    assert.ok(!html.includes('<samp'))
    console.log('Test: highlight-pre-samp-contract >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runOptionDerivedAttributeEscapeTest = () => {
  console.log('===========================================================')
  console.log('option-derived-attribute-escape')
  try {
    const unsafeFragment = 'x"><img src=x onerror=1>'
    const mdLineEndEscape = mdit({ html: true }).use(mditRendererFence, {
      lineEndSpanThreshold: 1,
      lineEndSpanClass: unsafeFragment,
      setHighlight: false,
    })
    const lineEndHtml = mdLineEndEscape.render('```txt\nx\n```\n')
    assert.ok(!lineEndHtml.includes('<img'))
    assert.ok(lineEndHtml.includes('&lt;img'))

    const mdInlineIdEscape = mdit({ html: true }).use(mditRendererFence, {
      highlightRenderer: 'api',
      customHighlight: {
        provider: 'custom',
        transport: 'inline-script',
        idPrefix: unsafeFragment,
        getRanges: () => ({ ranges: [] }),
      },
    })
    const inlineHtml = mdInlineIdEscape.render('```txt\nx\n```\n', {})
    assert.ok(!inlineHtml.includes('<img'))
    assert.ok(inlineHtml.includes('&lt;img'))
    console.log('Test: option-derived-attribute-escape >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeFallbackReasonContractTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-fallback-reason-contract')
  try {
    assert.strictEqual(shouldRuntimeFallback('api-unsupported'), true)
    assert.strictEqual(shouldRuntimeFallback('range-invalid'), true)
    assert.strictEqual(shouldRuntimeFallback('apply-error'), true)
    assert.strictEqual(shouldRuntimeFallback('provider-error'), false)
    assert.strictEqual(shouldRuntimeFallback('range-invalid', { fallbackOn: ['api-unsupported'] }), false)
    assert.strictEqual(shouldRuntimeFallback('range-invalid', {
      fallbackOn: ['api-unsupported'],
      _fallbackOnSet: new Set(['range-invalid']),
    }), false)
    assert.strictEqual(shouldRuntimeFallback('apply-error', {
      fallbackOn: [],
      get highlighter() { assert.fail('runtime fallback must not initialize a provider') },
    }), false)
    console.log('Test: custom-highlight-runtime-fallback-reason-contract >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

const runRuntimeIncrementalInPlaceMutationTest = () => {
  console.log('===========================================================')
  console.log('custom-highlight-runtime-incremental-in-place-mutation')
  try {
    withMockHighlightApi(({ getSetCount, getDeleteCount, resetCounts }) => {
      const runtime = createMockRuntimeRoot()
      runtime.setBlocks([{ id: 'hl-1', text: 'const value' }])
      const payloadMap = {
        'hl-1': {
          v: 1,
          engine: 'custom',
          lang: 'js',
          offsetEncoding: 'utf16',
          newline: 'lf',
          textLength: 11,
          scopes: ['hl-keyword'],
          ranges: [[0, 0, 5]],
        },
      }

      const first = applyCustomHighlights(runtime.root, { payloadMap, incremental: true })
      assert.deepStrictEqual(first, { appliedBlocks: 1, appliedRanges: 1 })

      resetCounts()
      payloadMap['hl-1'].ranges[0][1] = 6
      payloadMap['hl-1'].ranges[0][2] = 11
      const second = applyCustomHighlights(runtime.root, { payloadMap, incremental: true })
      assert.deepStrictEqual(second, { appliedBlocks: 1, appliedRanges: 1 })
      assert.strictEqual(getSetCount(), 1)
      assert.strictEqual(getDeleteCount(), 0)

      resetCounts()
      runtime.blocks[0].codeEl.__textNodes[0].nodeValue = 'short'
      const third = applyCustomHighlights(runtime.root, { payloadMap, incremental: true })
      assert.deepStrictEqual(third, { appliedBlocks: 0, appliedRanges: 0 })
      assert.strictEqual(runtime.blocks[0].getAttribute('data-pre-highlight-applied'), null)
      assert.strictEqual(getSetCount(), 0)
      assert.strictEqual(getDeleteCount(), 1)
    })
    console.log('Test: custom-highlight-runtime-incremental-in-place-mutation >>>')
    return true
  } catch (e) {
    console.log('incorrect:')
    console.log(e)
    return false
  }
}

pass = runDisabledLineNumberNoCounterStyleTest() && pass
pass = runTrimmedHighlightLineFeatureTest() && pass
pass = runHighlightPreSampContractTest() && pass
pass = runOptionDerivedAttributeEscapeTest() && pass
pass = runApiFixture({
  label: 'api-env-basic',
  mdInstance: mdApiCustom,
  markdownPath: customHighlightData.apiEnvBasicMd,
  htmlPath: customHighlightData.apiEnvBasicHtml,
  payloadPath: customHighlightData.apiEnvBasicPayload,
}) && pass
pass = runApiFixture({
  label: 'api-fallback-plain',
  mdInstance: mdApiFallbackPlain,
  markdownPath: customHighlightData.apiFallbackPlainMd,
  htmlPath: customHighlightData.apiFallbackPlainHtml,
}) && pass
pass = runApiFixture({
  label: 'api-fallback-markup',
  mdInstance: mdApiFallbackMarkup,
  markdownPath: customHighlightData.apiFallbackMarkupMd,
  htmlPath: customHighlightData.apiFallbackMarkupHtml,
}) && pass
pass = runApiFixture({
  label: 'api-inline-script',
  mdInstance: mdApiInlineScript,
  markdownPath: customHighlightData.apiInlineScriptMd,
  htmlPath: customHighlightData.apiInlineScriptHtml,
}) && pass
pass = runApiFixture({
  label: 'api-shiki-provider',
  mdInstance: mdApiShikiProvider,
  markdownPath: customHighlightData.apiShikiProviderMd,
  htmlPath: customHighlightData.apiShikiProviderHtml,
  verify: (env) => {
    assert.ok(env.rendererFenceCustomHighlights)
    const payload = env.rendererFenceCustomHighlights['hl-1']
    assert.ok(payload)
    assert.strictEqual(payload.engine, 'shiki')
    assert.ok(Array.isArray(payload.scopes) && payload.scopes.length > 0)
    assert.ok(Array.isArray(payload.ranges) && payload.ranges.length > 0)
    assert.ok(payload.scopes.every(name => name.startsWith('hl-')))
    assert.ok(Array.isArray(payload.scopeStyles))
    assert.ok(payload.scopeStyles.some(style => style && typeof style.color === 'string'))
  },
}) && pass
pass = runApiHljsProviderTest() && pass
pass = runApiHljsHtmlStringProviderTest() && pass
pass = runLineEndSpanHighlightedMarkupTest() && pass
pass = runMarkupFalsyHighlightFallbackTest() && pass
pass = runMarkupHighlightLangAttrsTest() && pass
pass = runApiRendererAliasTest() && pass
pass = runApiLineFeatureDisableDecisionTest() && pass
pass = runApiShikiProviderNoStylesTest() && pass
pass = runApiShikiProviderMultiThemeTest() && pass
pass = runApiShikiProviderMissingHighlighterTest() && pass
pass = runApiFallbackMarkupDecisionTest() && pass
pass = runApiFallbackOnProviderErrorExcludedTest() && pass
pass = runApiShikiProviderRoleTest() && pass
pass = runApiShikiProviderScopeModeSemanticTest() && pass
pass = runApiShikiProviderScopeModeRoleTest() && pass
pass = runApiShikiProviderRoleClassifierTest() && pass
pass = runApiShikiProviderRoleLangResolverTest() && pass
pass = runApiShikiProviderRoleLangResolverHookTest() && pass
pass = runApiShikiProviderRoleAliasCoverageTest() && pass
pass = runFenceDecisionHookTest() && pass
pass = runFenceDecisionTimingHookTest() && pass
pass = runCustomHighlightOptionValidationWarnOnceTest() && pass
pass = runPayloadScriptHelperTest() && pass
pass = runPayloadSchemaVersionContractTest() && pass
pass = runEnvReuseResetTest() && pass
pass = runDuplicateUseCustomHighlightEnvInitTest() && pass
pass = runPreCodeAttrParserEdgeTest() && pass
pass = runMarkdownItFenceLfNormalizationTest() && pass
pass = runLineNotesNonAdjacentFenceTest() && pass
pass = runLineNotesMismatchFallbackTest() && pass
pass = runLineNotesInvalidFailClosedTest() && pass
pass = runLineNotesPartialInvalidFailClosedTest() && pass
pass = runLineNotesDuplicateStartFailClosedTest() && pass
pass = runLineNotesHighlightPreDisabledTest() && pass
pass = runLineNotesWidthAttrTest() && pass
pass = runLineNotesMultilineAttrOnlyContinuationTest() && pass
pass = runApiLineNotesTest() && pass
pass = runLineNotesMapMergeTest() && pass
pass = runLineNotesDenseCompactionTest() && pass
pass = runAdvancedLineNumberMismatchFallbackTest() && pass
pass = runAdvancedLineNumberHighlightPreDisabledTest() && pass
pass = runApiAdvancedLineNumberTest() && pass
pass = runAdvancedLineNumberTaggedMarkupTest() && pass
pass = runAdvancedLineNumberSetOverlapInvalidTest() && pass
pass = runRemovedLineNumberResetAttrTest() && pass
pass = runRuntimeApiReapplyTest() && pass
pass = runRuntimeInlineScriptTest() && pass
pass = runRuntimePayloadScriptIdTest() && pass
pass = runRuntimeInvalidRootTest() && pass
pass = runRuntimeIncrementalSkipTest() && pass
runRuntimeScriptUpdateTest()
runRuntimeDomReplacementTest()
runRuntimeRemovedBlocksTest()
console.log('Test: custom-highlight-runtime-dom-replacement-and-removal >>>')
pass = runRuntimeFallbackReasonContractTest() && pass
pass = runRuntimeIncrementalInPlaceMutationTest() && pass
pass = runRuntimeIncrementalPartialReuseTest() && pass
pass = runRuntimeIncrementalScopeDiffUpdateTest() && pass
pass = runRuntimeStyleUpdateSameNameTest() && pass
pass = runRuntimeColorSchemeVariantTest() && pass
pass = runRuntimeOnlyEntryParityTest() && pass
pass = runRuntimeVersionPolicyTest() && pass
pass = runRuntimeDiagnosticsHookTest() && pass
pass = runRuntimeLazyObserverTest() && pass
pass = runRuntimeLazyObserverColorSchemeWatchTest() && pass

if (!pass) {
  console.log('Failed test(s).')
  process.exitCode = 1
}
