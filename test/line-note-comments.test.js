import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import attrs from '@peaceroad/markdown-it-attrs'
import footnotes from '@peaceroad/markdown-it-footnote-here'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import { createHighlighter } from 'shiki'
import hljs from 'highlight.js'
import fence from '../index.js'
import markup from '../src/entry/markup-highlight.js'
import api from '../src/entry/custom-highlight.js'
import { rfColorShikiTheme as theme, createRfColorShikiRoleCustomHighlightOptions as role } from '../theme/rf-color/index.js'

const groups = [
  ['//', 'javascript typescript c cpp csharp java go rust php'],
  ['#', 'python shellscript powershell ruby yaml toml'],
  ['--', 'lua sql'],
  [';', 'clojure'], ['%', 'matlab'], ["'", 'vb'], ['!', 'fortran-free-form'],
  ['<!--', 'html xml', ' -->'], ['/*', 'css', ' */'],
]
const highlighter = await createHighlighter({
  langs: [...groups.flatMap(([, names]) => names.split(' ')), 'shellsession', 'jsx', 'tsx'],
  themes: [theme],
})
const options = { lineNoteComments: { highlighter } }
const fromComments = MarkdownIt().use(markup, options)
const plain = MarkdownIt().use(markup, { lineNoteComments: true })
const block = (lang, code, defs = '') => '~~~' + lang + '\n' + code + '\n~~~\n' +
  (defs ? '~~~notes\n' + defs + '\n~~~\n' : '')
const codeOf = html => {
  const content = html.match(/<(?:code|samp)\b[^>]*>([\s\S]*?)<\/(?:code|samp)>/)[1]
  return content.replace(/<[^>]*>/g, '').replace(/&(?:#x?[\da-f]+|[a-z]+);/gi, s => fromComments.utils.unescapeAll(s))
}
const payloadOf = (html, env, transport) => transport === 'env'
  ? Object.values(env.rendererFenceCustomHighlights)[0]
  : JSON.parse(html.match(/<script [^>]+>(.*?)<\/script>/)[1])
const rangesOf = html => [...html.matchAll(/<li [^>]*data-pre-line-note-label="([^"]+)"/g)].map(m => m[1])

for (const [code, definition] of [['x', '1: explanation'], ['x // [note:a]', 'a: explanation']]) {
  const source = block('js', code, definition)
  assert.deepEqual(rangesOf(plain.render(source)), ['1'])
  for (const name of ['line-notes', 'notes-extra', 'notes2']) {
    const tokens = plain.parse(source.replace('~~~notes', '~~~' + name), {})
    assert.deepEqual(tokens.map(token => token.map), [[0, 3], [3, 6]])
    const html = plain.renderer.render(tokens, plain.options, {})
    assert.equal(codeOf(html), code + '\n')
    assert.ok(html.includes('<code class="language-' + name + '">' + definition + '\n</code>'))
    assert.doesNotMatch(html, /data-pre-line-notes/)
  }
}

for (const [mark, names, close = ''] of groups) {
  for (const name of names.split(' ')) {
    const text = name === 'php' ? '<?php\nvalue' : 'value'
    const source = block(name, text + ' ' + mark + ' 説明 [note]' + close)
    const html = fromComments.render(source)
    assert.equal(plain.render(source), html, name)
    assert.equal(codeOf(html), text + '\n', name)
    assert.match(html, /role="note"[^>]*>説明<\/span>/)
  }
}

// A gap can be part of the comment scope or the preceding code token.
// Keep syntax inside quotes literal while extracting the adjacent comments.
for (const [lang, line, mark, close = ''] of [
  ['c', 'run();', '//'],
  ['html', '<a title="1 > 0" href="/p">Text</a>', '<!--', ' -->'],
  ['xml', '<item title="1 > 0"/>', '<!--', ' -->'],
  ['css', String.raw`a::before { content: "a\"b"; }`, '/*', ' */'],
]) {
  const suffix = mark + '\ttext [note]' + close
  const rows = Array.from({ length: 8 }, (_, i) => line + (i % 2 ? '\t ' : ' \t') + suffix + '\t')
  const source = block(lang, rows.join('\n'))
  for (const md of [plain, fromComments]) {
    const html = md.render(source)
    assert.equal(codeOf(html), (line + '\n').repeat(rows.length), lang)
    assert.deepEqual(rangesOf(html), rows.map((_, i) => String(i + 1)))
    assert.equal(codeOf(md.render(block(lang, line + suffix))), line + suffix + '\n')
  }
}

const annotated = [
  '// 途中の空白は残す。 [note]',
  '// <b>本文</b> & "注" [note]',
  'const title = raw.trim()',
  'if (!title) { // [note-start:empty]',
  '  return "📚"',
  '} // [note-end]',
  'return title // [note:last]',
].join('\n')
const defs = 'last: 末尾\nempty: 既定値\n  空文字の場合\n  {width="12rem"}'
const input = block('ts {start=41 em-lines=2-4 wrap}', annotated, defs)
const expected = 'const title = raw.trim()\nif (!title) {\n  return "📚"\n}\nreturn title\n'
const assertNotes = html => {
  assert.equal(codeOf(html), expected)
  assert.deepEqual(rangesOf(html), ['1', '2-4', '5'])
  assert.match(html, /途中の空白は残す。\n&lt;b&gt;本文&lt;\/b&gt; &amp; "注"/)
  assert.match(html, /data-pre-note-lines="42–44">既定値\n空文字の場合/)
  assert.match(html, /data-pre-row="2"/)
  assert.match(html, /data-pre-note-width="12rem"/)
  assert.match(html, /data-pre-row-count="3"/)
  assert.match(html, /class="pre-lines-emphasis"><span class="pre-line-range pre-line-has-end-note"/)
  assert.match(html, /data-pre-line-note-label="5" data-pre-row="3"/)
  assert.equal((html.match(/class="pre-line(?: |")/g) || []).length, 5)
}

// Emphasis can cross either boundary, enclose ranges, or stay inside a range.
{
  const src = 'a\nb\nc\nd\ne\nf\ng\nh\ni'
  const notes = '6-8: long\n9: last\n2-4: short'
  const render = (lines, md = plain) => md.render(block('txt {em-lines="' + lines + '"}', src, notes))
  const input = block('txt {em-lines="1-8"}', src, notes)
  const tokens = plain.parse(input, {})
  const original = structuredClone(tokens[0].meta)
  const outer = plain.renderer.render(tokens, plain.options, {})
  assert.deepEqual(tokens[0].meta, original)
  assert.equal(plain.renderer.render(tokens, plain.options, {}), outer)
  assert.equal(codeOf(outer), src + '\n')
  assert.match(outer, /data-pre-row-count="5"/)
  assert.match(outer, /<ol class="pre-line-note-layer" role="list">/)
  assert.doesNotMatch(outer, / style=/)
  assert.match(outer, /data-pre-row-span="4"/)
  assert.deepEqual(rangesOf(outer), ['2-4', '6-8', '9'])
  assert.deepEqual([...outer.matchAll(/<li [^>]*data-pre-row="(\d+)"/g)].map(m => m[1]), ['2', '4', '5'])
  const crossing = render('3-7')
  assert.equal(codeOf(crossing), src + '\n')
  assert.equal((crossing.match(/class="pre-lines-emphasis"/g) || []).length, 3)
  assert.doesNotMatch(crossing, /data-pre-row-span/)
  for (const content of ['c\nd', 'e', 'f\ng']) {
    const lines = content.split('\n').map(c => '<span class="pre-line">' + c + '\n</span>').join('')
    assert.ok(crossing.includes('<span class="pre-lines-emphasis">' + lines + '</span>'))
  }
  const mixed = MarkdownIt({ highlight: () => 'a\rb\r\nc\nd\re\nf\ng\r\nh\ni' }).use(markup)
  assert.equal(codeOf(render('2,4,6-9', mixed)), 'a\rb\r\nc\nd\re\nf\ng\r\nh\ni')
  const overlapping = plain.render(block('txt', src, '2-4: first\n3-5: second'))
  assert.match(overlapping, /data-pre-line-notes-layout="list"/)
  assert.doesNotMatch(overlapping, /pre-line-range|data-pre-row| style=/)
  assert.equal(codeOf(overlapping), src + '\n')
}

// Empty continuations are intentional blank lines. Invalid width metadata stays visible.
{
  const source = block('ts', 'a\nb\nc', '3: end\n1-2:\n  \n  first\n  {width="9em"}\n  \n  {width="bad"}')
  const html = plain.render(source)
  assert.deepEqual(rangesOf(html), ['1-2', '3'])
  assert.match(html, /data-pre-note-width="9em"[^>]*>\nfirst\n\n\{width="bad"\}<\/span>/)
  assert.equal(codeOf(html), 'a\nb\nc\n')
}

// Reading syntax in core must not change the fence or freeze later renderer attributes.
{
  const md = MarkdownIt().use(markup, { lineNoteComments: true, omitInlineStyles: true })
  md.core.ruler.before('renderer_fence_line_notes', 'example_class', ({ tokens }) => {
    tokens[0].attrSet('class', 'example')
  })
  const [token] = md.parse(block('{.language-js code start=7}', 'value // result [note]'), {})
  assert.deepEqual(token.attrs, [['class', 'example']])
  assert.equal(token.content, 'value // result [note]\n')
  token.attrSet('wrap', 'true')
  const html = md.renderer.render([token], md.options, {})
  assert.equal(codeOf(html), 'value\n')
  assert.match(html, /<pre class="example"[^>]*><code class="language-js"/)
  assert.match(html, /data-pre-line-label="7"/)
  assert.match(html, /data-pre-wrap="true"/)
  assert.deepEqual(token.attrs, [['class', 'example'], ['wrap', 'true']])
}

// Identification happens before rendering, including with no highlight callback.
assertNotes(plain.render(input))
const calls = []
const color = (code, language) => {
  calls.push([code, language])
  return hljs.highlight(code, { language })
}
const withHljs = MarkdownIt({ highlight: (code, lang) => hljs.getLanguage(lang) ? color(code, lang).value : '' })
  .use(fence, { lineNoteComments: true })
const colored = withHljs.render(input)
assertNotes(colored)
assert.match(colored, /class="hljs-keyword"/)
assert.deepEqual(calls.splice(0), [[expected, 'ts']])
for (const [transport, customHighlight] of [
  ['env', role({ highlighter })],
  ['inline-script', role({ highlighter })],
  ['env', { provider: 'hljs', hljsHighlight: color }],
  ['inline-script', { provider: 'hljs', hljsHighlight: (src, lang) => color(src, lang).value }],
]) {
  const env = {}
  const md = MarkdownIt().use(api, {
    lineNoteComments: true,
    customHighlight: { ...customHighlight, transport },
  }).use(attrs)
  const html = md.render(input, env)
  assertNotes(html)
  assert.deepEqual(calls.splice(0), customHighlight.provider === 'hljs' ? [[expected, 'ts']] : [])
  const payload = payloadOf(html, env, transport)
  assert.equal(payload.textLength, expected.length)
  const emphasis = payload.scopes.indexOf('hl-pre-lines-emphasis')
  assert.ok(emphasis >= 0)
  const [, start, end] = payload.ranges.find(r => r[0] === emphasis)
  assert.equal(expected.slice(start, end), 'if (!title) {\n  return "📚"\n}')
  const next = md.render(block('ts', 'const x = 1'), env)
  assert.doesNotMatch(next, /pre-line-note/)
  calls.length = 0
}

for (const order of [[footnotes, attrs, figure, markup], [markup, figure, attrs, footnotes]]) {
  const md = MarkdownIt({
    highlight: (code, lang) => highlighter.codeToHtml(code, { lang, theme: theme.name }),
  })
  for (const plugin of order) md.use(plugin, plugin === markup ? options : undefined)
  const tokens = md.parse(input, {})
  assert.equal(tokens.length, 1)
  assert.equal(tokens[0].content, annotated + '\n')
  assert.deepEqual(tokens[0].map, [0, input.trimEnd().split('\n').length])
  const html = md.renderer.render(tokens, md.options, {})
  assertNotes(html)
  assert.equal(md.renderer.render(tokens, md.options, {}), html)
  assert.equal(tokens[0].content, annotated + '\n')
  const rich = md.render('Body[^empty].\n\n[^empty]: Body note\n\nCode. Example\n\n' + input + '\n' + input)
  assert.equal((rich.match(/role="doc-footnote"/g) || []).length, 1)
  assert.equal((rich.match(/role="note"/g) || []).length, 6)
  assert.match(rich, /<figcaption>/)
  const ids = [...rich.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(ids.length, new Set(ids).size)
  for (const m of rich.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(m[1]))
}

const preserve = (lang, text, definitions = '', md = fromComments) => {
  const source = block(lang, text, definitions)
  assert.equal(md.parse(source, {}).length, definitions ? 2 : 1, source)
  const html = md.render(source)
  assert.doesNotMatch(html, /pre-wrapper-line-notes/)
  assert.equal(codeOf(html), text + '\n')
}
for (const [lang, text] of [
  ['js', 'const raw = `sample\nvalue // 例 [note]\n`'],
  ['js', 'const x = 1 // ordinary\u2028const article = articles [note]'],
  ['ts', 'const x = 1 // ordinary\u2029const article = articles[note] // value [note]'],
  ['html', '<textarea>\nx <!-- data [note] -->\n</textarea>'],
  ['html', '<title>Title <!-- data [note] --></title>'],
  ['html', '<iframe>\nx <!-- data [note] -->\n</iframe>'],
  ['html', '<a title="C:\\" data-code="\n  sample <!-- data [note] -->\n">link</a>'],
  ['html', '<!-- ordinary --> <div title="\n  value <!-- literal [note] -->\n">text</div>'],
  ['xml', '<!-- ordinary --> <node title="\n  value <!-- literal [note] -->\n"/>'],
  ['html', "<p>It's a link</p> <a title='\nx <!-- data [note] -->\n'>link</a>"],
  ['html', '<script type="text/html">\n<h1> <!-- data [note] -->\n</script>'],
  ['html', '<style>\na { color: red } /* literal [note] */\n</style>'],
  ['css', 'a { background: url( /* data [note] */\n) }'],
  ['js', 'const n = 1 <!-- literal // data [note]'],
  ['js', '--> literal // data [note]'],
  ['php', '<?php echo 1; ?>\n<p>text</p> // data [note]'],
  ['php', '<p>text</p> # data [note]'],
  ['sh', 'echo "${a:-"\n# data [note]\n"}"'],
  ['py', 'text = """\n# Example [note]\nbook\n"""'],
  ['bash', "cat <<'EOT'\necho ok # data [note]\nEOT"],
  ['yaml', 'text: |\n  # title [note]\n  text'],
  ['sql', 'SELECT $tag$\nx -- data [note]\n$tag$'],
  ['css', 'a {} /* 原文 */ /* text [note] */'],
  ['html', '<span title="x <!-- attr [note] -->">text</span>'],
  ['txt', 'x // comment [note]'], ['{comment-mark="#"}', 'x # note [note]'],
  ['ts', '// no target [note]'], ['ts', '// text [note]\n\nx'],
  ['ts', 'x // start [note-start]\ny\n// [note-end]'], ['ts', 'x // [note-end]'],
  ['ts', 'x // start [note-start]\ny // extra [note]\nz // [note-end]'],
  ['c', 'x = 2 + \\\n// comment [note]\n3;'],
  ['ts', '// first [note]\nx // second [note]'],
  ['ts', 'x // [note-start:lost]\ny // [note-end]'],
]) {
  preserve(lang, text)
  preserve(lang, text, '', plain)
}

const noteParsers = [
  [plain], [fromComments],
  [MarkdownIt({
    highlight: (code, lang) => lang === 'notes' ? '' : highlighter.codeToHtml(code, { lang, theme: theme.name }),
  }).use(markup, options).use(attrs)],
  [MarkdownIt({
    highlight: (code, language) => hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : '',
  }).use(attrs).use(markup, { lineNoteComments: true })],
  [MarkdownIt().use(api, { lineNoteComments: true, customHighlight: role({ highlighter }) }), 'env'],
  [MarkdownIt().use(api, { lineNoteComments: true, customHighlight: {
    provider: 'hljs', transport: 'inline-script',
    hljsHighlight: (code, lang) => hljs.highlight(code, { language: hljs.getLanguage(lang) ? lang : 'plaintext' }),
  } }), 'inline-script'],
]

// An ordinary multiline HTML comment must not swallow a later annotation.
// Markers inside the comment are part of the original code.
for (const [md, transport] of noteParsers) {
  const comment = '<!--\n  <textarea title="quoted">\n  example [note]\n-->'
  const code = '<div>\n' + comment + '\n  <p>本文</p>'
  const env = {}
  const html = md.render(block('html', code + ' <!-- 本文を表示する。 [note] -->\n</div>'), env)
  const display = code + '\n</div>\n'
  assert.equal(codeOf(html), display)
  assert.deepEqual(rangesOf(html), ['6'])
  if (transport) assert.equal(payloadOf(html, env, transport).textLength, display.length)
  preserve('html', '<!--\n  unclosed [note]\n<p>Hello</p> <!-- literal [note] -->', '', md)
}

// Scan both comparisons and division as expressions, regardless of the
// right operand, subsequent operators or semicolon style.
for (const [md, transport] of noteParsers) {
  for (const lang of ['js', 'ts']) {
    for (const expression of ['count < limit', 'count<limit', 'count() < limit', 'count(items) < limit',
      'count(items) < limit + 1', '件数 < 上限', '件数 < limit', 'items[note] < 上限',
      '(total / count) * 100', 'total / (count || 1)', 'total / Math.max(count, 1)',
      'total / 1000 / 60', '合計 / 件数', 'values[index] / getCount() + 1', 'getTotal() / count']) {
      for (const semi of ['', ';']) {
        const line = 'const ok = ' + expression + semi
        const code = 'const n = items.length // count [note]\n' + line + ' // [note:test]'
        const env = {}
        const source = block(lang + ' {start=12 em-lines=2}', code, 'test: compare')
        const tokens = md.parse(source, env)
        assert.equal(tokens.length, 1, source)
        assert.equal(tokens[0].content, code + '\n')
        const html = md.renderer.render(tokens, md.options, env)
        assert.deepEqual(rangesOf(html), ['1', '2'], source)
        assert.match(html, />compare<\/span>/)
        const display = 'const n = items.length\n' + line + '\n'
        assert.equal(codeOf(html), display)
        if (transport) {
          const payload = payloadOf(html, env, transport)
          const [, a, b] = payload.ranges.find(([i]) => payload.scopes[i] === 'hl-pre-lines-emphasis')
          assert.equal(display.slice(a, b), line)
        }
      }
    }
  }
}

for (const lang of ['js', 'ts']) {
  const code = 'const x = 1 // 初期値。 [note]\nconst pct = (total / count) * 100'
  for (const suffix of [' // 割合を求める。 [note]', '\nprint(pct) // 結果。 [note]']) {
    const html = plain.render(block(lang, code + suffix))
    assert.deepEqual(rangesOf(html), ['1', suffix.startsWith('\n') ? '3' : '2'])
    assert.equal(codeOf(html), 'const x = 1\nconst pct = (total / count) * 100' +
      (suffix.startsWith('\n') ? '\nprint(pct)' : '') + '\n')
  }
  for (const prefix of ['return', 'throw', 'yield', 'const re =', '() =>', 'if (ok)', 'while (ok)', 'for (const x of xs)']) {
    preserve(lang, prefix + ' /[ // ]/.test(raw) // sample [note]', '', plain)
  }
  const chain = 'const ratio = ' + 'getValue() / '.repeat(256) + 'count'
  const line = chain + '; if (ok) display(ratio)'
  assert.equal(codeOf(plain.render(block(lang, line + ' // result [note]'))), line + '\n')
  const controlled = 'if (ok) { ' + chain + ' }'
  assert.equal(codeOf(plain.render(block(lang, controlled + ' // ratio [note]'))), controlled + '\n')
  preserve(lang, chain + '; if (ok) /[ // ]/.test(raw) // sample [note]', '', plain)
  preserve(lang, 'if (ok) sum() / count; if (check(x)) /[ // ]/.test(raw) // literal [note]', '', plain)
  preserve(lang, 'if (total / count) /[ // ]/.test(raw) // sample [note]', '', plain)
}

// Each fragment has a stable namespace for navigation and API payloads.
for (const [md, transport] of noteParsers) {
  const tokens = md.parse(block('ts', 'const n = 1 // 数。 [note:key]', 'key: 詳細。'), {})
  for (const prefix of ['part-1', '章2', 'part-1']) {
    const env = { rendererFenceIdPrefix: prefix, locale: prefix === '章2' ? 'ja-JP' : 'en' }
    const html = md.renderer.render(tokens, md.options, env)
    const id = prefix + '-pre-line-note-1-1-1'
    for (const ending of ['', '-ref', '-detail']) {
      assert.ok(html.includes('id="' + id + ending + '"'))
      assert.ok(html.includes('href="#' + id + ending + '"'))
    }
    assert.ok(html.includes('aria-describedby="' + id + '"'))
    assert.ok(html.includes(prefix === '章2' ? 'aria-label="注1の詳細を読む"' : 'aria-label="Read details for note 1"'))
    assert.equal(codeOf(html), 'const n = 1\n')
    if (transport) {
      assert.ok(html.includes('data-pre-highlight="' + prefix + '-hl-1"'))
      if (transport === 'env') assert.ok(env.rendererFenceCustomHighlights[prefix + '-hl-1'])
    }
  }
  assert.throws(() => md.renderer.render(tokens, md.options, { rendererFenceIdPrefix: 'bad"#' }), /rendererFenceIdPrefix/)
  assert.ok(md.renderer.render(tokens, md.options, {}).includes('id="pre-line-note-1-1-1"'))

  const range = (extra, notes = '1-2: A\n3-4: B', locale = 'en') => {
    const html = md.render(block('ts {start=10 ' + extra + '}', 'a\nb\nc\nd', notes), { locale })
    return [...html.matchAll(/data-pre-note-lines="([^"]+)"/g)].map(m => m[1])
  }
  assert.deepEqual(range('line-number-set="4:20"'), ['10–11', '2 lines'])
  assert.deepEqual(range('line-number-set="3:20"'), ['10–11', '20–21'])
  assert.deepEqual(range('line-number-set="2:11,4:13"'), ['10–11', '12–13'])
  assert.deepEqual(range('line-number-skip=2 line-number-set="2:50"'), ['2 lines', '11–12'])
  assert.deepEqual(range('line-number-skip=1-2', undefined, 'ja_JP'), ['2行分', '10–11'])
  assert.deepEqual(range('line-number-set="3:0" notes=below', '1-4: A\n2-3: B\n3-8: C'), ['4 lines', '2 lines', '0–1'])
  for (const attrs of ['wrap="false"', 'data-pre-wrap="false"', 'wrap pre-wrap="false"']) {
    assert.doesNotMatch(md.render(block('ts {start=1 ' + attrs + '}', 'x')), /data-pre-wrap=|white-space: pre-wrap/)
  }
}

{
  const md = MarkdownIt().use(markup, {
    omitInlineStyles: true,
    lineNoteLabel: (kind, n, env) => kind + ' "' + env.name + '" <' + n + '>',
  })
  const html = md.render(block('ts {start=10 line-number-set="3:50"}', 'a\nb\nc\nd', '1-2: first\n3-4: last'),
    { name: 'A&B', get locale() { assert.fail('custom labels own their locale') } })
  assert.match(html, /aria-label="note &quot;A&amp;B&quot; &lt;1&gt;"/)
  assert.match(html, /data-pre-note-lines="10–11"/)
  assert.match(html, /data-pre-note-lines="50–51"/)
  assert.match(html, /data-pre-line-label="51"/)
  assert.doesNotMatch(html, /style=/)
  assert.throws(() => MarkdownIt().use(markup, { lineNoteLabel: 'ignored' }), /lineNoteLabel/)
}

// The same TS type syntax must work with the built-in scanner and grammar.
for (const [md, transport] of noteParsers) {
  const statements = [
    'interface Box<T> { readonly value: T }',
    'type PickId<T extends Base> = Pick<T, "id">',
    'const table: Map<string, Array<User>> = new Map()',
    'const identity = <T>(x: T) => x',
    'const read = <T extends Record<string, unknown>>(item: T): T => item',
    'const get = <T extends { id: number }>(item: T) => item.id',
    'const wrap = <T extends (x: number) => number>(fn: T) => fn',
    'const apply = <T = (x: number) => number>(fn: T) => fn',
    'const run = <T extends (...args: A[]) => Promise<B>>(fn: T) => fn()',
    'function wrap<T extends object>(x: T): Box<T> { return { value: x } }',
    'const rows = await load<Array<Box<User>>>()',
    'if (active) { const avg = sum(items) / count }',
  ]
  for (const lang of ['ts', 'typescript']) {
    const env = {}
    const source = statements.map(line => line + ' // 説明 [note]').join('\n')
    const html = md.render(block(lang + ' {start=10 em-lines=5}', source), env)
    const display = statements.join('\n') + '\n'
    assert.equal(codeOf(html), display)
    assert.equal(rangesOf(html).length, statements.length)
    if (transport) {
      const payload = payloadOf(html, env, transport)
      const [, start, end] = payload.ranges.find(([i]) => payload.scopes[i] === 'hl-pre-lines-emphasis')
      assert.equal(display.slice(start, end), statements[4])
    }
  }
  const multiline = [
    'const values = <T extends Record<string, unknown>>(',
    '  rows: T[],',
    '  test: (row: T) => boolean,',
    ') => rows.filter(test)',
  ].join('\n')
  const typed = md.render(block('ts', multiline + ' // 条件で絞る。 [note]'))
  assert.equal(codeOf(typed), multiline + '\n')
  assert.deepEqual(rangesOf(typed), ['4'])
  preserve('ts', 'const el = <T>(text) // visible [note]\n</T>', '', md)
  preserve('ts', 'const el = <T>(text) // () => visible [note]\n</T>', '', md)
  preserve('ts', 'const el = <T extends>(text) // (x: number) => number [note]\n</T>', '', md)
  preserve('ts', 'export default<Card>hello // visible [note]\n</Card>', '', md)
}

// JSX children and attributes are displayed text. Preserve them even in a
// JS or TS fence, where a grammar can read the opening tag as a type cast.
const view = [
  'const View = () => <section style={{ color: "red" }}>',
  '  {articles[note]} // visible [note]',
  '  {/* keep [note] */}',
  '</section>',
].join('\n')
for (const [md, transport] of noteParsers) {
  for (const lang of ['jsx', 'tsx', 'js', 'ts']) {
    preserve(lang, view, '', md)
    preserve(lang, 'const v = <\n  b>text // visible [note]\n</b>', '', md)
    preserve(lang, 'function view() { return<div>() // visible [note]\n</div> }', '', md)
    preserve(lang, 'const v = < div\n  title="x">text // visible [note]\n</div>', '', md)
    preserve(lang, 'if (ok) <div // attributes\n  id={id}>text // visible [note]\n</div>', '', md)
    preserve(lang, 'const x = 1 // ok [note]\nreturn <p>visible // data [note]\n</p>', '', md)
    preserve(lang, 'const v = <>\n  // [note:text]\n  📚\n</>', 'text: visible', md)
    preserve(lang, 'const v = <UI.Card\n  title="quote\n  // visible [note]\n  end" />', '', md)
    const env = {}
    const html = md.render(block(lang + ' {em-lines=2}', view, '1-4: Component'), env)
    assert.equal(codeOf(html), view + '\n')
    assert.deepEqual(rangesOf(html), ['1-4'])
    if (transport) {
      const payload = payloadOf(html, env, transport)
      assert.equal(payload.lang, lang)
      const [, a, b] = payload.ranges.find(([i]) => payload.scopes[i] === 'hl-pre-lines-emphasis')
      assert.equal(view.slice(a, b), view.split('\n')[1])
    }
  }
  const tag = '<!-- previous --> <a title="C:\\">It\'s a link</a>\n<p>Example</p>'
  assert.equal(codeOf(md.render(block('html', tag + ' <!-- link [note] -->'))), tag + '\n')
  // A closed text element must not veto an independent HTML note.
  for (const inner of [
    '<title>Chapter</title>',
    '<TEXTAREA rows="2">\n  visible <!-- literal [note] -->\n</textarea>',
    '<style>p { color: red } /* visible [note] */</style>',
    '<script>\nconst n = 1 // keep [note]\n</script>',
  ]) {
    const code = inner + '\n<h1>Title</h1>'
    const html = md.render(block('html', code + ' <!-- heading [note] -->'))
    assert.equal(codeOf(html), code + '\n')
    assert.deepEqual(rangesOf(html), [String(code.split('\n').length)], inner)
  }
  const code = [
    'const ids = new Set<number>()',
    'const page = html`<div>',
    '  text // literal [note]',
    '</div>`',
    'const style = css`a { color: red } /* literal [note] */`',
    'const index = new Map<string, number>()',
    'const labels: Array<string> = []',
    'const identity = <T,>(x: T) => x',
    'const scale = 1 << 2',
    'const small = a<b',
    'const visible = Math.random() < chance',
    'const show = articles[note] < max',
  ].join('\n')
  const html = md.render(block('ts', code + ' // show [note]'))
  assert.equal(codeOf(html), code + '\n')
  assert.deepEqual(rangesOf(html), [String(code.split('\n').length)])
}

// Brackets in source must survive both discovery and extraction, even when
// sharing a fence or a line with a real annotation.
const indices = [
  'const article = articles[note]', 'const article = articles [note]',
  'const article = articles?.[note]', 'const article = articles\n[note]',
  'const article = articles\n  [note]', 'const names = [note]',
  'const s = " // sample [note]"', '// Read articles[note]',
]
for (const [md, transport] of noteParsers) {
  for (const lang of ['js', 'ts']) {
    const code = indices.join('\n')
    preserve(lang, code, '', md)
    const env = {}
    const suffix = 'const item = articles[note]'
    const display = code + '\n' + suffix + '\n'
    const html = md.render(block(lang, code + '\n' + suffix + ' // value [note:key]', 'key: details'), env)
    assert.equal(codeOf(html), display)
    assert.deepEqual(rangesOf(html), [String(display.split('\n').length - 1)])
    assert.match(html, />value<a /)
    assert.match(html, />details<\/span>/)
    if (transport) assert.equal(payloadOf(html, env, transport).textLength, display.length)
  }
}
calls.length = 0

// Inside double quotes, a command substitution can contain another quoted
// string. A hash in the inner string is data even at the end of a source row.
for (const [md] of noteParsers) {
  for (const info of ['sh', 'bash', 'shell', 'console', 'samp', '{samp}', 'bash {samp}']) {
    for (const text of [
      'echo "$(echo "A # keep [note]\nB")"',
      'text="$(printf \'%s\' "Title # keep [note]\nbody")"',
      'printf "%s" "`echo "A # keep [note]\nB"`"',
      "printf '%s' $'can\\'t # keep [note]\nend'",
    ]) {
      preserve(info, text, '', md)
      const numeric = md.render(block(info, text, '1: explanation'))
      assert.equal(codeOf(numeric), text + '\n')
      assert.deepEqual(rangesOf(numeric), ['1'])
    }
    preserve(info, 'echo "$(echo "A # [note:k]\nB")"', 'k: literal', md)
    preserve(info, "printf $'can\\'t # [note:k]\nend'", 'k: literal', md)
    for (const simple of ['echo "${name}"', "printf $'can\\'t'", "printf 'path\\'"]) {
      const html = md.render(block(info, simple + ' # show [note]'))
      assert.equal(codeOf(html), simple + '\n')
      assert.deepEqual(rangesOf(html), ['1'])
    }
  }
}

// Terminal notes use the same # syntax with or without a loaded grammar.
for (const info of ['sh', 'samp']) {
  preserve(info, "echo $$'path\\' \"it's # keep [note]\nx\"", '', plain)
}
preserve('samp', "echo \\$'path\\' \"it's # keep [note]\nx\"", '', plain)

const terminalSource = [
  '$ npm test  # Run the suite. [note]',
  '# Timings [note-start]',
  'parse 12ms',
  'render 7ms  # [note-end]',
  '# Final result [note]',
  'Passed 📚',
  '4 files  # [note:files]',
].join('\n')
const terminalText = '$ npm test\nparse 12ms\nrender 7ms\nPassed 📚\n4 files\n'
const terminalDefs = 'files: Files checked.'
for (const lang of ['samp', '{samp}', 'console', 'shell', 'bash {samp}']) {
  const source = block(lang, terminalSource, terminalDefs)
  for (const [md, transport] of noteParsers) {
    const env = {}
    const tokens = md.parse(source, env)
    assert.equal(tokens.length, 1, lang)
    assert.equal(tokens[0].content, terminalSource + '\n')
    assert.deepEqual(tokens[0].map, [0, source.trimEnd().split('\n').length])
    const html = md.renderer.render(tokens, md.options, env)
    assert.match(html, /<samp\b[^>]*data-pre-line-notes="true"/)
    assert.equal(codeOf(html), terminalText, lang)
    assert.deepEqual(rangesOf(html), ['1', '2-3', '4', '5'])
    assert.match(html, /role="note"[^>]*>Files checked\.<\/span>/)
    if (transport) {
      const payload = payloadOf(html, env, transport)
      assert.equal(payload.textLength, terminalText.length)
      assert.ok(payload.ranges.every(([, start, end]) => start >= 0 && end <= terminalText.length))
    }
  }
}
for (const md of [plain, fromComments]) {
  for (const [info, line, kept] of [
    ['samp', 'Build complete  # Result [note]', 'Build complete'],
    ['{samp}', 'Build complete  # Result [note]', 'Build complete'],
    ['shell {code}', 'ls # List files [note]', 'ls'],
    ['ts {samp}', 'const x = 1 // Value [note]', 'const x = 1'],
    ['console', '# whoami  # Show the current user [note]', '# whoami'],
    ['samp', "Can't open file  # Reason [note]", "Can't open file"],
    ['samp', 'C:\\out\\index.html  # Path [note]', 'C:\\out\\index.html'],
    ['samp', 'https://example.org/#top  # Link [note]', 'https://example.org/#top'],
  ]) {
    const html = md.render(block(info, line))
    assert.equal(codeOf(html), kept + '\n')
    assert.deepEqual(rangesOf(html), ['1'])
    assert.ok(html.includes(info.endsWith('{code}') ? '<code ' : '<samp '))
  }
  preserve('samp', 'hello # text\n# whoami\nroot', '', md)
  preserve('console', '$ echo "# text [note]"\nvalue# text [note]', '', md)
  preserve('console', '$ echo \\# literal [note]', '', md)
  preserve('shell', "$ cat <<'END'\nvalue # data [note]\nEND", '', md)
  preserve('samp', 'start # missing end [note-start]\nend', '', md)
  preserve('samp', 'x # [note:missing]', 'other: other', md)
  preserve('unknown {samp}', 'x # data [note]', '', md)
  const numeric = md.render(block('samp', 'literal # marker [note]', '1: numeric'))
  assert.equal(codeOf(numeric), 'literal # marker [note]\n')
  assert.match(numeric, /role="note"[^>]*>numeric<\/span>/)
}
preserve('samp', 'x # text [note]', '', MarkdownIt().use(markup))
preserve('shell', 'x # text [note]', '', MarkdownIt().use(api, {
  lineNoteComments: true, customHighlight: role({ highlighter, lineFeatureStrategy: 'disable' }),
}))
const noGrammar = MarkdownIt().use(markup, {
  useHighlightPre: true,
  lineNoteComments: { highlighter: { getLanguage() { throw Error('no grammar') } } },
})
for (const lang of ['samp', '{samp}', 'console', 'shell']) {
  assert.deepEqual(rangesOf(noGrammar.render(block(lang, 'x # text [note]'))), ['1'])
}
const bareSample = MarkdownIt({ highlight() { throw Error('samp skips the markup callback') } })
  .use(markup, { lineNoteComments: true, useHighlightPre: true })
assert.equal(codeOf(bareSample.render(block('samp', 'x # text [note]'))), 'x\n')

// A standalone instruction adds no blank row. Existing blank lines and an
// ordinary comment on the target survive in the code and in the highlighter.
for (const md of [plain, fromComments, withHljs, MarkdownIt().use(api, {
  lineNoteComments: true, customHighlight: role({ highlighter }),
})]) {
  for (const gap of ['', '\n', '\n\n']) {
    const code = 'const count = articles.length // 下書きは除外済み。'
    const prefix = 'const articles = published\n' + gap
    const src = prefix + '// [note:件数]\n' + code
    const tokens = md.parse(block('js {start=10}', src, '件数：公開記事の数。'), {})
    assert.equal(tokens.length, 1)
    const env = {}
    const html = md.renderer.render(tokens, md.options, env)
    assert.equal(tokens[0].content, src + '\n')
    assert.equal(codeOf(html), prefix + code + '\n')
    assert.deepEqual(rangesOf(html), [String(2 + gap.length)])
    assert.match(html, />公開記事の数。<\/span>/)
    assert.doesNotMatch(html, /data-pre-detail/)
    if (env.rendererFenceCustomHighlights) {
      assert.equal(Object.values(env.rendererFenceCustomHighlights)[0].textLength, codeOf(html).length)
    }
  }
  const source = block('ts {wrap start=1}', [
    'x // A < B & C [note:one]',
    'y // Second [note]',
    '// Summary [note-start:two-part]',
    'if (x) {',
    '  use(x)',
    '} // [note-end]',
  ].join('\n'), 'two-part: Longer explanation.\none: <script>alert(1)</script>\n  More: 12\n  {width="12rem"}')
  const html = md.render(source)
  assert.deepEqual(rangesOf(html), ['1', '2', '3-5'])
  assert.equal(codeOf(html), 'x\ny\nif (x) {\n  use(x)\n}\n')
  assert.match(html, /data-pre-detail-count="2"/)
  assert.match(html, /data-pre-note-width="12rem">A &lt; B &amp; C<a /)
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;\nMore: 12/)
  assert.equal(html.split('Longer explanation.').length, 2)
  const pairs = [...html.matchAll(/class="pre-line-note-more" href="#([^"]+)-detail"[^>]*>(\d+)<\/a>/g)]
  assert.deepEqual(pairs.map(m => m[2]), ['1', '3'])
  for (const [, id, index] of pairs) {
    assert.ok(html.includes('id="' + id + '-detail" tabindex="-1">'))
    assert.ok(html.includes('href="#' + id + '" aria-label="Back to summary for note ' + index + '"'))
  }
  preserve('ts', '// [note:key]\n\nx', 'key: explanation', md)
  preserve('ts', 'x // valid [note]\ny // [note:missing]', '', md)
  preserve('ts', 'x // legacy {note}', '', md)
  preserve('ts', 'x // [^a]', '[^a]: legacy', md)
}
calls.length = 0
for (const [code, defs] of [
  ['x // [note]', ''],
  ['x // [note-start]\ny // [note-end]', ''],
  ['x // [note:]', 'k: invalid'],
  ['x // [note:wrong key]', 'wrong key: invalid'],
  ['x // [note:42]', 'name: invalid'],
  ['x // [note:1-3]', 'a: invalid'],
  ['x // [note-start:k]\ny // [note-end:k]', 'k: invalid'],
  ['x // [note:k] [note]', 'k: duplicate'],
  ['x // one [note:k]', '1: first\nk: mixed'],
  ['x // one [note:k]', 'k: duplicate\nk: duplicate'],
  ['// [note:k]\n// ordinary\nx', 'k: unclear'],
  ['x // one [note:k]', ''],
]) preserve('ts', code, defs, plain)

for (const md of [plain, MarkdownIt().use(markup, options).use(attrs),
  MarkdownIt().use(attrs).use(api, { ...options, customHighlight: role({ highlighter }) })]) {
  for (const [code, defs] of [['x // Brief [note:k]', 'k: details'], ['x', '1: numeric']]) {
    const html = md.render(block('js {notes=below wrap}', code, defs))
    assert.match(html, /data-pre-line-notes-layout="list"/)
    assert.doesNotMatch(html, / notes=|data-pre-row[=-]/)
    assert.equal(codeOf(html), 'x\n')
    assert.deepEqual(rangesOf(html), ['1'])
  }
}

for (const bad of ['a:', 'a: a\na: b', 'a: a\nb: b', 'b: wrong', 'a: a\n1: mixed']) {
  preserve('ts', 'x // [note:a]', bad)
}
preserve('ts', 'x // [note:a]\ny // [note:a]', 'a: repeated')
preserve('ts', '// [note:a]\n// [note:b]\nx', 'a: A\nb: B')
preserve('ts', '// [note:a]\n// extra [note]\nx', 'a: A')
preserve('ts', 'x // text [note]', '', MarkdownIt().use(api, {
  lineNoteComments: 'false', customHighlight: role({ highlighter }),
}))
assert.equal(codeOf(fromComments.render(block('ts', 'x\u00a0 // note [note]'))), 'x\u00a0\n')
preserve('ts', 'x // text [note]', '', MarkdownIt().use(fence))
preserve('ts', 'x // text [note]', '', MarkdownIt().use(fence, { lineNoteComments: false }))
preserve('ts', 'x // text [note]', '', MarkdownIt().use(fence, {
  lineNoteComments: { highlighter: { getLanguage() { throw Error('unavailable') } } },
}))
for (const [lang, text] of [
  ['ts', '/*\nfirst\nx // sample [note]\n*/'],
  ['js', 'const a = `one\ntwo\nx // literal [note]\n`'],
  ['js', 'const pattern = /[ // ]/ // sample [note]'],
  ['js', 'if (ok) /[ // ]/.test(raw) // sample [note]'],
  ['rb', 'pattern = /[ # ]/ # sample [note]'],
  ['sh', 'echo ${name:- # fallback} # sample [note]'],
  ['css', '/* first */ /*\nx /* data [note] */\n*/'],
  ['ts', 'const nested = `${`abc`}\nvalue // text [note]\n`'],
  ['py', 's = """\n# note [note]\nline\n"""'],
  ['xml', '<![CDATA[\nx <!-- text [note] -->\n]]>'],
  ['html', '<script>\nconst value = `\nx <!-- sample [note] -->\n`\n</script>'],
  ['yaml', 'text: |2-\n  data # sample [note]\n  more'],
  ['sql', 'SELECT \'a\nx -- note [note]\nb\''],
  ['rb', 'msg = <<~TXT\nx # sample [note]\nTXT'],
  ['ps1', '$text = @"\nx # data [note]\n"@'],
  ['lua', 'local a = [[\nx -- data [note]\n]]'],
  ['unknown', 'x // text [note]'],
]) preserve(lang, text, '', plain)
for (const [lang, text, expectedCode] of [
  ['js', 'const url = "https://host/" // URL [note]', 'const url = "https://host/"'],
  ['ts', 'const path = `/books/${book.id}` // path [note]', 'const path = `/books/${book.id}`'],
  ['py', 'name = "#blue" # color [note]', 'name = "#blue"'],
  ['py', 'value = 1 # start [note]\ndoc = """text"""', 'value = 1\ndoc = """text"""'],
  ['py', 'x = 1 # value [note]\ns = """text"""\nitems[note]', 'x = 1\ns = """text"""\nitems[note]'],
  ['py', 'x = 1 # value [note]\ns = """text"""\nitems [note]', 'x = 1\ns = """text"""\nitems [note]'],
  ['js', 'x // ok [note]\nconst re = /book/\nitems [note]', 'x\nconst re = /book/\nitems [note]'],
  ['js', 'const ratio = total / count // average [note]', 'const ratio = total / count'],
  ['sh', 'echo ${name} # display [note]', 'echo ${name}'],
  ['sh', 'cat <<END\nx # data [note]\nEND\nls # list [note]', 'cat <<END\nx # data [note]\nEND\nls'],
  ['sql', "SELECT '--' -- text [note]", "SELECT '--'"],
  ['sql', 'SELECT 1 -- One [note]\nSELECT $$data$$;', 'SELECT 1\nSELECT $$data$$;'],
]) {
  const html = plain.render(block(lang, text))
  assert.equal(codeOf(html), expectedCode + '\n')
  assert.equal(rangesOf(html).length, 1)
}
preserve('ts', 'x // [note:a]', 'a: a', MarkdownIt().use(api, {
  ...options, customHighlight: role({ highlighter, lineFeatureStrategy: 'disable' }),
}))
const numeric = fromComments.render(block('ts', 'x // text [note]', '1: numeric'))
assert.equal(codeOf(numeric), 'x // text [note]\n')
assert.match(numeric, /role="note"[^>]*>numeric<\/span>/)
for (const indent of ['  ', '\t']) {
  for (const head of [' 1: time', ' key: time']) {
    const code = head.includes('key') ? 'x // [note:key]\ny' : 'x\ny'
    const defs = head + '\n' + indent + '2:30 pm\n' + indent + '12：30\n' + indent + '2-3: text'
    const html = plain.render(block('js', code, defs))
    assert.deepEqual(rangesOf(html), ['1'])
    assert.ok(html.includes('time\n2:30 pm\n12：30\n2-3: text'))
  }
}
const withMark = block(' {comment-mark="#"}', '# kept\n  # 先頭 [note]\nvalue = 1')
for (const md of [MarkdownIt().use(attrs).use(markup, { lineNoteComments: true }),
  MarkdownIt().use(api, { lineNoteComments: true }).use(attrs)]) {
  const html = md.render(withMark)
  assert.equal(codeOf(html), '# kept\nvalue = 1\n')
  assert.deepEqual(rangesOf(html), ['2'])
}

for (const [lang, text] of [
  ['html', '<p>test</p> <!-- text [note] -->\t'],
  ['css', 'a {} /* text [note] */  '],
  ['shell {code}', 'ls # text [note]'], ['c++', 'run(); // text [note]'],
  ['c#', 'run(); // text [note]'], ['php', '<?php echo 1; # text [note]'],
]) assert.deepEqual(rangesOf(fromComments.render(block(lang, text))), ['1'], lang)

const original = 'const x = 1 // [note:key]'
const originalSource = block('ts', original, 'key: <value>')
let mismatchCalls = 0
const mismatch = MarkdownIt({ highlight() {
  mismatchCalls++
  return '<pre class="discard"><code>bad\nmapping\n</code></pre>'
} }).use(markup, options)
const retry = mismatch.render(originalSource)
assert.equal(mismatchCalls, 1)
assert.doesNotMatch(retry, /discard|bad\nmapping/)
assert.equal(codeOf(retry), original + '\n')
assert.match(retry, /key: &lt;value&gt;/)
const owned = MarkdownIt({ highlight: text => '<pre><code>' + text + '</code></pre>' })
  .use(markup, { ...options, useHighlightPre: true })
preserve('ts', original, 'key: field', owned)
const ownedFallback = MarkdownIt()
  .use(api, { ...options, useHighlightPre: true, customHighlight: {
    provider: 'custom', fallback: 'markup', getRanges() { throw Error('fallback') },
  } })
let highlightReads = 0
Object.defineProperty(ownedFallback.options, 'highlight', { get() {
  highlightReads++
  return code => '<pre><code>' + code + '</code></pre>'
} })
const restored = ownedFallback.render(originalSource)
assert.equal(highlightReads, 1)
assert.equal(codeOf(restored), original + '\n')
assert.match(restored, /key: &lt;value&gt;/)
for (const fallback of ['plain', 'markup']) {
  let seen
  const md = MarkdownIt().use(fence, {
    ...options, highlightRenderer: 'api',
    customHighlight: { provider: 'custom', fallback, getRanges(code, lang, { token }) {
      seen = [code, token.content]
      throw Error('fallback')
    } },
  })
  assertNotes(md.render(input))
  assert.deepEqual(seen, [expected, expected])
}
let scans = 0
const grammar = highlighter.getLanguage('typescript')
const partial = MarkdownIt().use(markup, {
  lineNoteComments: { highlighter: { getLanguage: () => ({
    name: grammar.name,
    tokenizeLine(line, stack) { scans++; return grammar.tokenizeLine(line, stack) },
  }) } },
})
const tail = 'first()\n\n' + 'next()\n'.repeat(1000)
assert.equal(codeOf(partial.render(block('ts', '// text [note]\n' + tail))), tail + '\n')
assert.equal(scans, 2)
for (const [first, rest] of [
  ['x', tail + 'items[note]'],
  ['x', tail + 'items [note]'],
  ['x', tail + '// old [note-other]'],
  ['const ok = count(items) < limit', 'const page = html`<p>example</p>`'],
]) {
  scans = 0
  const source = block('ts', first + ' // value [note]\n' + rest)
  assert.equal(codeOf(partial.render(source)), first + '\n' + rest + '\n')
  assert.equal(scans, 1)
}
const counted = { calls: 0, getLanguage(lang) { this.calls++; return highlighter.getLanguage(lang) } }
const plugin = MarkdownIt().use(markup, { lineNoteComments: { highlighter: counted } })
plugin.render(block('js', 'x // unmarked') + block('ts', 'x', '1: numeric'))
plugin.render(block('js', 'data[note]\nstore[notebook]\nconst s = " [note]"\n// [notes]'))
plugin.render(block('js', indices.join('\n')))
plugin.render(block('jsx', view) + block('tsx', view))
plugin.render(block('python', 'items [note]\nitems[note:start]'))
assert.equal(counted.calls, 0)
assertNotes(plugin.render(input))
assert.equal(counted.calls, 1)
plugin.use(markup)
preserve('ts', original, 'key: disabled', plugin)
assert.equal(counted.calls, 1)
assert.match(fromComments.render(block('ts', 'x\ny\nz', '1-2: a\n2-3: b')), /data-pre-line-notes-layout="list"/)

{
  const md = MarkdownIt().use(markup, { lineNoteComments: {
    get highlighter() { throw Error('terminal and explicit markers need no grammar') },
  } })
  for (const info of ['samp', 'console', 'shell', 'bash {samp}', '{comment-mark="#"}']) {
    assert.equal(codeOf(md.render(block(info, '# text [note]\nx'))), 'x\n')
  }
  const empty = block('js', 'x // literal [note]') + '~~~notes\n~~~\n'
  assert.equal(plain.parse(empty, {}).length, 2)
  assert.equal(codeOf(plain.render(empty)), 'x // literal [note]\n')
  const below = plain.render(block('js {notes=below em-lines=1-3}',
    'a // short [note-start:k]\nb // [note-end]\nc', 'k: long'))
  assert.doesNotMatch(below, /data-pre-(?:detail|row)/)
  assert.match(below, /class="pre-line-range /)
  assert.match(below, /class="pre-line-note-summary"/)
  assert.match(below, />long<\/span>/)
}

// Wrap policy and display indentation are independent. Explicit zero is an override.
const preTag = html => html.match(/<pre\b[^>]*>/)[0]
for (const plugin of [markup, api]) {
  const opts = plugin === api ? { customHighlight: { provider: 'custom', getRanges: () => [] } } : {}
  const parser = MarkdownIt().use(plugin, { ...opts, wrapIndent: 3 }).use(attrs)
  const render = (info, definitions = '') => parser.render(block(info, '  first\n    second', definitions))
  assert.doesNotMatch(preTag(render('ts')), /wrap-indent|text-indent/)
  assert.doesNotMatch(preTag(render('ts {wrap-indent=4}')), /wrap-indent|text-indent/)
  for (const [info, indent] of [
    ['ts {wrap}', 3], ['ts {wrap wrap-indent=0}', 0],
    ['samp {pre-wrap wrap-indent="2"}', 2], ['ts {wrap wrap-indent=-2}', 3],
    ['ts {wrap data-pre-wrap-indent="5"}', 5],
  ]) {
    const html = render(info)
    assert.equal(codeOf(html), '  first\n    second\n')
    assert.ok(preTag(html).includes(`data-pre-wrap-indent="${indent}"`))
    assert.ok(preTag(html).includes(`text-indent: min(${indent}ch, 25%) hanging each-line;`))
    assert.doesNotMatch(html, /<(?:code|samp)\b[^>]*wrap-indent/)
  }
  const notesOnly = preTag(render('ts {wrap-indent=2}', '1-2: both'))
  assert.match(notesOnly, /data-pre-wrap-indent="2"/)
  assert.doesNotMatch(notesOnly, /data-pre-wrap=|white-space:/)
  assert.match(preTag(render('ts', '1: first')), /data-pre-wrap-indent="3"/)
  const cssOnly = MarkdownIt().use(plugin, { ...opts, wrapIndent: 2, setPreWrapStyle: false })
  assert.equal(preTag(cssOnly.render(block('ts {wrap}', 'a'))).replace(/ data-pre-highlight="[^"]*"/, ''),
    '<pre data-pre-wrap="true" data-pre-wrap-indent="2">')
}
assert.doesNotMatch(preTag(plain.render(input)), /wrap-indent|text-indent/)
assert.doesNotMatch(preTag(plain.render(block('ts {wrap wrap-indent="1;position:fixed"}', 'a'))),
  /wrap-indent|text-indent|position/)
const withPre = MarkdownIt({ highlight: src => '<pre data-pre-wrap-indent="8" style="color:red"><code>' + src + '</code></pre>' })
  .use(markup, { wrapIndent: 2 })
const mergedPre = preTag(withPre.render(block('ts {wrap wrap-indent=4}', 'a')))
assert.match(mergedPre, /data-pre-wrap-indent="4"/)
assert.equal(mergedPre.match(/data-pre-wrap-indent/g).length, 1)
assert.match(mergedPre, /color:red; white-space: pre-wrap; overflow-wrap: anywhere; text-indent: min\(4ch, 25%\)/)

// Note layout always uses data attributes. Omission also covers counters and wrapping.
for (const plugin of [markup, api]) {
  const options = plugin === api ? { customHighlight: { provider: 'custom', getRanges: () => [] } } : {}
  const sample = block('ts {start=4 wrap}', 'a')
  const render = overrides => MarkdownIt().use(plugin, { ...options, ...overrides }).render(sample)
  const defaults = render()
  assert.match(defaults, /counter-set:pre-line-number 4;/)
  assert.match(defaults, /white-space: pre-wrap;/)
  assert.equal(render({ omitInlineStyles: false }), defaults)
  assert.equal(render({ omitInlineStyles: 'true' }), defaults)
  assert.doesNotMatch(render({ omitInlineStyles: true, setPreWrapStyle: true }), / style=/)
  const wrapOnly = render({ setPreWrapStyle: false })
  assert.match(wrapOnly, /counter-set:pre-line-number 4;/)
  assert.doesNotMatch(wrapOnly, /white-space:/)
  assert.throws(() => MarkdownIt().use(plugin, { setInlineStyle: false }), /omitInlineStyles: true/)

  const md = MarkdownIt().use(plugin, { ...options, lineNoteComments: true, omitInlineStyles: true })
  const input = block('ts {start=41 wrap wrap-indent=2 line-number-skip=2 line-number-set="2:40,4:0" em-lines=1-4}',
    'first\nsecond\nthird\nfourth\nlast', '1-2: pair {width="50%"}\n4: after reset')
  const html = md.render(input)
  assert.doesNotMatch(html, / style=/)
  assert.match(html, /data-pre-row-count="4"/)
  assert.match(html, /data-pre-row-span="3"/)
  assert.match(html, /data-pre-line-note-label="4" data-pre-row="3"/)
  assert.match(html, /data-pre-note-width="50%"/)
  assert.match(html, /data-pre-wrap="true"/)
  assert.match(html, /data-pre-wrap-indent="2"/)
  assert.deepEqual([...html.matchAll(/data-pre-line-label="(\d+)"/g)].map(m => m[1]), ['41', '42', '0', '1'])
  assert.equal(codeOf(html), 'first\nsecond\nthird\nfourth\nlast\n')
  const noNumbers = MarkdownIt().use(plugin, { ...options, setLineNumber: false })
  assert.match(noNumbers.render(input), /data-pre-line-numbers="false"/)
  assert.match(md.render(block('ts {start=invalid}', 'a', '1: note')), /data-pre-line-numbers="false"/)
  const normal = md.render(block('ts {start=1 wrap}', 'a // A [note]\nb // B [note]'))
  assert.doesNotMatch(normal, / style=|data-pre-line-label=/)
  assert.deepEqual(rangesOf(normal), ['1', '2'])
  assert.match(md.render(block('ts {start=0 style="color:red"}', 'a')), /style="color:red"/)
  assert.doesNotMatch(md.render(block('ts {start=0 wrap}', 'a')), / style=/)
}
const styled = MarkdownIt({ highlight: value => '<pre style="color:red"><code>' + value + '</code></pre>' })
  .use(markup, { omitInlineStyles: true, setPreWrapStyle: true })
assert.match(preTag(styled.render(block('ts {wrap}', 'x'))), /style="color:red"/)

const disabled = MarkdownIt().use(api, {
  wrapIndent: 3, customHighlight: { provider: 'custom', getRanges: () => [], lineFeatureStrategy: 'disable' },
})
assert.doesNotMatch(preTag(disabled.render(block('ts', 'a', '1: note'))), /wrap-indent|text-indent/)

// Disabling line features must also skip setup and counter styles. Keep the
// author's styles, wrapping and forwarded attributes through both fallbacks.
for (const fallback of [null, 'plain', 'markup']) {
  const decisions = []
  const providerAttrs = []
  const md = MarkdownIt({ highlight: code => '<span>' + code + '</span>' }).use(api, {
    lineNoteComments: true, wrapIndent: 2,
    get lineEndSpanThreshold() { assert.fail('disabled threshold') },
    get setLineEndSpan() { assert.fail('disabled threshold alias') },
    get lineEndSpanClass() { assert.fail('disabled spacer class') },
    onFenceDecision: event => decisions.push(event),
    customHighlight: { provider: 'custom', lineFeatureStrategy: 'disable', fallback,
      getRanges(code, lang, { token }) {
        providerAttrs.push(Object.fromEntries(token.attrs))
        if (fallback) throw Error('unavailable')
        return []
      } },
  })
  const code = '// original [note]\nx'
  const html = md.render(block('js {start=2 em-lines=1 comment-mark="//" style="color:red"}', code, '1: <explanation>'))
  assert.equal(codeOf(html), code + '\n')
  assert.equal(html.includes('<span>'), fallback === 'markup')
  assert.equal(html.split('1: &lt;explanation&gt;').length, 2)
  assert.equal(providerAttrs.length, 1)
  assert.equal(providerAttrs[0].style, 'color:red')
  assert.equal(providerAttrs[0]['data-pre-start'], '2')
  assert.equal(providerAttrs[0]['data-pre-line-notes'], undefined)
  assert.equal(providerAttrs[0]['data-pre-line-numbers'], undefined)
  assert.match(html, /<pre [^>]*style="color:red"><code [^>]*data-pre-start="2"/)
  assert.doesNotMatch(html, /class="pre-line|data-pre-line-notes|data-pre-wrap-indent|pre-wrapper-line-notes/)
  assert.equal(decisions.length, 1)
  assert.equal(decisions[0].lineNotes.reason, 'line-features-disabled')
  assert.ok(decisions[0].disabledFeatures.includes('line-notes'))
  const wrapped = md.render(block('js {start=2 wrap}', code))
  assert.match(wrapped, /data-pre-wrap-indent="2"/)
  assert.doesNotMatch(wrapped, /counter-set/)
  assert.equal(codeOf(wrapped), code + '\n')
}

// Report the original source row even after removing a standalone note.
// Enabling diagnostics must never change extraction, HTML or provider calls.
{
  const annotated = 'const n = 1 // count [note]'
  const unsafe = '// intro [note]\nrun()\nconst re = /x/\n' + annotated
  for (const renderer of [markup, api]) {
    for (const attrsFirst of [true, false]) {
      const md = MarkdownIt()
      const events = []
      if (attrsFirst) md.use(attrs)
      md.use(renderer, {
        lineNoteComments: true, onFenceDecision: event => events.push(event),
        customHighlight: { provider: 'custom', getRanges: () => [] },
      })
      if (!attrsFirst) md.use(attrs)
      md.render(block('js {start=1}', unsafe))
      assert.deepEqual(events[0].lineNotes, { status: 'skipped', reason: 'ambiguous-syntax', line: 3 })
    }
  }
  const badProvider = { provider: 'custom', fallback: 'markup', getRanges() { throw Error('fallback') } }
  const off = { ...badProvider, lineFeatureStrategy: 'disable' }
  const failed = { highlighter: { getLanguage() { throw Error('unloaded') } } }
  for (const [source, reason, line, opts = {}, highlight] of [
    [block('js', annotated)], [block('js', 'const a = articles[note]')],
    [block('js', unsafe), 'ambiguous-syntax', 3],
    [block('js', 'x // [note]'), 'invalid-marker', 1],
    [block('js', '// intro [note]\n\nrun()'), 'invalid-target', 2],
    [block('js', 'x // [note-end]'), 'invalid-range', 1],
    [block('js', 'x // first [note-start]'), 'invalid-range'],
    [block('js', 'x // [note:absent]', 'key: text'), 'invalid-definitions', 1],
    [block('js', 'x', '1: a\n1: b'), 'invalid-definitions'],
    [block('js', 'x', '2: missing'), 'invalid-target'],
    [block('jsx', annotated), 'unsupported-syntax'],
    [block('js', annotated), 'grammar-error', undefined, { lineNoteComments: failed }],
    [block('js', annotated), 'highlighter-owned', undefined, { useHighlightPre: true }, () => ''],
    [block('js', annotated), 'line-count-mismatch', undefined, {}, () => 'one\ntwo\n'],
    [block('js', annotated), 'line-features-disabled', undefined, { customHighlight: off }],
    [block('js', 'x', '1: a'), 'line-features-disabled', undefined, { customHighlight: off }],
    [block('js', 'x', '1: a'), 'line-features-disabled', undefined, { customHighlight: off, useHighlightPre: true },
      text => '<pre><code>' + text + '</code></pre>'],
    [block('js', annotated), 'highlighter-owned', undefined, { customHighlight: badProvider, useHighlightPre: true },
      text => '<pre><code>' + text + '</code></pre>'],
    [block('js', annotated), 'line-count-mismatch', undefined, { customHighlight: badProvider }, () => 'one\ntwo\n'],
  ]) {
    const calls = []
    const render = onFenceDecision => {
      const inputs = []
      const md = MarkdownIt(highlight ? { highlight(code) { inputs.push(code); return highlight(code) } } : {})
        .use(opts.customHighlight ? api : markup, { lineNoteComments: true, ...opts, onFenceDecision })
      const env = {}
      const tokens = md.parse(source, env)
      const html = md.renderer.render(tokens, md.options, env)
      if (onFenceDecision) assert.equal(calls.length, tokens.length)
      return [html, inputs]
    }
    assert.deepEqual(render(event => calls.push(event)), render(), source)
    const expected = reason && { status: 'skipped', reason, ...(line && { line }) }
    assert.deepEqual(calls[0].lineNotes, expected, source)
    if (opts.customHighlight) assert.equal(calls[0].reason, 'provider-error')
  }
  const calls = []
  const md = MarkdownIt().use(markup, { lineNoteComments: true, onFenceDecision: event => calls.push(event) })
  const tokens = md.parse(block('js', unsafe), {})
  const render = () => md.renderer.render(tokens, md.options, {})
  render()
  calls[0].lineNotes.reason = 'modified'
  render()
  assert.equal(calls[1].lineNotes.reason, 'ambiguous-syntax')
  tokens[0].content = 'plain\n'
  render()
  assert.equal(calls[2].lineNotes, undefined)
}

// A folded definition must survive every exit, including highlighter passthrough.
const unparsed = MarkdownIt({ highlight: text => '<pre>' + text + '</pre>' })
  .use(markup, { useHighlightPre: true })
const short = MarkdownIt({ highlight: () => 'one\n' }).use(markup)
const numericSource = block('ts {start=invalid}', 'a\nb', '1: <one>&\n2: second')
for (const md of [owned, unparsed, short, disabled, ownedFallback]) {
  const html = md.render(numericSource, {})
  assert.doesNotMatch(html, /data-pre-line-notes|pre-line-note-layer|data-pre-line-numbers/)
  assert.equal(html.match(/1: &lt;one&gt;&amp;\n2: second/g)?.length, 1)
}
for (const md of [plain, MarkdownIt().use(api, { customHighlight: { provider: 'custom', getRanges: () => [] } })]) {
  const html = md.render(block('ts', 'x\ny', '2: second\n3: beyond'))
  assert.doesNotMatch(html, /data-pre-line-notes/)
  assert.equal(html.match(/2: second\n3: beyond/g)?.length, 1)
  assert.deepEqual(rangesOf(md.render(block('ts', 'x\ny', '2-4: clipped'))), ['2'])
  assert.match(md.render('~~~ts\n~~~\n~~~notes\n1: empty\n~~~\n'), /1: empty/)
}

// Reuse the same parsed tokens through valid, invalid and reverted edits.
for (const renderer of [markup, api]) {
  const seen = []
  const md = MarkdownIt({ highlight(code) { seen.push(code); return '' } }).use(renderer, {
    lineNoteComments: true,
    customHighlight: { provider: 'custom', getRanges(code) { seen.push(code); return [['word', 0, 3]] } },
  })
  md.core.ruler.after('renderer_fence_line_notes', 'edit-code', state => {
    state.tokens[0].content = state.tokens[0].content.replace('old', 'new')
  })
  for (const [suffix, defs] of [['// inline [note]', ''], ['// [note:k]', 'k: named']]) {
    const env = {}
    const tokens = md.parse(block('js', 'old ' + suffix, defs), env)
    const render = () => md.renderer.render(tokens, md.options, {})
    const updated = render()
    assert.equal(codeOf(updated), 'new\n')
    assert.equal(seen.at(-1), 'new\n')
    assert.deepEqual(rangesOf(updated), ['1'])
    assert.equal(render(), updated)
    tokens[0].content = 'top\nvalue ' + suffix + '\n'
    assert.deepEqual(rangesOf(render()), ['2'])
    assert.equal(seen.at(-1), 'top\nvalue\n')
    tokens[0].content = 'changed\n'
    const invalid = render()
    assert.equal(codeOf(invalid), 'changed\n')
    assert.equal(seen.at(-1), 'changed\n')
    assert.doesNotMatch(invalid, /data-pre-line-notes/)
    if (defs) assert.equal(invalid.split(defs).length, 2)
    tokens[0].content = 'old ' + suffix + '\n'
    assert.equal(codeOf(render()), 'old\n')
  }
}

// Reuse only when the language and comment syntax still match the live token.
for (const renderer of [markup, api]) {
  const md = MarkdownIt().use(renderer, { lineNoteComments: true,
    customHighlight: { provider: 'custom', getRanges: () => [] } })
  const tokens = md.parse(originalSource, {})
  const render = () => md.renderer.render(tokens, md.options, {})
  const before = render()
  tokens[0].info = 'python'
  const changed = render()
  assert.equal(codeOf(changed), original + '\n')
  assert.doesNotMatch(changed, /pre-wrapper-line-notes/)
  assert.equal(changed.split('key: &lt;value&gt;').length, 2)
  tokens[0].info = 'ts'
  assert.equal(render(), before)
  tokens[0].content = 'a\rb // [note:key]\r\nc\n'
  const edited = render()
  assert.equal(codeOf(edited), 'a\rb\r\nc\n')
  assert.deepEqual(rangesOf(edited), ['2'])
}
for (const order of [[markup, attrs], [attrs, markup]]) {
  const md = MarkdownIt()
  for (const p of order) md.use(p, p === attrs ? { allowedAttributes: ['id'] } : { lineNoteComments: true })
  const html = md.render(block('{comment-mark="#"}', '# [note:k]\nx', 'k: kept'))
  assert.equal(codeOf(html), '# [note:k]\nx\n')
  assert.equal(html.split('k: kept').length, 2)
}

// A preview can switch renderers after parsing a named note.
{
  const md = MarkdownIt().use(markup, { lineNoteComments: true })
  const tokens = md.parse(originalSource, {})
  md.use(markup, { lineNoteComments: { highlighter: { getLanguage: () => null } } })
  const unavailable = md.renderer.render(tokens, md.options, {})
  assert.equal(codeOf(unavailable), original + '\n')
  assert.match(unavailable, /key: &lt;value&gt;/)
  md.use(api, { lineNoteComments: true, customHighlight: {
    provider: 'custom', getRanges: () => [], lineFeatureStrategy: 'disable',
  } })
  const html = md.renderer.render(tokens, md.options, {})
  assert.equal(codeOf(html), original + '\n')
  assert.match(html, /key: &lt;value&gt;/)
  assert.doesNotMatch(html, /data-pre-line-notes/)
}

highlighter.dispose()
console.log('line-note comments: languages, mappings, rendering and fallbacks passed')
