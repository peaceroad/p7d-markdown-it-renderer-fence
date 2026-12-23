import { comparisonNav } from './comparison-nav.js'
import { articleNotes } from './recipes.js'
import { writeFileSync } from 'node:fs'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js'
import { createExampleHighlighter } from './build-shiki.js'
import rendererFence from '@peaceroad/markdown-it-renderer-fence/markup-highlight'
import { rfColorShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const samples = [
  {
    title: 'Comments, a range and a named note',
    lang: 'ja',
    source: `~~~typescript {start=1 wrap em-lines="3-5"}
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
    title: 'Line ranges and wrapped code',
    source: `~~~typescript {start=41 wrap wrap-indent=2 em-lines="2-4"}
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
5: Fall back to a default title if the book has no name.
6: Print the book and its authors.
~~~`,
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
]

const shiki = await createExampleHighlighter({ langs: ['typescript', 'python'], themes: [rfColorShikiTheme] })
const md = MarkdownIt({
  highlight: (code, lang) => shiki.codeToHtml(code, { lang, theme: rfColorShikiTheme.name }),
}).use(rendererFence, { omitInlineStyles: true, lineNoteComments: { highlighter: shiki } })

const withHljs = MarkdownIt({
  highlight: (code, language) => hljs.highlight(code, { language }).value,
}).use(rendererFence, { omitInlineStyles: true, lineNoteComments: true })
const plain = MarkdownIt().use(rendererFence, { omitInlineStyles: true, lineNoteComments: true })

// Keep distinct fragment IDs for every preview, including alternate renderers.
const tokens = md.parse(samples.map(sample => sample.source).join('\n\n'), {})
if (tokens.length !== samples.length) throw new Error('Expected one folded fence per sample')
const renderPreview = (renderer, i, lang) => {
  const html = renderer.renderer.rules.fence(tokens, i, renderer.options, {}, renderer.renderer).trimEnd()
  return `<div class="preview"${lang ? ` lang="${lang}"` : ''}>${html}</div>
  <details><summary>HTML</summary><pre><code>${md.utils.escapeHtml(html)}</code></pre></details>`
}
const sections = samples.map(({ id, title, lang, source }, i) => {
  let preview = renderPreview(md, i, lang)
  if (i === 0) {
    const compare = renderer => {
      const parsed = renderer.parse(source, {})
      if (parsed.length !== 1) throw new Error('Expected folded comment notes')
      return renderPreview(renderer, tokens.push(parsed[0]) - 1, lang)
    }
    preview = `<fieldset>
    <legend>Highlighting</legend>
    <input type="radio" name="engine" id="shiki" checked> <label for="shiki">Shiki</label>
    <input type="radio" name="engine" id="hljs"> <label for="hljs">highlight.js</label>
    <input type="radio" name="engine" id="plain"> <label for="plain">None</label>
    <input type="checkbox" id="indent"> <label for="indent">Indent wrapped lines (4ch)</label>
    <div class="render-shiki">${preview}</div>
    <div class="render-hljs">${compare(withHljs)}</div>
    <div class="render-plain">${compare(plain)}</div>
  </fieldset>`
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
<link rel="stylesheet" href="./theme.css">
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
  #indent:checked ~ div { --line-note-wrap-indent: 4ch; }
  #shiki:not(:checked) ~ .render-shiki, #hljs:not(:checked) ~ .render-hljs, #plain:not(:checked) ~ .render-plain { display: none; }
  .preview { font-size: 1rem; margin-block-end: 0.75rem; }
  .preview pre { font-size: 0.975rem; line-height: 1.7; }
  #compact:checked ~ section .preview { max-inline-size: 25rem; }
  summary { width: fit-content; padding: 0.25em 0; font-size: 0.9rem; }
  details pre { margin-block: 0.5rem 1rem; font-size: 0.875rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media print { input, label, details { display: none; } }
</style>
<link rel="stylesheet" href="./comparison-nav.css">
</head>
<body>
<main>
${comparisonNav('notes')}
<h1>Line notes (Experimental)</h1>
<p>Follow a leader to its note. A number beside a summary links to the full explanation below the code. In a narrow column, the same list keeps each summary with its detail. Select the matching number to return.</p>
<input id="compact" type="checkbox"> <label for="compact">Preview in a narrow column</label>
<label hidden><input id="fit" type="checkbox"> Move notes below when they would add space between lines</label>
${sections.join('\n')}
</main>
<script>
  if (location.protocol !== 'file:') {
    window.notesReady = import('../src/entry/line-notes-runtime.js').then(({ observeLineNotes }) => {
      const fit = document.getElementById('fit')
      fit.parentNode.hidden = false
      let stop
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
writeFileSync(new URL('line-notes-sample.html', import.meta.url), page)
