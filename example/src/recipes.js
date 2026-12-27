import hljs from 'highlight.js'

// Real fences shared by the option examples. The builder renders every choice.
const fence = (info, code, notes) => '```' + info + '\n' + code + '\n```' +
  (notes ? '\n```notes\n' + notes + '\n```' : '')

const citation = `function citation(book: Book): string {
  const title = book.title.trim()
  const authors = book.authors.filter(Boolean)

  if (authors.length === 0) {
    return title
  }

  return authors.join(", ") + " · " + title
}`
const marked = citation
  .replace('.trim()', '.trim() // Remove outer spaces. [note]')
  .replace('0) {', '0) { // Use the title alone if the author is unknown. [note-start]')
  .replace('  }', '  } // [note-end]')
  .replace('+ title', '+ title // Keep the original author order. [note]')
const noteInfo = 'typescript {start=1 wrap}'
export const typeNotes = fence('typescript {start=10 line-number-set="4:20" wrap}',
  `const keys = <T extends Record<string, unknown>>(row: T) => // 列名を取り出す。 [note-start]
  Object.keys(row) // [note-end]
const rows: Array<Record<string, string>> = readRows() // 各行を読み込む。 [note]
const names = rows.map(keys) // 行ごとに列名を求める。 [note]`)
export const articleNotes = fence('typescript {start=1 wrap}',
  `const titles = articles.filter(article => article.published).map(article => article.title.trim()).filter(title => title.length > 0) // 公開記事から空でないタイトルを集める。 [note:titles]
const count = titles.length // 記事数を確定する。 [note:count]
const heading = titles.map(title => title.normalize("NFC")).filter(title => title.length < 40).join(" / ") // 短いタイトルをつなぐ。 [note]
return { heading, count } // 結果を返す。 [note]`,
  `titles: タイトルの前後の空白を取り除く。
  空白だけのタイトルは一覧から除く。
count: ここで数えるのはタイトルが残った公開記事の数。
  後で長いタイトルを除くため、見出しに並ぶ件数とは一致しない場合がある。`)
const prices = `const prices = [1200, 950, 800]
const subtotal = prices.reduce((sum, n) => sum + n, 0)
// Round tax once for the entire order.
const tax = Math.round(subtotal * 0.1)
const total = subtotal + tax
console.log(total)`
const wide = `const titles = books
  .filter(book => book.available && book.language === "ja")
  .map(book => book.authors.map(author => author.name.trim()).filter(name => name.length > 0).join("、") + "『" + book.title + "』")

console.log(titles.join("\\n"))`
const bash = `#!/usr/bin/env bash
set -eu

for chapter in chapters/*.md; do
  printf '%s\\n' "$chapter"
done`
const session = `$ bash list-chapters.sh
chapters/01-intro.md
chapters/02-layout.md
chapters/03-style.md`
const buildOutput = `Built 42 articles  # 下書きは件数に含めない。 [note]
Finished in 1.2s`
const buildSession = `$ npm run build  # 静的なサイトを生成する。 [note]
# 公開するファイルの一覧。 [note-start]
dist/index.html
dist/assets/book.css  # [note-end]
Finished in 1.2s`
const short = `function label(title: string, pages = 120) {
  return \`\${title} · \${pages} pages\`
}

console.log(label("Night Train"))`
const sample = fence('typescript {start=1 em-lines=2 wrap}', short)
const reading = `type Book = {
  id: string
  title: string
  authors: string[]
  tags: string[]
  pages: number
  completed: boolean
}

type Shelf = {
  tag: string
  books: Book[]
  pages: number
}

// 同じ語の大文字と小文字、全角と半角をそろえる。
function normalizeTag(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase()
}

function groupBooks(books: Book[]): Shelf[] {
  const shelves = new Map<string, Shelf>()

  for (const book of books) {
    if (!book.completed) continue

    // 同じ本を同じ棚に二度登録しない。
    const tags = new Set(book.tags.map(normalizeTag).filter(Boolean))
    if (!tags.size) tags.add("未分類")

    for (const tag of tags) {
      let shelf = shelves.get(tag)
      if (!shelf) {
        shelf = { tag, books: [], pages: 0 }
        shelves.set(tag, shelf)
      }
      shelf.books.push(book)
      shelf.pages += book.pages
    }
  }

  // 読んだページ数が同じなら、タグ名の順に並べる。
  return [...shelves.values()].sort((a, b) =>
    b.pages - a.pages || a.tag.localeCompare(b.tag, "ja")
  )
}

function formatBook(book: Book): string {
  const title = book.title.trim() || "無題"
  const byline = book.authors.map(name => name.trim()).filter(Boolean).join("、")
  const credit = byline ? \`（\${byline}）\` : ""
  return \`『\${title}』\${credit} · \${book.pages} ページ\`
}

export function readingReport(books: Book[]): string {
  const shelves = groupBooks(books)
  if (!shelves.length) return "読了した本はありません。"

  const sections = shelves.map(shelf => {
    const count = shelf.books.length
    const header = \`# \${shelf.tag}（\${count} 冊、\${shelf.pages} ページ）\`
    const entries = shelf.books.map(book => "- " + formatBook(book))
    return [header, ...entries].join("\\n")
  })

  return sections.join("\\n\\n")
}`

const topic = (id, group, title, about, keys, variants, modes) =>
  ({ id, group, title, about, keys, variants, modes })
const choice = (label, source, options = {}, extra = {}) => ({ label, source, options, ...extra })
const api = (label, customHighlight, source = sample, extra) =>
  choice(label, source, { customHighlight }, extra)
const notes = { lineNoteComments: true }
const line = attrs => fence('javascript {' + attrs + '}', prices)
const attributed = line('#total .example data-section=summary start=1')
const wrap = attrs => fence('javascript {' + attrs + '}', wide)
const fail = () => { throw new Error('Provider unavailable') }
const getRanges = code => [...code.matchAll(/\b\d+\b/g)].map(match =>
  ['quantity', match.index, match.index + match[0].length, { color: 'var(--rf-syntax-number)' }])
const shikiRoleClassifier = (scope, token) => token.content.trim() === 'pages' ? 'keyword' : null
const shikiRoleLangResolver = () => 'typescript'
const docstring = fence('python {wrap}', 'limit = 12  # Page size. [note]\nmessage = """Page one\n# This is a string, not a comment. [note]\nPage two"""')
const settings = '  # Catalog settings\nsection = books\nlimit = 12  # inline'

export const createTopics = highlighter => [
  topic('notes', 0, ['Line notes (Preview)', '引き出し線（プレビュー）'],
    ['Enable lineNoteComments to turn marked comments into notes. Write a summary before [note:count] and the detail under count: in the next notes fence. Narrow columns show both together.',
     'lineNoteComments を有効にすると、印を付けたコメントが注になります。[note:count] の前に要点、直下の notes の count: に詳説を書けます。狭い画面では両方をひとつの注にまとめます。'],
    'lineNoteComments [note] [note-start] [note-end] [note:name] [note-start:name] notes=below observeLineNotes width', [
      choice(['Comments', 'コメント'], fence(noteInfo, marked), notes),
      choice(['Named notes', '名前付き'], fence(noteInfo, citation.replace('.trim()', '.trim() // [note:trim]')
        .replace('0) {', '0) { // [note-start:missing]').replace('  }', '  } // [note-end]'),
      'trim: 前後の空白を取り除く。\nmissing: 著者名がないときは書名だけを返す。'), notes),
      choice(['By line', '行指定'], fence(noteInfo, citation,
        '2: Remove outer spaces.\n5-7: Use the title alone if the author is unknown. {width="13rem"}\n9: Keep the original author order.')),
      choice(['Off', '抽出オフ'], fence(noteInfo, marked), { lineNoteComments: false }),
      choice(['Summary and detail', '要点と詳説'], articleNotes, notes),
      choice(['Keep a comment', '通常コメントと空行'], fence('javascript {start=1 wrap}',
        `const articles = published.filter(article => article.title.trim())

// [note:count]
const count = articles.length // 下書きはここまでに除外済み。`,
        'count: タイトルが残った公開記事の数。'), notes),
      choice(['Always below', '常に下に配置'], fence('javascript {start=1 notes=below wrap}',
        'const count = titles.length // [note:count]\nconsole.log(count)',
        'count: 公開済みの記事のうち、前後の空白を除いてもタイトルが残ったものを数える。'), notes),
    ]),
  topic('reading', 0, ['Long code', '長いコード'],
    ['Read a TypeScript module with Japanese comments. Compare line density, keyword weight and wrapping.',
     '読書記録をタグ別に集計する TypeScript の例です。コメントの濃さ、文字の強弱、長い行の折り返しを見比べてください。'],
    'rf-color-syu rf-color-kohaku rf-color-ruri rf-monochrome rf-monochrome-usuzumi 薄墨 TypeScript 50 100 lines', [
      choice(['Numbered', '行番号あり'], fence('typescript {start=1 wrap}', reading)),
      choice(['Unnumbered', '行番号なし'], fence('typescript {wrap}', reading)),
      choice(['Highlighted', '強調あり'], fence('typescript {start=1 wrap em-lines=16-19,28-29,51-52}', reading)),
    ]),
  topic('numbers', 0, ['Line numbers', '行番号'],
    ['Set the first displayed number with start. The aliases pre-start and line-number-start accept the same values, including zero.',
     'start で表示上の開始番号を指定します。pre-start と line-number-start も同じ意味です。0 から始めることもできます。'],
    'start pre-start line-number-start setLineNumber', [
      choice(['Start at 1', '1 から'], line('start=1')),
      choice(['Start at 42', '42 から'], line('start=42')),
      choice(['Start at 0', '0 から'], line('line-number-start=0')),
      choice(['Disabled', '無効'], line('start=42'), { setLineNumber: false }),
    ]),
  topic('sequence', 0, ['Skip & renumber', '行番号のスキップと変更'],
    ['Target source rows even when the displayed numbers start at 41. Skipped rows consume no number.',
     '表示が41から始まっても、指定には先頭からの行数を使います。スキップした行は番号を消費しません。'],
    'start line-number-skip line-number-set pre-line-number-skip pre-line-number-set', [
      choice(['Skip row 3', '3行目を除外'], line('start=41 line-number-skip=3')),
      choice(['Restart at 90', '90 に変更'], line('start=41 line-number-set="4:90"')),
      choice(['Both', '両方'], line('start=41 line-number-skip=2-3 line-number-set="5:90"')),
    ]),
  topic('emphasis', 0, ['Emphasis', '行の強調'],
    ['em-lines shades the code, leaving line numbers and notes clear. em-style overrides emphasisStyle for one fence. The numbers style falls back to code shading without line numbers.',
     'em-lines はコード部分に背景色を敷きます。em-style で全体設定の emphasisStyle を上書きできます。numbers を指定しても行番号がない場合はコード部分を強調します。'],
    'em-lines emphasize-lines em-style emphasisStyle setEmphasizeLines', [
      choice(['Range', '範囲'], line('start=1 em-lines=3-5')),
      choice(['Separate lines', '複数箇所'], line('emphasize-lines="1,4-"')),
      choice(['Multiline token', '複数行コメント'], fence('javascript {em-lines=2}', '/* Line one\n * Only this line is emphasized.\n * Line three */')),
      choice(['Disabled', '無効'], line('start=1 em-lines=3-5'), { setEmphasizeLines: false }),
      choice(['Number column', '行番号欄'], line('start=1 em-lines=3-5 em-style=numbers')),
      choice(['Vertical rule', '縦線'], line('start=1 em-lines=3-5 em-style=rule')),
      choice(['Without numbers', '行番号なし'], line('em-lines=3-5')),
      choice(['Rule by default', '全体を縦線に設定'], line('em-lines=3-5'), { emphasisStyle: 'rule' }),
      choice(['Override with a background', 'このブロックだけ背景色'], line('start=1 em-lines=3-5 em-style=background'), { emphasisStyle: 'rule' }),
    ]),
  topic('wrap', 0, ['Wrapping', '折り返し'],
    ['Use wrap or pre-wrap for long lines. wrap-indent overrides wrapIndent in ch units without adding spaces to copied text.',
     'wrap または pre-wrap で長い行を折り返します。wrap-indent は全体設定の wrapIndent を上書きします。コピーする文字列に空白は加わりません。'],
    'wrap pre-wrap wrap-indent wrapIndent setPreWrapStyle', [
      choice(['Wrap', '折り返す'], wrap('start=1 wrap')),
      choice(['Indent 4ch', '4ch 下げる'], wrap('start=1 wrap wrap-indent=4')),
      choice(['CSS only', 'CSS で指定'], wrap('start=1 pre-wrap'), { wrapIndent: 2, setPreWrapStyle: false }),
      choice(['Scroll', '横スクロール'], wrap('start=1')),
      choice(['Default 4ch', '全体を 4ch に設定'], wrap('start=1 wrap'), { wrapIndent: 4 }),
      choice(['Override with 0', 'このブロックだけ解除'], wrap('start=1 wrap wrap-indent=0'), { wrapIndent: 4 }),
    ]),
  topic('comments', 0, ['Comment marks', 'コメント行'],
    ['Mark a whole line by its first non-space characters. The marker and text remain in the code.',
     '行頭の空白を除いた先頭の記号でコメント行を判定します。記号も本文もコードに残ります。'],
    'comment-mark // #', [
      choice(['Marked', 'マークあり'], fence('text {comment-mark="#" start=1}', settings)),
      choice(['Unmarked', 'マークなし'], fence('text {start=1}', settings)),
      choice(['With emphasis', '強調を併用'], line('start=1 comment-mark="//" em-lines=3-4')),
    ]),
  topic('terminal', 0, ['Code & terminal', 'コードと端末出力'],
    ['Bash scripts use code. Use samp for a command transcript. shell and console select samp by default. A fence can override either choice.',
     'bash のスクリプトは code、コマンドと実行結果は samp で示します。shell と console は既定で samp です。ブロックごとに変更できます。'],
    'bash shell console samp sampLang code {samp} {code}', [
      choice(['Bash script', 'スクリプト'], fence('bash', bash)),
      choice(['bash {samp}', 'bash {samp}'], fence('bash {samp}', session)),
      choice(['shell', 'shell'], fence('shell', session)),
      choice(['shell {code}', 'shell {code}'], fence('shell {code}', bash)),
      choice(['sampLang', 'sampLang'], fence('bash', session), { sampLang: 'shell,console,bash' }),
    ]),
  topic('terminal-notes', 0, ['Terminal notes', '端末出力の引き出し線'],
    ['Use # and [note] even in a plain samp fence. A standalone note points to the next line. Shell and console also support ranges and named notes.',
     'samp だけのブロックでも、行末に「# 説明 [note]」と書けます。独立した注は次の行を指します。shell と console でも範囲や名前付きの注を使えます。'],
    'samp {samp} shell console bash lineNoteComments # [note] [note-start] [note-end] [note:name] notes', [
      choice(['samp', 'samp'], fence('samp', buildOutput), notes),
      choice(['shell', 'shell'], fence('shell', buildSession), notes),
      choice(['console', 'console'], fence('console', buildSession), notes),
      choice(['{samp}', '{samp}'], fence('{samp}', buildOutput), notes),
      choice(['bash {samp}', 'bash {samp}'], fence('bash {samp}', buildSession), notes),
      choice(['Named note', '名前付き'], fence('samp', 'Built 42 articles  # [note:count]\nFinished in 1.2s',
        'count: 公開した記事の数。下書きと予約投稿は除く。'), notes),
    ]),
  topic('output', 0, ['Terminal features', '端末出力の装飾'],
    ['Use comment-mark to style comments and start to number lines. To annotate the original transcript, put line numbers and explanations in a notes fence below it.',
     'comment-mark でコメント行を区別し、start で行番号を付けます。元の出力をそのまま残すには、直下の notes ブロックに行番号と説明を書きます。'],
    'shell console samp comment-mark start notes', [
      choice(['console', 'console'], fence('console', session)),
      choice(['Comment', 'コメント行'], fence('shell {comment-mark="#"}', '# current directory\n' + session)),
      choice(['Numbered', '行番号'], fence('shell {start=1}', session)),
      choice(['Notes', '引き出し線'], fence('shell {wrap}', session, '1: Run the script.\n2-4: Each file occupies one line.')),
    ]),
  topic('grammar', 0, ['Comment detection', 'コメントの判定'],
    ['The built-in scanner leaves Python triple quotes untouched. A loaded Shiki grammar can extract the real comment while preserving the string.',
     '簡易判定は Python の三重引用符があると抽出を見送ります。Shiki の文法を使うと、文字列内の記号を残し、本物のコメントだけを注にできます。'],
    'lineNoteComments highlighter Python Shiki', [
      choice(['Built-in scanner', '簡易判定'], docstring, notes),
      choice(['Shiki grammar', 'Shiki の文法'], docstring, { lineNoteComments: { highlighter } }),
    ], ['shiki', 'shiki-mono']),
  topic('language', 0, ['Note syntax', '言語別の注記法'],
    ['Choose a language to infer the comment delimiter. Without a language, declare the mark and place the note on its own line.',
     '言語指定からコメント記号を判定します。言語を省略する場合だけ記号を明示し、独立した行で注を書けます。'],
    'lineNoteComments comment-mark JavaScript HTML Python SQL CSS', [
      choice(['Python', 'Python'], fence('python {wrap}', 'def label(book):\n    # 前後の空白を除く。 [note]\n    title = book["title"].strip()\n    return title or "無題"  # 空なら補う。 [note]'), notes),
      choice(['SQL', 'SQL'], fence('sql {wrap}', 'SELECT title, pages\nFROM books\nWHERE pages > 300  -- 長編に絞る。 [note]\nORDER BY title;'), notes),
      choice(['CSS', 'CSS'], fence('css {wrap}', '.book {\n  max-width: 60ch; /* 行の長さを制限する。 [note] */\n}'), notes),
      choice(['No language', '言語なし'], fence(' {comment-mark="#" wrap}', '# 表示件数を制限する。 [note]\nlimit = 12'), notes),
      choice(['TypeScript', 'TypeScript'], typeNotes, notes),
      choice(['JavaScript', 'JavaScript'], fence('js {wrap}', 'const x = 1 // 初期値。 [note]\nconst pct = (total / count) * 100 // 割合を求める。 [note]'), notes),
      choice(['HTML', 'HTML'], fence('html {wrap}', '<div>\n  <!--\n    既存のコメント\n  -->\n  <p>本文</p> <!-- 本文を表示する。 [note] -->\n</div>'), notes),
    ]),
  topic('styles', 1, ['Inline styles', 'インラインスタイル'],
    ['Compare the attributes on pre, code and each row. omitInlineStyles suppresses styles from the renderer. Shiki can still add its own.',
     'pre、code、各行の属性を HTML で比較できます。omitInlineStyles でレンダラーの style を省いても、Shiki 自身の style は残ります。'],
    'omitInlineStyles setPreWrapStyle wrap-indent line-number-set', [
      choice(['Default', '既定'], wrap('start=8 wrap wrap-indent=3 line-number-set="5:20"')),
      choice(['No wrap style', '折り返しのみ省略'], wrap('start=8 wrap wrap-indent=3 line-number-set="5:20"'), { setPreWrapStyle: false }),
      choice(['Omit styles', 'すべて省略'], wrap('start=8 wrap wrap-indent=3 line-number-set="5:20"'), { omitInlineStyles: true }),
    ]),
  topic('attributes', 1, ['HTML attributes', 'HTML 属性'],
    ['Inspect HTML. The ID, example class and data-section go on pre. The language class and line numbers stay on code or samp. Compare the previous placement with fenceAttrsOnPre disabled.',
     'HTML で確認できます。既定では ID、example クラス、data-section が pre に付き、言語クラスと行番号の指定は code または samp に残ります。従来の配置も比較できます。'],
    'fenceAttrsOnPre langPrefix attrsOrder data-* id class pre code samp', [
      choice(['Default', '既定'], attributed),
      choice(['Prefix', '接頭辞'], attributed, { langPrefix: 'lang-' }),
      choice(['Order', '属性順'], attributed, { attrsOrder: ['id', 'data-*', 'class', 'style'] }),
      choice(['Previous placement', '従来の配置'], attributed, { fenceAttrsOnPre: false }),
      choice(['Terminal', '端末出力'], fence('bash {samp #result .example data-section=summary start=1}', '$ pwd\n/project')),
    ]),
  topic('spacer', 1, ['Line ends', '行末スペーサー'],
    ['An empty span marks long lines. This example draws a small arrow with CSS. A threshold of zero disables it even when the alias is set.',
     '長い行の末尾に空の span が付きます。この例では CSS で矢印を表示します。しきい値を 0 にすると別名の設定より優先して無効になります。'],
    'lineEndSpanThreshold setLineEndSpan lineEndSpanClass pre-lineend-spacer', [
      choice(['36', '36'], line('start=1 wrap'), { lineEndSpanThreshold: 36 }),
      choice(['24 + class', '24 ＋ クラス'], line('start=1 wrap'), { setLineEndSpan: 24, lineEndSpanClass: 'long-end' }),
      choice(['Off', '無効'], line('start=1 wrap'), { setLineEndSpan: 24, lineEndSpanThreshold: 0 }),
    ]),
  topic('highlight', 1, ['Markup highlighting', 'Markup のハイライト'],
    ['Compare the Shiki wrapper with the normal line features. useHighlightPre preserves the highlighter’s pre and skips line splitting.',
     'Shiki の pre をそのまま使う useHighlightPre では行分割を省きます。行番号や強調の有無と出力 HTML を比べてください。'],
    'highlightRenderer markup setHighlight useHighlightPre', [
      choice(['Default', '既定'], sample),
      choice(['Keep pre', 'pre を維持'], sample, { useHighlightPre: true }),
      choice(['No highlight', '無効'], sample, { setHighlight: false }),
    ], ['shiki', 'shiki-mono']),
  topic('diagnostics', 1, ['Render decisions', 'レンダリングの診断'],
    ['Inspect onFenceDecision in the Decision tab. The timing example lists fields only. Run the setup locally to measure durations.',
     '「診断」で onFenceDecision の内容を確認できます。処理時間は項目名のみ掲載しています。実測する場合は設定例を実行してください。'],
    'onFenceDecision onFenceDecisionTiming timings', [
      choice(['Decision', '処理経路'], sample, { onFenceDecision: console.log }),
      choice(['With timings', '計測あり'], sample, { onFenceDecision: console.log, onFenceDecisionTiming: true }),
      choice(['Skipped note', '注の見送り'], fence('js', '// 件数を求める。 [note]\n\nconst count = items.length'), { ...notes, onFenceDecision: console.log }),
    ]),
  topic('strategy', 2, ['Line features', 'API の行機能'],
    ['Hybrid keeps line markup alongside API ranges. Disable removes line wrappers and the ranges for emphasis and comment lines.',
     'hybrid は API の範囲データと行の HTML を併用します。disable は行のラッパーと強調行・コメント行の範囲データを省きます。'],
    'highlightRenderer api custom-highlight-api customHighlight provider lineFeatureStrategy', [
      api(['Hybrid', 'hybrid'], { lineFeatureStrategy: 'hybrid' }, line('start=1 comment-mark="//" em-lines=4-5')),
      api(['Disable', 'disable'], { lineFeatureStrategy: 'disable' }, line('start=1 comment-mark="//" em-lines=4-5')),
    ], ['shiki-api', 'hljs-api']),
  topic('transport', 2, ['Payload transport', 'データの受け渡し'],
    ['env keeps ranges separate from HTML. inline-script embeds JSON beside the block. Compare the HTML and payload tabs.',
     'env は範囲データを HTML の外で管理します。inline-script はブロックの直後に JSON を出力します。HTML とデータを見比べてください。'],
    'customHighlight transport env inline-script idPrefix scopePrefix', [
      api(['env', 'env'], { transport: 'env' }),
      api(['inline-script', 'inline-script'], { transport: 'inline-script' }),
      api(['Prefixes', '接頭辞'], { idPrefix: 'book-', scopePrefix: 'ink', shikiScopeMode: 'color', includeScopeStyles: true }),
    ], ['shiki-api']),
  topic('scopes', 2, ['Shiki scopes', 'Shiki の分類'],
    ['Examine scope names in the payload. The role example uses the preset CSS. The other examples carry color definitions in scopeStyles.',
     'データの scopes で分類名を比べてください。role の例は配色を CSS に任せ、それ以外の例は scopeStyles に色を含めます。'],
    'customHighlight provider shiki highlighter shikiScopeMode includeScopeStyles', [
      api(['role', 'role'], { shikiScopeMode: 'role', includeScopeStyles: false }),
      ...['auto', 'color', 'semantic'].map(mode =>
        api([mode, mode], { shikiScopeMode: mode, includeScopeStyles: true })),
    ], ['shiki-api']),
  topic('whitespace', 2, ['Whitespace', '空白の範囲'],
    ['In CSS-managed role mode, skip separate spaces and tabs. Compare the range count and JSON size. Code offsets stay intact.',
     'CSS で配色する role では独立した空白とタブの範囲を省けます。文字位置は変わりません。範囲数と JSON サイズを比較できます。'],
    'customHighlight shikiRoleSkipWhitespace includeScopeStyles', [
      api(['Keep', '保持'], { shikiRoleSkipWhitespace: false }, line('start=1')),
      api(['Skip', '省略'], { shikiRoleSkipWhitespace: true }, line('start=1')),
    ], ['shiki-api']),
  topic('roles', 2, ['Role hooks', '分類のカスタマイズ'],
    ['Classify pages as a keyword or customize language resolution. A hook can keep the original result. Inspect the setup for each signature.',
     'pages だけをキーワードにしたり、分類に使う言語を指定したりできます。標準と同じ結果になる場合は設定例で引数を確認できます。'],
    'customHighlight shikiRoleClassifier shikiRoleLangResolver shikiRoleLangAliases', [
      api(['Default', '既定'], {}, sample, { hint: 'shikiScopeMode: "role"' }),
      api(['Classifier', '分類関数'], { shikiRoleClassifier }),
      api(['Resolver', '言語判定'], { shikiRoleLangResolver }),
      api(['Aliases', '別名'], { shikiRoleLangAliases: { ts: 'typescript' } }, sample.replace('typescript', 'ts')),
    ], ['shiki-api']),
  topic('themes', 2, ['Shiki themes', 'Shiki テーマ'],
    ['Switch between light and dark. The single preset uses CSS variables. The paired themes carry separate range and style data for each appearance.',
     '明暗を切り替えてください。単一のプリセットは CSS 変数で切り替わります。2テーマを指定した例は明暗それぞれの範囲とスタイルを持ちます。'],
    'customHighlight theme light dark default includeScopeStyles', [
      api(['rf-color', 'rf-color'], { theme: 'rf-color', shikiScopeMode: 'color', includeScopeStyles: true }),
      api(['GitHub light + dark', 'GitHub 明暗'], { theme: { light: 'github-light', dark: 'github-dark' }, shikiScopeMode: 'color', includeScopeStyles: true }),
    ], ['shiki-api']),
  topic('hljs', 2, ['highlight.js bridge', 'highlight.js の連携'],
    ['Return the highlight.js result or its HTML string. The bridge converts either representation to ranges. highlight is an alias for hljsHighlight.',
     'highlight.js の結果オブジェクトと HTML 文字列の両方を範囲に変換できます。highlight は hljsHighlight の別名です。'],
    'customHighlight provider hljs hljsHighlight highlight', [
      api(['Result', '結果オブジェクト'], {}, sample, { hint: 'hljsHighlight()' }),
      api(['HTML string', 'HTML 文字列'], { hljsHighlight: (code, lang) => hljs.highlight(code, { language: lang }).value }),
      api(['Alias', '別名'], { highlight: (code, lang) => hljs.highlight(code, { language: lang }) }),
    ], ['hljs-api']),
  topic('default-language', 2, ['Default language', '既定の言語'],
    ['Supply a language to the provider when the fence has no language. The Markdown and the code element stay unchanged.',
     '言語のないブロックでプロバイダーに渡す言語を指定します。Markdown や code の言語クラスは変わりません。'],
    'customHighlight defaultLang', [
      api(['Plain', '指定なし'], {}, fence('', prices), { hint: 'defaultLang' }),
      api(['JavaScript', 'JavaScript'], { defaultLang: 'javascript' }, fence('', prices)),
    ], ['shiki-api', 'hljs-api']),
  topic('custom', 2, ['Custom ranges', '独自の範囲指定'],
    ['A synchronous provider highlights only integers. Change scopePrefix to see how the CSS highlight name is formed.',
     '同期関数で整数だけを強調します。scopePrefix を変えると CSS のハイライト名も変わります。'],
    'customHighlight provider custom getRanges scopePrefix', [
      api(['Numbers', '数値'], { provider: 'custom', getRanges }, line('start=1')),
      api(['Prefix', '接頭辞'], { provider: 'custom', getRanges, scopePrefix: 'book' }, line('start=1')),
    ], ['custom-api']),
  topic('fallback', 2, ['Provider errors', 'エラー時の処理'],
    ['The provider deliberately throws. The server can keep plain code, use the markup highlighter or propagate the error.',
     'プロバイダーで意図的に例外を発生させます。プレーン表示、Markup で再描画、呼び出し元に例外を返す場合を比較できます。'],
    'customHighlight provider-error fallback fallbackOn plain markup', [
      api(['Plain', 'プレーン'], { provider: 'custom', getRanges: fail, fallback: 'plain' }),
      api(['Markup', 'Markup'], { provider: 'custom', getRanges: fail, fallback: 'markup' }),
      api(['Throw', '例外'], { provider: 'custom', getRanges: fail, fallbackOn: [] }, sample, { throws: true }),
    ], ['custom-api']),
]
