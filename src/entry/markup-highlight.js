import {
  createCommonFenceOptions,
  installFenceRenderer,
} from '../fence/render-shared.js'
import {
  renderFenceMarkup,
} from '../fence/render-markup.js'

const mditRendererFenceMarkup = (md, option) => {
  const opt = createCommonFenceOptions(md, option)
  installFenceRenderer(md, opt, renderFenceMarkup)
}

export default mditRendererFenceMarkup
