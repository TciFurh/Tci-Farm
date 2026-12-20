import { ctx, argsOf, userAccounts, sendText, sendPanel } from '../model/ctx.js'
import * as panels from '../model/panels.js'
import * as settings from '../model/settings.js'
import { renderCard } from '../render/render.js'

/**
 * #农场设置                 → 默认账号设置图
 * #农场设置 2               → 第 2 个绑定账号设置图
 * #农场设置 5 关             → 默认账号第 5 项
 * #农场设置 施肥策略 不施肥    → 默认账号按名称
 * #农场设置 2 5 关           → 第 2 个账号第 5 项
 * #农场设置 2 施肥策略 不施肥  → 第 2 个账号按名称
 */
function resolveTarget(mine, defaultId, tokens) {
  const fallback = mine.find(a => String(a.id) === String(defaultId)) || mine[0]
  const isIdx = (token, max) => /^\d{1,2}$/.test(token) && Number(token) >= 1 && Number(token) <= max
  const isSettingRef = token => !!settings.findSetting(token)

  // 只有账号序号：切换到对应农场的设置图
  if (tokens.length === 1 && /^\d{1,2}$/.test(tokens[0])) {
    const idx = Number(tokens[0]) - 1
    if (!mine[idx]) throw new Error(`你只绑定了 ${mine.length} 个农场，没有第 ${tokens[0]} 个`)
    return { account: mine[idx], rest: '' }
  }

  // 3 段及以上，首段是账号序号且第二段是合法设置项：2 5 关 / 2 施肥策略 不施肥
  if (tokens.length >= 3 && isIdx(tokens[0], mine.length) && isSettingRef(tokens[1])) {
    return { account: mine[Number(tokens[0]) - 1], rest: tokens.slice(1).join(' ') }
  }

  // 其它情况都按默认账号解析：5 关 / 24 45 / 施肥策略 不施肥 / 施肥范围 蓝晶 金
  return { account: fallback, rest: tokens.join(' ') }
}

export default async () => {
  const { e, message } = ctx()
  const arg = argsOf(e, '农场设置')
  try {
    const data = await userAccounts(e)
    if (!data.mine.length) throw new Error('你还没有绑定农场\n· QQ：#农场登录 输码 <code>\n· 微信：#农场登录 微信')
    const tokens = arg.split(/\s+/).filter(Boolean)
    const { account, rest } = resolveTarget(data.mine, data.defaultId, tokens)

    if (!rest) {
      const panel = await panels.getSettingsData(account)
      const img = await renderCard('settings', panel, { width: 760 })
      return sendPanel(message, img, 'settings')
    }

    const parts = rest.split(/\s+/).filter(Boolean)
    const key = parts[0]
    const value = parts.slice(1).join(' ')
    if (!value) {
      return sendText(message, [
        '用法：#农场设置 编号 值',
        '· 开关：#农场设置 5 关',
        '· 数值：#农场设置 24 45',
        '· 名称：#农场设置 施肥策略 不施肥',
        '· 指定农场：#农场设置 2 5 关 / #农场设置 2 施肥策略 不施肥'
      ].join('\n'))
    }
    const r = await settings.applySetting(account.id, key, value)
    return sendText(message, [
      '【设置成功】',
      `· 农场：${account.name}`,
      `· ${r.no}. ${r.name}：${r.valueText}`,
      '· 已即时生效'
    ].join('\n'))
  } catch (err) {
    return sendText(message, `【设置失败】${err.message}`)
  }
}