(() => {
  'use strict'
  const { topics, outputs, setups } = window.fenceExamples
  const $ = id => document.getElementById(id)
  const doc = document.documentElement
  const prefs = new URLSearchParams(location.search)
  const system = matchMedia('(prefers-color-scheme: dark)')
  let language = (prefs.get('lang') || navigator.language).startsWith('ja') ? 'ja' : 'en'
  let appearance = ['light', 'dark'].includes(prefs.get('scheme')) ? prefs.get('scheme') : 'auto'
  let width = prefs.get('width') === 'narrow' ? 'narrow' : 'full'
  let topic = topics.find(item => item.id === prefs.get('case')) || topics[0]
  let variant = topic.variants[Number(prefs.get('v'))] || topic.variants[0]
  let preferred = prefs.get('mode') || 'shiki'
  let palette = ['syu', 'kohaku', 'ruri'].includes(prefs.get('palette')) ? prefs.get('palette') : 'syu'
  if (prefs.get('comments') === 'muted') $('comments').value = 'muted'
  $('background').value = ['gray', 'plain'].includes(prefs.get('background')) ? prefs.get('background') : 'standard'
  let mode
  let tab = prefs.get('tab') || defaultTab(topic)
  let panels
  let runtime
  let observeLineNotes, stopNotes
  let messageTimer
  let urlUpdate

  const labels = {
    examples: ['Examples', '表示例'], themes: ['Monochrome', 'モノクロ見本'], palettes: ['Palettes', '配色見本'],
    comments: ['Comments', 'コメント'], ink: ['One ink', '一色'], muted: ['Muted', '淡く'],
    background: ['Background', '背景'], standard: ['Standard', '標準'], gray: ['Gray', 'グレー'], pure: ['White / black', '白／黒'],
    matrix: ['Provider matrix', 'プロバイダー比較'], notes: ['Line notes', '引き出し線の比較'],
    appearance: ['Appearance', '画面の配色'], light: ['Light', 'ライト'], dark: ['Dark', 'ダーク'],
    auto: ['Use system setting', 'システム設定に合わせる'],
    browse: ['Browse examples', '表示例を選ぶ'], search: ['Find an option', 'オプションを検索'],
    empty: ['No matching examples', '該当する表示例がありません'],
    group0: ['Code blocks', 'コードブロック'], group1: ['Rendering', 'レンダリング'],
    group2: ['Custom Highlight API', 'Custom Highlight API'],
    share: ['Copy link', 'リンクをコピー'], copy: ['Copy', 'コピー'], copyCode: ['Copy code', 'コードをコピー'],
    copied: ['Copied', 'コピーしました'], manual: ['Copy this text', 'テキストをコピーしてください'],
    renderer: ['Renderer', 'レンダラー'], engine: ['Highlighter', 'ハイライター'],
    plain: ['None', 'なし'], theme: ['Theme', 'テーマ'], width: ['Width', '表示幅'],
    full: ['Full width', '利用可能な幅いっぱい'], narrow: ['Narrow column · 390 px', '狭い段幅 · 390 px'],
    variants: ['Examples', '設定の切り替え'], result: ['Rendered example', '表示結果'],
    lines: ['lines', '行'], ranges: ['ranges', '範囲'], options: ['Related settings', '関連する指定'],
    inspector: ['Source and output', '入力と出力'], markdown: ['Markdown', 'Markdown'],
    setup: ['Setup', '設定'], html: ['HTML', 'HTML'], payload: ['Payload', 'データ'], decision: ['Decision', '診断'],
    unsupported: ['This browser cannot display CSS highlights.', 'このブラウザーでは CSS ハイライトを表示できません。'],
    mono: ['Monochrome requires Markup.', 'rf-monochrome は Markup 専用です。'],
    restricted: ['This example uses a specific renderer or highlighter.', 'この例は特定のレンダラーまたはハイライター専用です。'],
  }
  const local = pair => pair[language === 'ja' ? 1 : 0]
  const t = key => local(labels[key])
  const paths = {
    sun: 'M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M16.5 12a4.5 4.5 0 1 0-9 0 4.5 4.5 0 0 0 9 0Z',
    moon: 'M21 13A9 9 0 0 1 11 3a9.1 9.1 0 1 0 10 10Z',
    monitor: 'M3 4h18v13H3zM8 21h8m-4-4v4',
    phone: 'M7 2.5h10q1 0 1 1v17q0 1-1 1H7q-1 0-1-1v-17q0-1 1-1ZM11 18.5h2',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    menu: 'M3 5h18M3 12h18M3 19h18', down: 'm6 9 6 6 6-6',
    link: 'm10 13 4-4m-5 1 4-4a5 5 0 0 1 7 7l-3 3m-2-2-4 4a5 5 0 0 1-7-7l3-3',
    copy: 'M9 8h11v13H9zM15 5V3H4v13h2',
    notes: 'M3 5h9M3 10h6M3 15h9M3 20h5M14 10h3v5h4M19 13l2 2-2 2',
    reading: 'M2 4q5-1 10 2 5-3 10-2v15q-5-1-10 2-5-3-10-2ZM12 6v15',
    numbers: 'M10 3 6 21m12-18-4 18M3 9h18M2 15h18',
    sequence: 'M3 6h10M3 12h6M3 18h12M15 9h5v5m0-5-8 8',
    emphasis: 'M4 3v18M9 6h11M9 12h8M9 18h11',
    wrap: 'M3 5h18M3 11h14a4 4 0 0 1 0 8h-6m3-3-3 3 3 3M3 17h3',
    comments: 'M3 4h18v13H9l-6 4zM7 9h10M7 12h7',
    'terminal-notes': 'M3 6h9M3 12h7M3 18h11M14 9l3 3-3 3m4-1h3',
    output: 'M3 5h18v14H3zM7 9h8m-8 5h4',
    grammar: 'M4 4h15M8 4v9m-4 0h8m1 4 3 3 6-9',
    terminal: 'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
    language: 'M7 4H4v16h3m10 0h3V4h-3M14 6l-4 12',
    styles: 'm12 3 9 5-9 5-9-5Zm-9 10 9 5 9-5m-18 5 9 4 9-4',
    attributes: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
    spacer: 'M3 6h14M3 12h10M3 18h6m12-7v7h-8m3-3-3 3 3 3',
    highlight: 'm4 14 11-11 6 6-11 11ZM3 21h10m-6-10 6 6',
    diagnostics: 'M2 12h5l3-9 5 18 3-9h4',
    api: 'M8 3H5v7l-2 2 2 2v7h3M16 3h3v7l2 2-2 2v7h-3M10 12h4',
  }
  function icon(key) {
    return `<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] || paths.api}"/></svg>`
  }
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon) })

  function translate() {
    doc.lang = language
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t) })
    document.querySelectorAll('[data-title]').forEach(el => {
      el.setAttribute('aria-label', t(el.dataset.title))
      if (el.tagName === 'BUTTON') el.title = t(el.dataset.title)
    })
    $('locale').textContent = language === 'ja' ? 'English' : '日本語'
    $('search').placeholder = t('search')
    $('search').setAttribute('aria-label', t('search'))
    $('engine').innerHTML = ['Shiki', 'highlight.js', t('plain'), 'Custom'].map((name, i) =>
      `<option value="${['shiki', 'hljs', 'plain', 'custom'][i]}">${name}</option>`).join('')
    catalog()
  }

  function catalog() {
    const query = $('search').value.toLowerCase().trim().replaceAll('customhighlight.', '')
    $('catalog').replaceChildren()
    for (const group of [0, 1, 2]) {
      const list = topics.filter(item => item.group === group &&
        [item.id, item.keys, ...item.title, ...item.variants.flatMap(v => v.label)]
          .join(' ').toLowerCase().includes(query))
      if (!list.length) continue
      const heading = document.createElement('h2')
      heading.textContent = t('group' + group)
      $('catalog').append(heading)
      for (const item of list) {
        const button = document.createElement('button')
        button.dataset.id = item.id
        button.title = item.keys
        button.innerHTML = icon(item.id)
        button.append(local(item.title))
        button.onclick = () => {
          topic = item
          variant = item.variants[0]
          tab = defaultTab(item)
          changePage()
          $('browse').setAttribute('aria-expanded', 'false')
          window.scrollTo(0, 0)
        }
        $('catalog').append(button)
      }
    }
    $('empty').hidden = !!$('catalog').childElementCount
    markTopic()
  }

  function markTopic() {
    for (const button of $('catalog').querySelectorAll('button')) {
      button.setAttribute('aria-current', String(button.dataset.id === topic.id))
    }
  }

  function pressed(group, value) {
    for (const button of $(group).querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === value))
    }
  }

  function buttons(id, entries, value, select) {
    $(id).replaceChildren()
    for (const [key, title] of entries) {
      const button = document.createElement('button')
      button.dataset.value = key
      button.textContent = title
      button.onclick = () => select(key)
      $(id).append(button)
    }
    pressed(id, value)
  }

  function shareUrl() {
    const url = new URL(location.href)
    url.hash = ''
    url.search = new URLSearchParams({
      case: topic.id, v: topic.variants.indexOf(variant), mode, lang: language,
      scheme: appearance, width, tab,
      palette, background: $('background').value,
    })
    if (mode.endsWith('-mono') && $('comments').value === 'muted') url.searchParams.set('comments', 'muted')
    return url
  }
  function syncUrl() {
    // file: URLs may not change their query with replaceState. Copy link still works.
    if (location.protocol === 'file:') return
    cancelAnimationFrame(urlUpdate)
    urlUpdate = requestAnimationFrame(() => {
      const url = shareUrl()
      if (location.hash && $('preview').contains($(location.hash.slice(1)))) url.hash = location.hash
      history.replaceState(null, '', url)
    })
  }

  function controls() {
    const available = Object.keys(variant.renders)
    mode = available.includes(preferred) ? preferred : available[0]
    const [engine, kind] = mode.split('-')
    const api = kind === 'api'
    pressed('renderer', api ? 'api' : 'markup')
    for (const button of $('renderer').children) {
      button.disabled = !available.some(key => key.endsWith('-api') === (button.dataset.value === 'api'))
      button.title = button.disabled ? t('restricted') : ''
    }
    $('engine').value = engine
    for (const option of $('engine').options) {
      option.hidden = !available.some(key => key.split('-')[0] === option.value)
      option.disabled = !available.includes(option.value + (kind ? '-' + kind : ''))
    }
    $('engine').disabled = [...$('engine').options].filter(opt => !opt.disabled).length === 1
    const fixedColors = api && topic.id === 'themes' && !!Object.values(variant.renders[mode].payload)[0]?.variants
    $('theme').value = kind === 'mono' ? 'mono' : fixedColors ? 'github' : palette
    $('theme').disabled = fixedColors
    $('theme').querySelector('[value=mono]').disabled = api
    $('theme').title = fixedColors ? t('restricted') : api ? t('mono') : ''
    $('comment-field').hidden = kind !== 'mono'
    $('color').media = kind === 'mono' ? 'not all' : 'all'
    $('mono').media = kind === 'mono' ? 'all' : 'not all'
    pressed('width', width)
    $('preview').dataset.width = width
  }

  // A color change only needs a different cascade. Keep text and API ranges intact.
  function applyPalette() {
    const preview = $('preview')
    const theme = $('theme').value
    const named = theme !== 'mono' && theme !== 'github'
    const muted = theme === 'mono' && $('comments').value === 'muted'
    if (muted) preview.dataset.rfComments = 'muted'
    else delete preview.dataset.rfComments
    const background = $('background').value
    if (named) preview.dataset.rfPalette = theme
    else delete preview.dataset.rfPalette
    if (background !== 'standard') preview.dataset.rfBackground = background
    else delete preview.dataset.rfBackground

    const setup = setups[variant.renders[mode].setup]
    panels.setup = setup.replace('const env = {}', () =>
      'const source = ' + JSON.stringify(variant.source) + '\nconst env = {}')
    if (named) panels.setup = panels.setup.replace('/theme/rf-color-syu.css', `/theme/rf-color-${theme}.css`)
    const surface = background !== 'standard' ? ` data-rf-background="${background}"` : ''
    const tone = muted ? ' data-rf-comments="muted"' : ''
    if (surface || tone) {
      panels.setup += `\n// Wrap the rendered HTML in <div${surface}${tone}>…</div>`
    }
  }

  function changePalette() {
    applyPalette()
    if (tab === 'setup') $('source').textContent = panels.setup
    syncUrl()
  }

  function switchMode(next) {
    preferred = next
    controls()
    display()
  }

  function defaultTab(item) {
    if (item.id === 'diagnostics') return 'decision'
    if (['styles', 'attributes', 'spacer', 'transport'].includes(item.id)) return 'html'
    if (item.id === 'fallback') return 'setup'
    return item.group === 2 ? 'payload' : 'markdown'
  }

  function changePage() {
    markTopic()
    $('title').textContent = local(topic.title)
    document.title = local(topic.title) + ' · Renderer Fence'
    $('about').textContent = local(topic.about)
    $('keys').replaceChildren(t('options'))
    for (const key of topic.keys.split(' ')) {
      const code = document.createElement('code')
      code.textContent = key
      $('keys').append(code)
    }
    buttons('choices', topic.variants.map((entry, i) => [String(i), local(entry.label)]),
      String(topic.variants.indexOf(variant)), index => {
        variant = topic.variants[index]
        pressed('choices', index)
        controls()
        display()
      })
    controls()
    display()
  }

  function scheme() {
    return appearance === 'auto' ? (system.matches ? 'dark' : 'light') : appearance
  }

  function applyAppearance() {
    pressed('appearance', appearance)
    doc.dataset.scheme = scheme()
  }

  // Opening a local file blocks module imports. Use the matrix's classic script
  // there, with the selected variant in its aggregate JSON format.
  function localHighlights(map) {
    const node = document.createElement('script')
    node.type = 'application/json'
    node.id = 'pre-highlight-data'
    node.textContent = JSON.stringify(Object.fromEntries(Object.entries(map).map(([id, data]) =>
      [id, { ...data, ...data.variants?.[scheme()] }])))
    document.body.append(node)
    const result = window.applyPreHighlights()
    node.remove()
    return result
  }

  function clearHighlights() {
    if (runtime) runtime.clearCustomHighlights(document)
    else {
      CSS.highlights?.clear()
      $('pre-highlight-style')?.remove()
      delete window.__preHighlightStyleRegistry
    }
  }

  function applyRuntime() {
    // Inline transport leaves the map undefined so the runtime reads the script.
    const payloadMap = variant.renders[mode].payload
    return runtime.applyCustomHighlights(document, { payloadMap, colorScheme: scheme() })
  }

  function display() {
    clearHighlights()
    stopNotes?.()
    const { output, payload, decision, error } = variant.renders[mode]
    $('setting').textContent = variant.setting
    const preview = $('preview')
    const html = outputs[output]
    if (error) preview.textContent = error
    else preview.innerHTML = html
    preview.classList.toggle('error', !!error)
    const code = preview.querySelector('pre > :is(code, samp)')
    const inline = preview.querySelector('script[data-pre-highlight]')
    const data = inline ? { [inline.dataset.preHighlight]: JSON.parse(inline.textContent) } : payload
    const block = data && Object.values(data)[0]
    const facts = []
    if (code) {
      const length = code.textContent.replace(/\n$/, '').split('\n').length
      facts.push('<' + code.localName + '>', length + ' ' + t('lines'))
    }
    $('warning').hidden = true
    if (block) {
      const active = block.variants?.[scheme()] || block
      const result = runtime ? applyRuntime() : localHighlights(data)
      if (result.reason === 'api-unsupported') {
        $('warning').textContent = t('unsupported')
        $('warning').hidden = false
      }
      facts.push((active.ranges || block.ranges).length + ' ' + t('ranges'),
        new Blob([JSON.stringify(block)]).size.toLocaleString(language) + ' B')
    }
    $('facts').textContent = facts.join('   ·   ')
    $('copy-code').hidden = !code
    panels = {
      markdown: variant.source,
      setup: '',
      html,
      payload: block && JSON.stringify(inline ? block : data, null, 2),
      decision: decision && JSON.stringify(decision, null, 2),
    }
    applyPalette()
    stopNotes = observeLineNotes?.(preview)
    const keys = Object.keys(panels).filter(key => panels[key] != null)
    if (!keys.includes(tab)) tab = 'markdown'
    buttons('inspect', keys.map(key => [key, t(key)]), tab, inspect)
    inspect(tab)
  }

  function inspect(key) {
    tab = key
    pressed('inspect', key)
    const source = $('source')
    source.replaceChildren()
    if (key === 'markdown') {
      for (const line of panels.markdown.split(/(?<=\n)/)) {
        const span = document.createElement('span')
        if (line.startsWith('```')) span.className = 'fence'
        span.textContent = line
        source.append(span)
      }
    } else source.textContent = panels[tab]
    source.parentElement.scrollTo(0, 0)
    syncUrl()
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      window.prompt(t('manual'), value)
      return
    }
    clearTimeout(messageTimer)
    $('status').textContent = t('copied')
    messageTimer = setTimeout(() => { $('status').textContent = '' }, 1600)
  }

  $('share').onclick = () => copy(shareUrl().href)
  $('copy').onclick = () => copy(panels[tab])
  $('copy-code').onclick = () => copy($('preview').querySelector('pre > :is(code, samp)').textContent)
  $('locale').onclick = () => {
    language = language === 'ja' ? 'en' : 'ja'
    translate()
    changePage()
  }
  $('browse').onclick = () => {
    const open = $('browse').getAttribute('aria-expanded') !== 'true'
    $('browse').setAttribute('aria-expanded', String(open))
    if (open) $('search').focus()
  }
  $('search').oninput = catalog
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && event.target !== $('search')) {
      event.preventDefault()
      $('browse').setAttribute('aria-expanded', 'true')
      $('search').focus()
    }
    if (event.key === 'Enter' && event.target === $('search')) $('catalog').querySelector('button')?.click()
    if (event.key === 'Escape') {
      $('browse').setAttribute('aria-expanded', 'false')
      $('search').blur()
    }
  })
  $('renderer').onclick = event => {
    const chosen = event.target.closest('button')?.dataset.value
    if (!chosen || chosen === (mode.endsWith('-api') ? 'api' : 'markup')) return
    switchMode(($('engine').value === 'hljs' ? 'hljs' : 'shiki') + (chosen === 'api' ? '-api' : ''))
  }
  $('engine').onchange = () => switchMode(mode.replace(/^[^-]+/, $('engine').value))
  $('theme').onchange = () => {
    const next = $('theme').value
    if (next !== 'mono') palette = next
    if (next === 'mono' || mode.endsWith('-mono')) {
      switchMode($('engine').value + (next === 'mono' ? '-mono' : ''))
    } else changePalette()
  }
  $('background').onchange = changePalette
  $('comments').onchange = changePalette
  $('width').onclick = event => {
    const chosen = event.target.closest('button')?.dataset.value
    if (!chosen) return
    width = chosen
    controls()
    syncUrl()
  }
  $('appearance').onclick = event => {
    const chosen = event.target.closest('button')?.dataset.value
    if (!chosen) return
    appearance = chosen
    applyAppearance()
    display()
  }
  system.addEventListener('change', () => {
    if (appearance === 'auto') {
      applyAppearance()
      display()
    }
  })
  applyAppearance()
  translate()
  changePage()
  if (location.protocol !== 'file:') {
    import('../src/entry/line-notes-runtime.js').then(module => {
      observeLineNotes = module.observeLineNotes
      stopNotes = observeLineNotes($('preview'))
    })
    import('../src/entry/custom-highlight-runtime.js').then(module => {
      // Upgrade the active ranges in place. Replacing the preview would lose
      // the reader's selection and the target of a line note link.
      const active = $('preview').querySelector('pre[data-pre-highlight]')
      if (active) clearHighlights()
      runtime = module
      if (active) applyRuntime()
    })
  }
})()
