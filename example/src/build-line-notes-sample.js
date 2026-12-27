import { comparisonNav } from './comparison-nav.js'
import { articleNotes, typeNotes } from './recipes.js'
import { writeFileSync } from 'node:fs'
import MarkdownIt from 'markdown-it'
import figureWithPCaption from '@peaceroad/markdown-it-figure-with-p-caption'
import hljs from 'highlight.js'
import { createExampleHighlighter } from './build-shiki.js'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'
import { rfColorShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const byline = `~~~typescript {start=41 wrap wrap-indent=2 em-lines="2-4"}
const raw = read(file)
const book: Book = parseBook(raw)
const names = book.authors.map(name => name.trim())
const authors = names.join(", ")
const title = getTitle(book)
print(title, authors)
~~~
~~~notes
1: Read the book record.
2-3:
  Parse the input.
  Trim each author’s name.
  {width="13rem"}
5: Use a fallback title.
6: Print the title and names.
~~~`

const samples = [
  {
    title: 'Comments, a range and a named note',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap}
function formatAuthors(book: Book) {
  const names = book.authors.map(author => author.name.trim()).filter(name => name.length > 0) // 空の名前を除く。 [note]
  // 著者名がひとつも残らなければ、既定の表記を使う。 [note-start]
  if (names.length === 0) {
    return "著者不明"
  } // [note-end]
  return names.join("、") // [note:order]
}
~~~
~~~notes
order: 書籍に記載された順に著者名を並べる。
~~~`,
  },
  {
    title: 'Short summaries and details below the code',
    lang: 'ja',
    source: articleNotes,
  },
  {
    title: 'A range with a summary and an ordinary comment',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap}
const articles = loadArticles()

// 公開済みの記事を選ぶ。 [note-start:filter]
const published = articles
  .filter(article => article.published) // [note-end]
// [note:count]
const count = published.length // 下書きはここまでに除外済み。
~~~
~~~notes
count: 公開記事の数。
filter: 下書きのまま保存された記事も含む一覧から、公開済みの記事だけを取り出す。
~~~`,
  },
  {
    id: 'wrapped-note',
    title: 'A wrapped line with a multiline note',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap}
const titles = articles.filter(article => article.published).map(article => article.title.trim()).filter(title => title.length > 0) // 公開済みの記事に絞り込み、前後の空白を除いたタイトルを集める。空のタイトルは一覧に含めない。 [note]
const count = titles.length // 記事数を数える。 [note]
~~~`,
  },
  {
    id: 'long-note',
    title: 'One long note on a short line',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap}
const articles = loadArticles()
const count = articles.length // [note:count]
print(count)
~~~
~~~notes
count: ここでは公開中の記事も下書きも数える。日付や公開状態で絞り込んだ一覧の件数とは一致しない場合がある。
~~~`,
  },
  {
    title: 'Standalone comments in Python',
    source: `~~~python {wrap}
def get_title(book):
    # Remove surrounding spaces. [note]
    title = book["title"].strip()
    return title or "Untitled"  # Supply a title for a blank field. [note]
~~~`,
  },
  {
    title: 'A comment prefix without a language',
    source: `~~~ {comment-mark="#" wrap}
# This comment stays in the file.
# Limit the number of results. [note]
limit = 10
~~~`,
  },
  {
    title: 'Notes on individual lines',
    source: `~~~typescript {start=1 wrap}
function getTitle(book: Book) {
  const title = book.title.trim()
  if (!title) {
    return "Untitled"
  }

  return title
}
~~~
~~~notes
2: Remove surrounding spaces.
4: Use a fallback for an empty title.
7: Return the cleaned title.
~~~`,
  },
  {
    id: 'emphasis',
    title: 'Line emphasis and range notes',
    source: byline,
  },
  {
    id: 'emphasis-plain',
    title: 'Emphasis starting inside a range without line numbers',
    source: byline.replace('start=41 ', '').replace('em-lines="2-4"', 'em-lines="3-4"'),
  },
  {
    title: 'Notes without line numbers',
    lang: 'ja',
    source: `~~~typescript {wrap}
function formatDate(date: Date) {
  const locale = "ja-JP"
  return date.toLocaleDateString(locale)
}
~~~
~~~notes
2：日本語の表記を使う。
3：年、月、日の順に並べた日付を返す。
~~~`,
  },
  {
    title: 'Notes by line number on terminal output',
    source: `~~~samp
$ node build.mjs
Built 42 articles
Finished in 1.2s
~~~
~~~notes
1: Run the build script.
2: Count of published articles.
~~~`,
  },
  {
    title: 'Short and long ranges in one block',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap}
function formatAuthors(book?: Book) {
  if (!book) { // 書籍が未指定なら空文字列を返す。 [note-start]
    return ""
  } // [note-end]

  const names = book.authors.map(author => author.name.trim()).filter(name => name.length > 0) // 前後の空白を取り、空の名前を除いて読点でつなぐ。 [note-start]
  return names.join("、") // [note-end]
}
~~~`,
  },
  {
    id: 'types',
    title: 'TypeScript generics and a numbering reset',
    lang: 'ja',
    source: typeNotes,
  },
  {
    title: 'Comments on plain sample output',
    lang: 'ja',
    source: `~~~samp
Built 42 articles  # 下書きは件数に含めない。 [note]
dist/index.html  # 配信するファイル。 [note-start]
dist/assets/book.css  # [note-end]
# 記事の変換とファイルの書き出しにかかった時間。 [note]
Finished in 1.2s
~~~`,
  },
  {
    id: 'captions',
    title: 'Captions on code and terminal output',
    lang: 'ja',
    source: `リスト1　公開記事の件数を表示する

~~~typescript {start=1 wrap}
const published = articles.filter(isPublished) // 下書きを除く。 [note]
console.log(published.length) // 公開記事の件数を出力する。 [note]
~~~

端末1　実行結果

~~~samp
$ node count.mjs
42
~~~`,
  },
]

const shiki = await createExampleHighlighter({ langs: ['typescript', 'python'], themes: [rfColorShikiTheme] })
const md = MarkdownIt({
  highlight: (code, lang) => shiki.codeToHtml(code, { lang, theme: rfColorShikiTheme.name }),
}).use(figureWithPCaption)
  .use(rendererFence, { omitInlineStyles: true, lineNoteComments: { highlighter: shiki } })

const withHljs = MarkdownIt({
  highlight: (code, language) => hljs.highlight(code, { language }).value,
}).use(rendererFence, { omitInlineStyles: true, lineNoteComments: true })
const plain = MarkdownIt().use(rendererFence, { omitInlineStyles: true, lineNoteComments: true })

// Each preview is a separate render, with stable IDs even when the source repeats.
const sections = samples.map(({ id, title, lang, source }, i) => {
  const compare = (renderer, engine) => {
    const env = { locale: lang, rendererFenceIdPrefix: (id || 'example-' + (i + 1)) + '-' + engine }
    const html = renderer.render(source, env).trimEnd()
    if (!html.includes('<div class="pre-wrapper-line-notes"')) throw new Error('Expected line notes in ' + title)
    return `<div class="preview"${lang ? ` lang="${lang}"` : ''}>${html}</div>
  <details><summary>HTML</summary><pre><code>${md.utils.escapeHtml(html)}</code></pre></details>`
  }
  let preview = compare(md, 'shiki')
  if (i === 0) {
    preview = `<fieldset>
    <legend>Highlighting</legend>
    <input type="radio" name="engine" id="shiki" checked> <label for="shiki">Shiki</label>
    <input type="radio" name="engine" id="hljs"> <label for="hljs">highlight.js</label>
    <input type="radio" name="engine" id="plain"> <label for="plain">None</label>
    <input type="checkbox" id="indent" aria-describedby="indent-help"> <label for="indent">Indent wrapped lines (4ch)</label>
    <p id="indent-help">For one fence, use <code>{wrap wrap-indent=4}</code>. For all wrapped blocks, set <code>wrapIndent: 4</code>. <a href="./index.html?case=wrap&amp;v=1">Compare settings</a></p>
    <div class="render-shiki">${preview}</div>
    <div class="render-hljs">${compare(withHljs, 'hljs')}</div>
    <div class="render-plain">${compare(plain, 'plain')}</div>
  </fieldset>`
  }
  if (id === 'emphasis') {
    preview = `<p><code>em-lines="2-4"</code> highlights lines 42–44, which build the author list. The note covers just lines 42–43. Line 44 joins the names with commas.</p>
  <fieldset>
    <legend>Emphasis</legend>
    <label><input type="radio" name="mark" value="background" checked> Code (default)</label>
    <label><input type="radio" name="mark" value="rule"> Vertical rule</label>
    <label><input type="radio" name="mark" value="numbers"> Number column</label>
    <label><input type="radio" name="mark" value="none"> Hide mark</label>
    <label class="narrow"><input type="checkbox"> Narrow column</label>
  </fieldset>
  <fieldset class="number-style">
    <legend>CSS preview</legend>
    <label><input type="radio" name="digits" value="bold" checked> Bold numbers</label>
    <label><input type="radio" name="digits" value="regular"> Regular numbers</label>
    <label><input type="radio" name="digits" value="ink"> Tinted numbers</label>
    <label><input type="radio" name="digits" value="tint"> Tinted background</label>
  </fieldset>
  ${preview}`
  }
  return `<section${id ? ` id="${id}"` : ''}>
  <h2>${title}</h2>
  ${preview}
  <details><summary>Markdown</summary><pre><code>${md.utils.escapeHtml(source)}</code></pre></details>
</section>`
})
shiki.dispose()

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Line notes · Renderer Fence</title>
<link rel="stylesheet" href="../theme/rf-color-syu.css">
<style>
  :root { color-scheme: light dark; font: 100%/1.6 system-ui, sans-serif; }
  body { margin: 0; padding: clamp(1rem, 4vw, 3rem); color: var(--rf-code-fg); background: Canvas; }
  main { max-inline-size: 60rem; margin: auto; }
  h1, h2 { line-height: 1.25; letter-spacing: -0.02em; }
  h1 { margin: 0; font-size: 2rem; }
  h2 { font-size: 1.125rem; margin: 0 0 0.85rem; }
  p { max-inline-size: 72ch; margin: 0.65rem 0 1rem; }
  label, summary { color: var(--rf-accent); font-weight: 600; cursor: pointer; }
  input { accent-color: var(--rf-accent); }
  section { margin-block-start: 2.25rem; }
  fieldset { margin: 0; padding: 0; border: 0; min-inline-size: 0; }
  legend { float: left; margin-inline-end: 0.9rem; font-weight: 600; }
  fieldset label { margin-inline-end: 0.8rem; }
  fieldset .preview { margin-block-start: 0.85rem; }
  #indent-help { font-size: 0.875rem; margin: 0.35rem 0; }
  #indent-help a, a[href="#emphasis"] { color: var(--rf-accent); }
  #shiki:not(:checked) ~ .render-shiki, #hljs:not(:checked) ~ .render-hljs, #plain:not(:checked) ~ .render-plain { display: none; }
  .preview { font-size: 1rem; margin-block-end: 0.75rem; }
  #captions figure { margin: 0; min-inline-size: 0; }
  #captions figure + figure { margin-block-start: 1.5rem; }
  #captions figcaption { line-height: 1.5; font-weight: 600; text-wrap: pretty; }
  #captions figcaption > span { color: var(--rf-accent); }
  #captions figcaption + :is(pre, .pre-wrapper-line-notes) { margin-block-start: 0.5rem; }
  .settings {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.8rem 1.25rem;
    margin-block-start: 1rem;
    padding-block: 1rem;
    border-block: 1px solid var(--rf-code-border);
  }
  .settings label { display: grid; gap: 0.25rem; color: inherit; font-size: 0.875rem; }
  .settings :is(select, button) { font: inherit; padding: 0.3em 0.5em; }
  .settings button { cursor: pointer; }
  .settings output { flex-basis: 100%; font: 0.875rem/1.5 monospace; white-space: pre-wrap; }
  #compact:checked ~ section .preview,
  #emphasis:has(.narrow :checked) .preview { max-inline-size: 25rem; }
  #compact:checked ~ #emphasis .narrow { display: none; }
  #emphasis fieldset { margin-block-end: 0.85rem; }
  #emphasis label { display: inline-block; }
  #emphasis:not(:has([value="numbers"]:checked)) .number-style { display: none; }
  /* Only the comparison swatches override the shipped theme. */
  #emphasis:has([value="none"]:checked) { --rf-line-emphasis-bg: transparent; --rf-line-emphasis-lift: 0%; }
  #emphasis:has([value="tint"]:checked) { --rf-line-emphasis-number-bg: color-mix(in srgb, var(--rf-accent) 15%, var(--rf-code-bg)); }
  #emphasis:has([value="numbers"]:checked):not(:has([value="bold"]:checked)) .pre-lines-emphasis .pre-line::before {
    font-weight: normal;
  }
  #emphasis:has([value="numbers"]:checked):has([value="ink"]:checked) .pre-lines-emphasis .pre-line::before {
    color: color-mix(in srgb, var(--rf-accent) 50%, var(--rf-code-fg));
  }
  @media print, (forced-colors: active) { #emphasis fieldset { display: none; } }
  summary { width: fit-content; padding: 0.25em 0; font-size: 0.9rem; }
  details pre { margin-block: 0.5rem 1rem; font-size: 0.875rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media print { .settings, input, label, #indent-help, details { display: none; } }
</style>
<link rel="stylesheet" href="./assets/comparison-nav.css">
</head>
<body>
<main>
${comparisonNav('notes')}
<h1>Line notes (Preview)</h1>
<p>Follow a leader to its note. A number beside a summary links to the full explanation below the code. In a narrow column, the same list keeps each summary with its detail. Select the matching number to return. <a href="#emphasis">Compare line emphasis with notes</a>.</p>
<input id="compact" type="checkbox"> <label for="compact">Preview in a narrow column</label>
<label hidden><input id="fit" type="checkbox"> Move notes below when they would add space between lines</label>
<form id="settings" class="settings">
  <label>Base size
    <select name="base-size"><option value="">Inherit</option><option>14px</option><option>15px</option><option>16px</option><option>18px</option><option>20px</option></select>
  </label>
  <label>Code
    <select name="code-font-size"><option value="">Inherit</option><option>14px</option><option>15px</option><option>16px</option><option>18px</option></select>
  </label>
  <label>Side notes
    <select name="anchor-font-size"><option value="">Inherit</option><option>14px</option><option>15px</option><option>16px</option><option>18px</option></select>
  </label>
  <label>Line height
    <select name="row-height"><option value="">Auto</option><option>1.4em</option><option>1.55em</option><option>1.7em</option><option>1.9em</option></select>
  </label>
  <label>Note column
    <select name="column-width"><option value="">Auto</option><option>14em</option><option>16em</option><option>18em</option><option>21em</option><option>40%</option></select>
  </label>
  <button type="reset">Reset</button>
  <output></output>
</form>
${sections.join('\n')}
</main>
<script>
  const settings = document.getElementById('settings')
  const main = document.querySelector('main')
  let stop
  // Keep the two source views in sync without changing code text or link targets.
  const indent = document.getElementById('indent')
  const demo = indent.closest('section')
  const snippets = [...demo.querySelectorAll('details code')].map(node => [node, node.textContent])
  indent.onchange = () => {
    for (const pre of demo.querySelectorAll('.preview pre')) {
      if (indent.checked) pre.dataset.preWrapIndent = '4'
      else delete pre.dataset.preWrapIndent
    }
    for (const [node, original] of snippets) {
      node.textContent = !indent.checked ? original : original
        .replace('{start=1 wrap}', '{start=1 wrap wrap-indent=4}')
        .replace('data-pre-wrap="true"', 'data-pre-wrap="true" data-pre-wrap-indent="4"')
    }
    stop?.refresh()
  }
  const emphasis = document.getElementById('emphasis')
  const code = emphasis.querySelector('.preview code')
  const [html, markdown] = emphasis.querySelectorAll('details code')
  const originalHtml = html.textContent
  const originalMarkdown = markdown.textContent
  emphasis.onchange = event => {
    if (event.target.name !== 'mark') return
    const style = event.target.value
    // Hide mark is a temporary visual comparison of the default.
    if (style === 'numbers' || style === 'rule') {
      code.dataset.preEmphasisStyle = style
      markdown.textContent = originalMarkdown.replace('em-lines="2-4"', 'em-lines="2-4" em-style=' + style)
      html.textContent = originalHtml.replace('data-pre-emphasis="2-4"', 'data-pre-emphasis="2-4" data-pre-emphasis-style="' + style + '"')
    } else {
      delete code.dataset.preEmphasisStyle
      markdown.textContent = originalMarkdown
      html.textContent = originalHtml
    }
  }
  const update = () => {
    const css = []
    for (const [key, value] of new FormData(settings)) {
      const name = '--line-note-' + key
      main.style.setProperty(name, value)
      if (value) css.push('  ' + name + ': ' + value + ';')
    }
    const base = parseFloat(getComputedStyle(main.querySelector('.pre-wrapper-line-notes')).fontSize)
    settings.querySelector('output').textContent = 'Side notes from ' + +(42.5 * base).toFixed(1) + 'px (42.5em)' +
      (css.length ? '\\n.pre-wrapper-line-notes {\\n' + css.join('\\n') + '\\n}' : '')
    stop?.refresh()
  }
  settings.onchange = update
  settings.onreset = () => queueMicrotask(update)
  update()
  if (location.protocol !== 'file:') {
    window.notesReady = import('../src/entry/line-notes-runtime.js').then(({ observeLineNotes }) => {
      const fit = document.getElementById('fit')
      fit.parentNode.hidden = false
      fit.onchange = () => {
        stop?.()
        stop = fit.checked ? observeLineNotes(document) : null
      }
      fit.checked = true
      fit.onchange()
    })
  }
</script>
</body>
</html>
`
writeFileSync(new URL('../line-notes-sample.html', import.meta.url), page)
