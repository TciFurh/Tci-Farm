import { ctx, argsOf, pickAccount, sendText, sendPanel } from '../model/ctx.js'
import * as panels from '../model/panels.js'
import { renderCard } from '../render/render.js'

export default async () => {
  const { e, message } = ctx()
  try {
    const { account } = await pickAccount(e, argsOf(e, '农场背包'))
    const data = await panels.getBagData(account)
    const img = await renderCard('bag', data, { width: 940 })
    return sendPanel(message, img, 'bag')
  } catch (err) {
    return sendText(message, '【读取失败】' + err.message)
  }
}