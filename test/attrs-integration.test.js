import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import peaceroad from '@peaceroad/markdown-it-attrs'
import upstream from 'markdown-it-attrs'
import fence from '../index.js'
import markup from '../src/entry/markup-highlight.js'
import api from '../src/entry/custom-highlight.js'

const input = [
  '~~~js {#demo .extra start=2 em-lines=1 data-x="My book"}',
  'const x = 1 // first [note]', '~~~',
  '~~~samp', '$ pwd', '~~~',
  '~~~bash {samp}', '$ echo hi', '~~~',
  '~~~samp {code}', 'not terminal', '~~~',
].join('\n')

function parser(attrs, first, options, plugin, settings) {
  const md = MarkdownIt()
  if (attrs && first) md.use(attrs, options)
  md.use(plugin, { lineNoteComments: true, ...settings })
  if (attrs && !first) md.use(attrs, options)
  return md
}

const renderers = [
  [fence, { setHighlight: false }],
  [markup, {}],
  [api, { customHighlight: { provider: 'custom', getRanges: () => [] } }],
]

for (const [plugin, settings] of renderers) {
  const expected = parser(null, false, {}, plugin, settings).render(input)
  assert.match(expected, /<code[^>]*class="language-js extra"/)
  assert.match(expected, /<code[^>]*id="demo"/)
  assert.match(expected, /<code[^>]*data-x="My book"/)
  assert.match(expected, /data-pre-start="2"/)
  assert.match(expected, /data-pre-emphasis="1"/)
  assert.match(expected, /class="pre-line-note-ref"/)
  assert.match(expected, /<samp>\$ pwd/)
  assert.match(expected, /<samp[^>]*>\$ echo hi/)
  assert.match(expected, /<code>not terminal/)
  assert.doesNotMatch(expected, /<pre[^>]*id="demo"|\[note\]/)

  for (const attrs of [peaceroad, upstream]) {
    for (const first of [true, false]) {
      for (const options of [{}, { fenceAttrsOnPre: false }]) {
        const md = parser(attrs, first, options, plugin, settings)
        const tokens = md.parse(input, {})
        assert.equal(tokens[0].info, 'js')
        assert.equal(tokens[0].attrGet('data-x'), 'My book')
        const snapshot = JSON.stringify(tokens)
        for (let i = 0; i < 2; i++) assert.equal(md.renderer.render(tokens, md.options, {}), expected)
        assert.equal(JSON.stringify(tokens), snapshot)
      }

      const filtered = parser(attrs, first, {
        allowedAttributes: ['id', 'title'], allowedAttributeValues: ['demo', 'My book'],
      }, plugin, settings)
      for (const tail of ['', '  ', '\t']) {
        const html = filtered.render('~~~js {#demo .demo start=3 title="other"}' + tail + '\nx\n~~~')
        assert.match(html, /<code[^>]*id="demo"/)
        assert.doesNotMatch(html, /data-pre-start|class="[^"]*demo|title=/)
      }

      // Both packages consume the final group only. A remaining group is
      // highlighter info, even when the filter discarded every attribute.
      for (const last of ['#demo', '.discard']) {
        const source = '~~~js {start=7 title="other"} {' + last + '}\nx\n~~~'
        const tokens = filtered.parse(source, {})
        assert.equal(tokens[0].info, 'js {start=7 title="other"}')
        const result = filtered.renderer.render(tokens, filtered.options, {})
        assert.equal(result.includes('id="demo"'), last === '#demo')
        assert.doesNotMatch(result, /data-pre-start|title=|discard/)
      }
      const notes = filtered.render('~~~ {comment-mark="#"} {#demo}\n# original [note]\nx\n~~~')
      assert.match(notes, /# original \[note\]\nx/)
      assert.doesNotMatch(notes, /data-pre-comment-mark|pre-line-note-ref/)
    }
  }
}

for (const attrs of [null, peaceroad, upstream]) {
  const md = parser(attrs, false, {}, markup)
  const duplicate = md.render('~~~js {#old start=1 .one #new start=3 .two}\nx\n~~~')
  assert.match(duplicate, /<code[^>]*class="language-js one two"/)
  assert.match(duplicate, /id="new"/)
  assert.match(duplicate, /data-pre-start="3"/)
  const groups = md.render('~~~js {#old .one} {#new .two}\nx\n~~~')
  assert.equal(groups, md.render('~~~js {#new .two}\nx\n~~~'))
  assert.match(md.render('~~~js {title="a} {b"}\nx\n~~~'), /title="a} \{b"/)
}
for (const attrs of [peaceroad, upstream]) {
  const md = parser(attrs, true, { leftDelimiter: '[', rightDelimiter: ']', allowedAttributes: ['id'] }, markup)
  assert.equal(md.render('~~~js {start=7} [#demo]\nx\n~~~'), md.render('~~~js [#demo]\nx\n~~~'))
}
console.log('Test: fence attributes with both attrs packages >>>')
