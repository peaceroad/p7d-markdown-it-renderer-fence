(() => {
  'use strict'
  const get = id => document.getElementById(id)
  const query = new URLSearchParams(location.search)
  const sample = get('sample')
  const engine = get('engine')
  const mono = document.body.dataset.theme === 'rf-monochrome'
  const columns = [['syu', '朱'], ['kohaku', '琥珀'], ['ruri', '瑠璃']]
  const engines = ['hljs', 'shiki']
  const system = matchMedia('(prefers-color-scheme: dark)')

  for (const select of [sample, engine]) {
    const value = query.get(select.id)
    if ([...select.options].some(opt => opt.value === value)) select.value = value
  }

  function setting(id, fallback, onChange) {
    const buttons = [...get(id).children]
    function set(value) {
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.value === value))
      query.set(id, value)
      onChange(value)
    }
    for (const button of buttons) button.onclick = () => {
      set(button.value)
      sync()
    }
    const initial = query.get(id)
    set(buttons.some(button => button.value === initial) ? initial : fallback)
  }

  function sync() {
    const link = get('explore')
    const mode = engine.value === 'both' ? 'hljs' : engine.value
    link.href = './index.html?' + new URLSearchParams({
      case: 'reading', lang: 'ja', mode: mono ? mode + '-mono' : mode,
      ...(mono && { palette: query.get('palette') }),
      scheme: query.get('scheme'), background: query.get('background'),
    })
    for (const a of document.querySelectorAll('.pair a')) {
      const url = new URL(link.href)
      url.searchParams.set('palette', a.closest('figure').dataset.rfPalette)
      url.searchParams.set('mode', a.closest('section').id)
      a.href = url.href
    }
    if (location.protocol !== 'file:') history.replaceState(null, '', '?' + query)
  }

  function render() {
    const shikiOnly = !get(sample.value + '-hljs')
    engine.disabled = shikiOnly
    get('unavailable').hidden = !shikiOnly
    engine.value = shikiOnly ? 'shiki' : query.get('engine')
    for (const id of engines) {
      const section = get(id)
      section.hidden = engine.value !== 'both' && engine.value !== id
      const pair = section.querySelector('.pair')
      pair.replaceChildren()
      if (section.hidden) continue
      pair.lang = sample.value === 'latin' ? 'en' : 'ja'
      const template = get(sample.value + '-' + id).content
      if (mono) {
        const figure = document.createElement('figure')
        figure.append(template.cloneNode(true))
        pair.append(figure)
        continue
      }
      for (const [key, name] of columns) {
        const figure = document.createElement('figure')
        figure.dataset.rfPalette = key
        const caption = document.createElement('figcaption')
        caption.innerHTML = `<a title="長いコードで見る">${name}<span>rf-color-${key}</span></a>` +
          '<span class="swatch">キーワード</span><span class="swatch">数値</span>'
        figure.append(caption, template.cloneNode(true))
        pair.append(figure)
      }
    }
    sync()
  }

  setting('scheme', system.matches ? 'dark' : 'light', value => {
    document.documentElement.dataset.scheme = value
    get('pure').textContent = value === 'dark' ? '黒' : '白'
    get('gray').textContent = value === 'dark' ? '濃いグレー' : '薄いグレー'
  })
  function usage() {
    const value = query.get('background')
    const attr = value === 'standard' ? '' : ` data-rf-background="${value}"`
    if (attr) get('proof').dataset.rfBackground = value
    else delete get('proof').dataset.rfBackground
    get('surface').textContent = attr
      ? `この背景にするには、コードを囲む要素に${attr} を追加します。`
      : '標準の背景には追加の指定は不要です。'
    get('usage').parentElement.hidden = mono && !attr
    get('usage').textContent = mono
      ? `<div${attr}>…</div>`
      : columns.map(([key]) => `<div data-rf-palette="${key}"${attr}>…</div>`).join('\n')
  }
  setting('background', 'gray', usage)
  if (mono) {
    const defaultPalette = query.get('comments') === 'muted' ? 'usuzumi' : 'mono'
    query.delete('comments')
    setting('palette', defaultPalette, value => {
      for (const id of ['mono', 'usuzumi']) get(id).media = id === value ? 'all' : 'not all'
      const theme = value === 'usuzumi' ? 'rf-monochrome-usuzumi' : 'rf-monochrome'
      document.querySelector('h1 span').textContent = theme
      get('preset').textContent = `@import "@peaceroad/markdown-it-renderer-fence/theme/${theme}.css";`
    })
  }
  query.set('engine', engine.value)
  for (const select of [sample, engine]) select.onchange = () => {
    query.set(select.id, select.value)
    render()
  }
  render()
})()
