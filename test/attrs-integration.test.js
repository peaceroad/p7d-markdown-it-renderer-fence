import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import peaceroad from '@peaceroad/markdown-it-attrs'
import upstream from 'markdown-it-attrs'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import fence from '../index.js'
import markup from '../src/entry/markup-highlight.js'
import api from '../src/entry/custom-highlight.js'

const input = [
  '~~~js {#demo .extra start=2 em-lines=1 em-style=numbers data-x="My book"}',
  'const x = 1 // first [note]', '~~~',
  '~~~samp {#terminal .output title="Your location"}', '$ pwd', '~~~',
  '~~~bash {samp .console}', '$ echo hi', '~~~',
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

// Probe at the same phase as a caption rule, after either attrs package.
function checkFenceTags(md, cases) {
  const source = Object.keys(cases).map(info => '~~~' + info + '\npwd\n~~~').join('\n')
  const expected = Object.values(cases)
  let observed
  md.core.ruler.before('replacements', 'caption_tag_probe', state => {
    const { resolveTag } = state.md.renderer.rules.fence
    const before = JSON.stringify(state.tokens)
    observed = state.tokens.map(resolveTag)
    assert.equal(JSON.stringify(state.tokens), before)
  })
  const tokens = md.parse(source, {})
  assert.deepEqual(observed, expected)
  for (let i = 0; i < 2; i++) {
    const html = md.renderer.render(tokens, md.options, {})
    assert.deepEqual(Array.from(html.matchAll(/<pre\b[^>]*><(code|samp)\b/g), m => m[1]), expected)
    assert.deepEqual(tokens.map(md.renderer.rules.fence.resolveTag), expected)
  }
}

const tagCases = {
  bash: 'code', 'bash {samp}': 'samp', 'shell {code}': 'code', '{samp}': 'samp',
  'bash {samp=0}': 'code', 'shell {code=false}': 'samp', '{.language-console}': 'samp',
  'bash {title="samp" .sample}': 'code', 'shell {data-code=1}': 'samp',
  'bash {samp code samp}': 'code', 'samp {.language-js}': 'code',
  'bash {samp} {.extra}': 'code', 'shell {code} {.extra}': 'samp',
}
const bashTags = { bash: 'samp', 'bash {code}': 'code', 'js {samp}': 'samp' }

for (const [plugin, settings] of renderers) {
  const expected = parser(null, false, {}, plugin, settings).render(input)
  assert.match(expected, /<pre class="extra" id="demo" data-x="My book"[^>]*><code class="language-js" data-pre-start="2"/)
  assert.match(expected, /data-pre-emphasis="1"/)
  assert.match(expected, /data-pre-emphasis-style="numbers"/)
  assert.match(expected, /class="pre-line-note-ref"/)
  assert.match(expected, /<pre class="output" id="terminal"[^>]*title="Your location"><samp>\$ pwd/)
  assert.match(expected, /<pre class="console"[^>]*><samp class="language-bash">\$ echo hi/)
  assert.match(expected, /<code>not terminal/)
  assert.doesNotMatch(expected, /<(?:code|samp) [^>]*\bid=|\[note\]/)

  const create = options => parser(null, false, {}, plugin, { ...settings, ...options })
  const terminal = { ...settings, sampLang: 'shell,console,bash' }
  checkFenceTags(create(), tagCases)
  checkFenceTags(create(terminal), bashTags)
  const legacy = create({ fenceAttrsOnPre: false }).render(input)
  assert.match(legacy, /<code class="language-js extra" id="demo" data-x="My book" data-pre-start="2"/)
  assert.match(legacy, /<samp class="output" id="terminal" title="Your location">/)
  assert.doesNotMatch(legacy, /<pre [^>]*id=/)
  assert.equal(create({ fenceAttrsOnPre: true }).render(input), expected)
  const sample = (attrs, lang = 'js') => '~~~' + lang + ' {em-lines=1 ' + attrs + '}\nx\n~~~'
  const rule = create({ emphasisStyle: 'rule' })
  assert.throws(() => create({ emphasisStyle: 'typo' }), /emphasisStyle/)
  assert.doesNotMatch(create().render(sample('')), /data-pre-emphasis-style/)
  assert.doesNotMatch(rule.render('~~~js {start=2}\nx\n~~~'), /data-pre-emphasis-style/)
  for (const [attrs, value] of [
    ['', 'rule'], ['em-style=unknown', 'rule'], ['em-style=auto', 'auto'],
    ['em-style=rule data-pre-emphasis-style=background', 'background'],
    ['data-pre-emphasis-style=rule em-style=numbers', 'numbers'],
  ]) {
    const html = rule.render(sample(attrs, 'samp'))
    assert.ok(html.includes('<samp') && html.includes('class="pre-lines-emphasis"'))
    assert.deepEqual(html.match(/data-pre-emphasis-style="[^"]*"/g), ['data-pre-emphasis-style="' + value + '"'])
  }
  const disabled = create({ emphasisStyle: 'rule', setEmphasizeLines: false })
  assert.doesNotMatch(disabled.render(sample('')), /pre-lines-emphasis|data-pre-emphasis-style/)
  const forwarded = disabled.render(sample('em-style=numbers'))
  assert.match(forwarded, /data-pre-emphasis-style="numbers"/)
  assert.doesNotMatch(forwarded, /class="pre-lines-emphasis"/)

  for (const attrs of [peaceroad, upstream]) {
    for (const first of [true, false]) {
      checkFenceTags(parser(attrs, first, {}, plugin, settings), tagCases)
      checkFenceTags(parser(attrs, first, {}, plugin, terminal), bashTags)
      for (const options of [{}, { fenceAttrsOnPre: false }]) {
        const md = parser(attrs, first, options, plugin, settings)
        const compat = parser(attrs, first, options, plugin, { ...settings, fenceAttrsOnPre: false })
        assert.equal(compat.render(input), legacy)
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
        assert.match(html, /<pre id="demo"[^>]*><code class="language-js">/)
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
      const deny = parser(attrs, first, { allowedAttributes: ['title'], allowedAttributeValues: ['allowed'] }, plugin, settings)
      const bare = create().render('~~~js\nx\n~~~')
      for (const group of ['{#demo .extra title="filtered" start=3 wrap}', '{#trap} {.extra}', '{#trap} {start=3} {.extra}  ']) {
        assert.equal(deny.render('~~~js ' + group + '\nx\n~~~'), bare)
      }
      const custom = parser(attrs, first, {
        leftDelimiter: '[[', rightDelimiter: ']]', allowedAttributes: ['id'],
      }, plugin, settings)
      assert.equal(custom.render('~~~js {#trap start=7} [[.discard]]\nx\n~~~'), bare)
      assert.equal(custom.render('~~~js {start=7} [[#demo .discard]]\nx\n~~~'), create().render('~~~js {#demo}\nx\n~~~'))
      // The companion did not consume a standalone brace group.
      assert.equal(custom.render('~~~js {.own}\nx\n~~~'), create().render('~~~js {.own}\nx\n~~~'))

      const notes = filtered.render('~~~ {comment-mark="#"} {#demo}\n# original [note]\nx\n~~~')
      assert.match(notes, /# original \[note\]\nx/)
      assert.doesNotMatch(notes, /data-pre-comment-mark|pre-line-note-ref/)
      checkFenceTags(filtered, {
        'bash {samp}': 'code', 'shell {code}': 'samp',
        'bash {samp} {.discard}  ': 'code', 'shell {code} {#demo}': 'samp',
      })
      checkFenceTags(custom, {
        'bash {samp} [[.discard]]': 'code', 'shell {code} [[#demo]]': 'samp', 'shell {code}': 'code',
      })
    }
  }
}

// The live token and active installation decide the tag. No rendering, filter
// replay or writes to token attributes are needed for the lookup.
{
  const calls = []
  const allowed = /^yes$/
  allowed.test = value => { calls.push(value); return value === 'yes' }
  const md = MarkdownIt({ highlight() { calls.push('highlight'); return '<pre><code>x</code></pre>' } })
    .use(peaceroad, { allowedAttributeValues: [allowed] })
    .use(fence, {
      highlightRenderer: 'api', onFenceDecision() { calls.push('decision') },
      customHighlight: { provider: 'custom', getRanges() { calls.push('provider'); return [] } },
    })
  const tokens = md.parse('~~~bash {samp=no}\nx\n~~~', {})
  const [token] = tokens
  const { resolveTag } = md.renderer.rules.fence
  assert.equal(resolveTag(token), 'code')
  token.attrSet('samp', '')
  assert.equal(resolveTag(token), 'samp')
  token.attrSet('samp', 'false')
  assert.equal(resolveTag(token), 'code')
  assert.deepEqual(calls, ['no'])
  assert.match(md.renderer.render(tokens, md.options, {}), /<code class="language-bash">/)
  assert.deepEqual(calls, ['no', 'provider', 'decision'])

  md.use(markup, { sampLang: 'bash', useHighlightPre: true })
  assert.equal(md.renderer.rules.fence.resolveTag(token), 'samp')
  assert.deepEqual(calls, ['no', 'provider', 'decision'])
  // A highlighter-owned wrapper can still keep its own code element.
  assert.match(md.renderer.render(tokens, md.options, {}), /<code class="language-bash">/)
  assert.deepEqual(calls, ['no', 'provider', 'decision', 'highlight'])
}

{
  const md = MarkdownIt().use(markup, { langPrefix: 'lang-' })
  const { resolveTag } = md.renderer.rules.fence
  assert.equal(resolveTag(md.parse('text', {})[0]), undefined)
  const [token] = md.parse('~~~\nx\n~~~', {})
  token.attrPush(['CLASS', 'lang-shell'])
  assert.equal(resolveTag(token), 'samp')
  token.attrPush(['samp', ''])
  token.attrPush(['code', ''])
  token.attrPush(['samp', ''])
  assert.match(md.renderer.render([token], md.options, {}), /<code class="lang-shell">/)
  token.attrs.forEach(Object.freeze)
  Object.freeze(token.attrs)
  Object.freeze(token)
  assert.equal(resolveTag(token), 'code')
}

// A declared language only needs tag overrides. Unrelated values belong to
// rendering, even if the token also has a raw group of layout attributes.
{
  const md = MarkdownIt().use(markup)
  const [token] = md.parse('~~~bash {start=5 wrap}\nx\n~~~', {})
  let reads = 0
  const title = ['title', '']
  Object.defineProperty(title, 1, { get() { reads++; return 'demo' } })
  token.attrPush(title)
  token.attrPush(['class', 'language-console'])
  assert.equal(md.renderer.rules.fence.resolveTag(token), 'code')
  assert.equal(reads, 0)
  assert.match(md.renderer.render([token], md.options, {}), /title="demo"/)
  assert.equal(reads, 1)
  token.attrSet('samp', '')
  assert.equal(md.renderer.rules.fence.resolveTag(token), 'samp')
  token.info = 'bash {samp=0}'
  assert.equal(md.renderer.rules.fence.resolveTag(token), 'code')
}

// Changing the presentation must leave the provider input and UTF-16 ranges intact.
const annotated = '~~~js {em-lines=2}\na\nb😀\n~~~'
const customHighlight = { provider: 'custom', getRanges: () => [] }
const renderApi = (overrides, env = {}) =>
  parser(null, false, {}, api, { emphasisStyle: 'rule', customHighlight: { ...customHighlight, ...overrides } })
    .render(annotated, env)
const env = {}
const marked = renderApi({}, env)
const baseline = {}
const plain = parser(null, false, {}, api, { customHighlight }).render(annotated, baseline)
assert.equal(marked.replace(' data-pre-emphasis-style="rule"', ''), plain)
assert.deepEqual(env.rendererFenceCustomHighlights, baseline.rendererFenceCustomHighlights)
assert.doesNotMatch(renderApi({ lineFeatureStrategy: 'disable' }), /pre-lines-emphasis|data-pre-emphasis-style/)
for (const fallback of ['plain', 'markup']) {
  const failed = { fallback, getRanges() { throw new Error('provider unavailable') } }
  assert.match(renderApi(failed), /data-pre-emphasis-style="rule"[^>]*>[\s\S]*class="pre-lines-emphasis"/)
  assert.doesNotMatch(renderApi({ ...failed, lineFeatureStrategy: 'disable' }), /pre-lines-emphasis|data-pre-emphasis-style/)
}

for (const attrs of [null, peaceroad, upstream]) {
  const md = parser(attrs, false, {}, markup)
  // Repeating an identical key replaces its value in its original slot.
  // Both attrs implementations expose the same order to the fence renderer.
  const aliases = md.render('~~~js {em-lines=1 em-style=auto data-pre-emphasis-style=rule em-style=numbers}\nx\n~~~')
  assert.deepEqual(aliases.match(/data-pre-emphasis-style="[^"]*"/g), ['data-pre-emphasis-style="rule"'])
  const duplicate = md.render('~~~js {#old start=1 .one #new start=3 .two}\nx\n~~~')
  assert.match(duplicate, /<pre class="one two" id="new"><code class="language-js"/)
  assert.match(duplicate, /data-pre-start="3"/)
  const groups = md.render('~~~js {#old .one} {#new .two}\nx\n~~~')
  assert.equal(groups, md.render('~~~js {#new .two}\nx\n~~~'))
  assert.match(md.render('~~~js {title="a} {b"}\nx\n~~~'), /title="a} \{b"/)
}
const example = '~~~js {#sample .demo}\nrun()\n~~~'
assert.equal(MarkdownIt().use(fence).render(example), '<pre class="demo" id="sample"><code class="language-js">run()\n</code></pre>\n')
const captioned = [
  'Code. Run. {#cap .listing}', '', example, '',
  'Terminal. Result. {#stdout .response}', '', '~~~samp {#output .demo}', 'ok', '~~~',
].join('\n')
for (const attrs of [peaceroad, upstream]) {
  for (const first of [true, false]) {
    for (const [plugin, settings] of renderers) {
      const md = parser(attrs, first, {}, plugin, settings).use(figure)
      const html = md.render(captioned)
      assert.match(html, /<figure class="f-pre-code">\n<figcaption id="cap" class="listing">/)
      assert.match(html, /<figure class="f-pre-samp">\n<figcaption id="stdout" class="response">/)
      assert.match(html, /<\/figcaption>\n<pre class="demo" id="sample"[^>]*><code class="language-js">run\(\)/)
      assert.match(html, /<\/figcaption>\n<pre class="demo" id="output"[^>]*><samp>ok/)
    }
  }
}

// A language supplied by a plugin or the final group drives highlighting even
// when the other classes move to pre. A declared language still comes first.
for (const prefix of ['language-', 'lang-']) {
  for (const lang of ['c++', 'c#', 'console']) {
    const md = MarkdownIt({ highlight(code, actual) { assert.equal(actual, lang); return code } })
      .use(markup, { langPrefix: prefix })
    const tokens = md.parse('~~~ {.demo}\nx\n~~~', {})
    tokens[0].attrJoin('class', 'source ' + prefix + lang)
    tokens[0].attrSet('data-pre-author', 'writer')
    const attrs = tokens[0].attrs
    const pairs = attrs.slice()
    const tag = lang === 'console' ? 'samp' : 'code'
    const expected = '<pre class="source demo" data-pre-author="writer"><' + tag + ' class="' + prefix + lang + '">x\n</' + tag + '></pre>\n'
    for (let i = 0; i < 2; i++) assert.equal(md.renderer.render(tokens, md.options, {}), expected)
    assert.equal(tokens[0].attrs, attrs)
    pairs.forEach((pair, i) => assert.equal(attrs[i], pair))
    assert.equal(tokens[0].attrGet('class'), 'source ' + prefix + lang)
  }
}

// A plugin may push additional pairs instead of calling attrJoin or attrSet.
{
  const md = MarkdownIt().use(markup)
  const tokens = md.parse('~~~js {.demo #sample start=3}\nx\n~~~', {})
  const token = tokens[0]
  token.attrs = [['class', 'first'], ['CLASS', 'second'], ['id', 'old'], ['ID', 'plugin'],
    ['style', 'color:navy'], ['STYLE', 'font-weight:600'], ['DATA-PRE-HIGHLIGHT', 'spoof']]
  const original = JSON.stringify(tokens)
  const expected = '<pre class="first second demo" id="sample" style="color:navy; font-weight:600;">' +
    '<code class="language-js" data-pre-start="3" style="counter-set:pre-line-number 3;"><span class="pre-line">x\n</span></code></pre>\n'
  for (let i = 0; i < 2; i++) assert.equal(md.renderer.render(tokens, md.options, {}), expected)
  assert.equal(JSON.stringify(tokens), original)
}

const declared = MarkdownIt({ highlight(code, lang) { assert.equal(lang, 'js'); return code } }).use(markup)
assert.equal(declared.render('~~~js {.language-ts .demo .language-js .demo}\nx\n~~~'),
  '<pre class="demo"><code class="language-js language-ts">x\n</code></pre>\n')

// Only the declared class is guaranteed to come first. Keep the original
// order of other language classes and deduplicate inferred classes too.
for (const [plugin, settings] of renderers) {
  const md = parser(null, false, {}, plugin, settings)
  const inferred = md.render('~~~ {class="demo  language-js demo language-ts language-js"}\nx\n~~~')
  assert.match(inferred, /<pre class="demo"[^>]*><code class="language-js language-ts">/)
  const bare = parser(null, false, {}, plugin, { ...settings, langPrefix: '' })
  assert.match(bare.render('~~~js {.demo .js .demo}\nx\n~~~'), /<pre class="demo"[^>]*><code class="js">/)
  assert.match(bare.render('~~~samp {.samp .demo}\nx\n~~~'), /<pre class="demo"[^>]*><samp class="samp">/)
}

// A provider can update the normalized class list before HTML placement.
{
  const md = MarkdownIt().use(api, { customHighlight: { provider: 'custom', getRanges(code, lang, { token }) {
    token.attrSet('class', 'language-js  updated updated ')
    return []
  } } })
  assert.match(md.render(example), /<pre class="updated" id="sample"[^>]*><code class="language-js">/)
}

// The two placements share a single provider contract, including original
// styles when generated inline styles are disabled.
for (const omitInlineStyles of [true, false]) {
  const seen = []
  const source = '~~~bash {samp .demo #shell style="color:red" start=7 wrap wrap-indent=2}\nx\n~~~'
  const outputs = [true, false].map(fenceAttrsOnPre => {
    const md = MarkdownIt().use(api, { fenceAttrsOnPre, omitInlineStyles,
      customHighlight: { provider: 'custom', getRanges(code, lang, { token }) {
        seen.push([code, lang, Object.fromEntries(token.attrs)])
        return [['word', 0, 1]]
      } },
    })
    const env = {}
    return { html: md.render(source, env), payload: env.rendererFenceCustomHighlights }
  })
  const [outer, inner] = outputs
  assert.deepEqual(outer.payload, inner.payload)
  assert.deepEqual(seen[0], seen[1])
  assert.equal(seen[0][2].id, 'shell')
  assert.equal(seen[0][2].class, 'language-bash demo')
  assert.equal(seen[0][2].style, omitInlineStyles ? 'color:red' : 'color:red; counter-set:pre-line-number 7;')
  assert.match(outer.html, /<pre class="demo" id="shell" [^>]*style="color:red[^"]*"><samp class="language-bash" data-pre-start="7"/)
  assert.match(inner.html, /<pre data-pre-wrap="true" [^>]*><samp class="language-bash demo" id="shell" data-pre-start="7" style="color:red/)
  for (const { html } of outputs) {
    assert.match(html, /<pre [^>]*data-pre-wrap-indent="2"/)
    assert.equal(html.includes('counter-set:'), !omitInlineStyles)
    assert.equal(html.includes('white-space:'), !omitInlineStyles)
  }
}

const wrappedSource = '~~~js {#sample .demo .language-js style="color:red" title="A & B" start=3 wrap}\nx\n~~~'
for (const useHighlightPre of [false, true]) {
  for (const fallback of [false, true]) {
    const md = MarkdownIt({ highlight: s =>
      '<pre CLASS="shiki demo" ID="other" TITLE="ignored" STYLE="color:red;" tabindex="0" data-pre-highlight="spoof">' +
      '<code ID="sample" CLASS="language-js hl" STYLE="font-weight:700" data-x="1">' + s + '</code></pre>',
    }).use(fence, {
      useHighlightPre, highlightRenderer: fallback ? 'api' : 'markup',
      customHighlight: { provider: 'custom', fallback: 'markup', getRanges() { throw Error('unavailable') } },
    })
    const html = md.render(wrappedSource)
    assert.ok(html.startsWith('<pre class="demo shiki" id="sample" data-pre-wrap="true" style="color:red; white-space: pre-wrap; overflow-wrap: anywhere;" title="A &amp; B" tabindex="0">' +
      '<code class="language-js hl" data-pre-start="3" data-x="1" style="counter-set:pre-line-number 3; font-weight:700;">'))
    assert.equal(html.includes('class="pre-line"'), !useHighlightPre)
    md.options.highlight = s => '<pre class="outer"><code id="inner">' + s + '</code></pre>'
    assert.match(md.render(example), /<pre class="demo outer" id="sample"><code class="language-js" id="inner">/)
  }
}
// The highlighter may repeat the same anchor on either wrapper.
for (const fenceAttrsOnPre of [true, false]) {
  const md = MarkdownIt({ highlight: s => '<pre id="sample"><code id="sample">' + s + '</code></pre>' })
    .use(markup, { fenceAttrsOnPre })
  assert.equal(md.render(example), MarkdownIt().use(markup, { fenceAttrsOnPre }).render(example))
}
const passthrough = MarkdownIt({ highlight: () => '<pre id="external">x</pre>' }).use(markup, { useHighlightPre: true })
assert.equal(passthrough.render(example), '<pre id="external">x</pre>\n')

const collision = '~~~js {#sample .demo DATA-PRE-HIGHLIGHT=bad data-pre-highlight-applied=true data-pre-line-digits=8 data-pre-line-notes=true data-pre-line-numbers=false start=1234}\nx\n~~~'
for (const transport of ['env', 'inline-script']) {
  const md = MarkdownIt().use(api, { customHighlight: { ...customHighlight, transport } })
  const html = md.render(collision, {})
  assert.ok(html.startsWith('<pre class="demo" id="sample" data-pre-line-digits="4" data-pre-highlight="hl-1"><code class="language-js" data-pre-start="1234" style="counter-set:pre-line-number 1234;">'))
  assert.doesNotMatch(html, /bad|data-pre-highlight-applied|data-pre-line-notes|data-pre-line-numbers/)
}
assert.doesNotMatch(MarkdownIt().use(markup).render(collision), /data-pre-highlight/)

console.log('Test: fence attributes with both attrs packages >>>')
