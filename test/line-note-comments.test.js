import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import attrs from 'markdown-it-attrs'
import footnotes from '@peaceroad/markdown-it-footnote-here'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import { createHighlighter } from 'shiki'
import hljs from 'highlight.js'
import fence from '../index.js'
import markup from '../src/entry/markup-highlight.js'
import api from '../src/entry/custom-highlight.js'
import { rfBasicShikiTheme as theme, createRfBasicShikiRoleCustomHighlightOptions as role } from '../theme/rf-basic/index.js'

const groups = [
  ['//', 'javascript typescript c cpp csharp java go rust php'],
  ['#', 'python shellscript powershell ruby yaml toml'],
  ['--', 'lua sql'],
  [';', 'clojure'], ['%', 'matlab'], ["'", 'vb'], ['!', 'fortran-free-form'],
  ['<!--', 'html xml', ' -->'], ['/*', 'css', ' */'],
]
const highlighter = await createHighlighter({
  langs: groups.flatMap(([, names]) => names.split(' ')),
  themes: [theme],
})
const options = { lineNoteComments: { highlighter } }
const fromComments = MarkdownIt().use(markup, options)
const plain = MarkdownIt().use(markup, { lineNoteComments: true })
const block = (lang, code, defs = '') => '~~~' + lang + '\n' + code + '\n~~~\n' +
  (defs ? '~~~line-notes\n' + defs + '\n~~~\n' : '')
const codeOf = html => {
  const content = html.match(/<(?:code|samp)\b[^>]*>([\s\S]*?)<\/(?:code|samp)>/)[1]
  return content.replace(/<[^>]*>/g, '').replace(/&(?:#x?[\da-f]+|[a-z]+);/gi, s => fromComments.utils.unescapeAll(s))
}
const rangesOf = html => [...html.matchAll(/<li [^>]*data-pre-line-note-label="([^"]+)"/g)].map(m => m[1])

for (const [mark, names, close = ''] of groups) {
  for (const name of names.split(' ')) {
    const text = name === 'php' ? '<?php\nvalue' : 'value'
    const source = block(name, text + ' ' + mark + ' 説明 {note}' + close)
    const html = fromComments.render(source)
    assert.equal(plain.render(source), html, name)
    assert.equal(codeOf(html), text + '\n', name)
    assert.match(html, /role="note"[^>]*>説明<\/span>/)
  }
}

const annotated = [
  '// 途中の空白は残す。 {note}',
  '// <b>本文</b> & "注" {note}',
  'const title = raw.trim()',
  'if (!title) { // [^empty] {note-start}',
  '  return "📚"',
  '} // {note-end}',
  'return title // [^last]',
].join('\n')
const defs = '[^last]: 末尾\n[^empty]: 既定値\n  空文字の場合\n  {width="12rem"}'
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
  const outer = render('1-8')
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
  const [token] = md.parse(block('{.language-js code start=7}', 'value // result {note}'), {})
  assert.deepEqual(token.attrs, [['class', 'example']])
  assert.equal(token.content, 'value // result {note}\n')
  token.attrSet('wrap', 'true')
  const html = md.renderer.render([token], md.options, {})
  assert.equal(codeOf(html), 'value\n')
  assert.match(html, /class="example language-js"/)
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
const withHljs = MarkdownIt({ highlight: (code, lang) => color(code, lang).value })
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
  const payload = transport === 'env' ? Object.values(env.rendererFenceCustomHighlights)[0]
    : JSON.parse(html.match(/<script [^>]+>(.*?)<\/script>/)[1])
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
  ['js', 'const raw = `sample\nvalue // 例 {note}\n`'],
  ['py', 'text = """\n# Example {note}\nbook\n"""'],
  ['bash', "cat <<'EOT'\necho ok # data {note}\nEOT"],
  ['yaml', 'text: |\n  # title {note}\n  text'],
  ['sql', 'SELECT $tag$\nx -- data {note}\n$tag$'],
  ['css', 'a {} /* 原文 */ /* text {note} */'],
  ['html', '<span title="x <!-- attr {note} -->">text</span>'],
  ['txt', 'x // comment {note}'], ['samp', '# prompt {note}\nrun'],
  ['ts {samp}', 'x // comment {note}'], ['{comment-mark="#"}', 'x # note {note}'],
  ['ts', '// no target {note}'], ['ts', '// text {note}\n\nx'],
  ['ts', 'x // start {note-start}\ny\n// {note-end}'], ['ts', 'x // {note-end}'],
  ['ts', 'x // start {note-start}\ny // extra {note}\nz // {note-end}'],
  ['c', 'x = 2 + \\\n// comment {note}\n3;'],
  ['ts', '// first {note}\nx // second {note}'],
  ['ts', 'x // [^lost] {note-start}\ny // {note-end}'],
]) {
  preserve(lang, text)
  preserve(lang, text, '', plain)
}
for (const bad of ['[^a]:', '[^a]: a\n[^a]: b', '[^a]: a\n[^b]: b', '[^b]: wrong', '[^a]: a\n1: mixed']) {
  preserve('ts', 'x // [^a]', bad)
}
preserve('ts', 'x // [^a]\ny // [^a]', '[^a]: repeated')
preserve('ts', '// [^a]\n// [^b]\nx', '[^a]: A\n[^b]: B')
preserve('ts', '// [^a]\n// extra {note}\nx', '[^a]: A')
preserve('ts', 'x // text {note}', '', MarkdownIt().use(api, {
  lineNoteComments: 'false', customHighlight: role({ highlighter }),
}))
assert.equal(codeOf(fromComments.render(block('ts', 'x\u00a0 // note {note}'))), 'x\u00a0\n')
preserve('ts', 'x // text {note}', '', MarkdownIt().use(fence))
preserve('ts', 'x // text {note}', '', MarkdownIt().use(fence, { lineNoteComments: false }))
preserve('ts', 'x // text {note}', '', MarkdownIt().use(fence, {
  lineNoteComments: { highlighter: { getLanguage() { throw Error('unavailable') } } },
}))
for (const [lang, text] of [
  ['ts', '/*\nx // sample {note}\n*/'],
  ['js', 'const pattern = /[ // ]/ // sample {note}'],
  ['js', 'if (ok) /[ // ]/.test(raw) // sample {note}'],
  ['rb', 'pattern = /[ # ]/ # sample {note}'],
  ['sh', 'echo ${name:- # fallback} # sample {note}'],
  ['css', '/* first */ /*\nx /* data {note} */\n*/'],
  ['ts', 'const nested = `${`abc`}\nvalue // text {note}\n`'],
  ['py', 's = """\n# note {note}\nline\n"""'],
  ['xml', '<![CDATA[\nx <!-- text {note} -->\n]]>'],
  ['html', '<script>\nconst value = `\nx <!-- sample {note} -->\n`\n</script>'],
  ['yaml', 'text: |2-\n  data # sample {note}\n  more'],
  ['sql', 'SELECT \'a\nx -- note {note}\nb\''],
  ['rb', 'msg = <<~TXT\nx # sample {note}\nTXT'],
  ['ps1', '$text = @"\nx # data {note}\n"@'],
  ['lua', 'local a = [[\nx -- data {note}\n]]'],
  ['unknown', 'x // text {note}'],
]) preserve(lang, text, '', plain)
for (const [lang, text, expectedCode] of [
  ['js', 'const url = "https://host/" // URL {note}', 'const url = "https://host/"'],
  ['ts', 'const path = `/books/${book.id}` // path {note}', 'const path = `/books/${book.id}`'],
  ['py', 'name = "#blue" # color {note}', 'name = "#blue"'],
  ['py', 'value = 1 # start {note}\ndoc = """text"""', 'value = 1\ndoc = """text"""'],
  ['js', 'const ratio = total / count // average {note}', 'const ratio = total / count'],
  ['sh', 'echo ${name} # display {note}', 'echo ${name}'],
  ['sh', 'cat <<END\nx # data {note}\nEND\nls # list {note}', 'cat <<END\nx # data {note}\nEND\nls'],
  ['sql', "SELECT '--' -- text {note}", "SELECT '--'"],
]) {
  const html = plain.render(block(lang, text))
  assert.equal(codeOf(html), expectedCode + '\n')
  assert.equal(rangesOf(html).length, 1)
}
preserve('ts', 'x // [^a]', '[^a]: a', MarkdownIt().use(api, {
  ...options, customHighlight: role({ highlighter, lineFeatureStrategy: 'disable' }),
}))
const numeric = fromComments.render(block('ts', 'x // text {note}', '1: numeric'))
assert.equal(codeOf(numeric), 'x // text {note}\n')
assert.match(numeric, /role="note"[^>]*>numeric<\/span>/)
const withMark = block(' {comment-mark="#"}', '# kept\n  # 先頭 {note}\nvalue = 1')
for (const md of [MarkdownIt().use(attrs).use(markup, { lineNoteComments: true }),
  MarkdownIt().use(api, { lineNoteComments: true }).use(attrs)]) {
  const html = md.render(withMark)
  assert.equal(codeOf(html), '# kept\nvalue = 1\n')
  assert.deepEqual(rangesOf(html), ['2'])
}

for (const [lang, text] of [
  ['html', '<p>test</p> <!-- text {note} -->\t'],
  ['css', 'a {} /* text {note} */  '],
  ['shell {code}', 'ls # text {note}'], ['c++', 'run(); // text {note}'],
  ['c#', 'run(); // text {note}'], ['php', '<?php echo 1; # text {note}'],
]) assert.deepEqual(rangesOf(fromComments.render(block(lang, text))), ['1'], lang)

const original = 'const x = 1 // [^key]'
const originalSource = block('ts', original, '[^key]: <value>')
const mismatch = MarkdownIt({ highlight: () => 'bad\nmapping\n' }).use(markup, options)
const retry = mismatch.render(originalSource)
assert.equal(codeOf(retry), original + '\n')
assert.match(retry, /\[\^key\]: &lt;value&gt;/)
const owned = MarkdownIt({ highlight: text => '<pre><code>' + text + '</code></pre>' })
  .use(markup, { ...options, useHighlightPre: true })
preserve('ts', original, '[^key]: field', owned)
const ownedFallback = MarkdownIt({ highlight: code => '<pre><code>' + code + '</code></pre>' })
  .use(api, { ...options, useHighlightPre: true, customHighlight: {
    provider: 'custom', fallback: 'markup', getRanges() { throw Error('fallback') },
  } })
const restored = ownedFallback.render(originalSource)
assert.equal(codeOf(restored), original + '\n')
assert.match(restored, /\[\^key\]: &lt;value&gt;/)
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
assert.equal(codeOf(partial.render(block('ts', '// text {note}\n' + tail))), tail + '\n')
assert.equal(scans, 2)
const counted = { calls: 0, getLanguage(lang) { this.calls++; return highlighter.getLanguage(lang) } }
const plugin = MarkdownIt().use(markup, { lineNoteComments: { highlighter: counted } })
plugin.render(block('js', 'x // unmarked') + block('ts', 'x', '1: numeric'))
assert.equal(counted.calls, 0)
assertNotes(plugin.render(input))
assert.equal(counted.calls, 1)
plugin.use(markup)
preserve('ts', original, '[^key]: disabled', plugin)
assert.equal(counted.calls, 1)
assert.match(fromComments.render(block('ts', 'x\ny\nz', '1-2: a\n2-3: b')), /data-pre-line-notes-layout="list"/)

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
  const normal = md.render(block('ts {start=1 wrap}', 'a // A {note}\nb // B {note}'))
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

highlighter.dispose()
console.log('line-note comments: languages, mappings, rendering and fallbacks passed')
