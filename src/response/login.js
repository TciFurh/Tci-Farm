import { ctx, argsOf, bindUser, sendImage, sendText } from '../model/ctx.js'
import { call } from '../model/engine.js'
import qqLogin from '../../engine/qq-login/index.cjs'

const sleep = ms => new Promise(r => setTimeout(r, ms))

export default async () => {
  const { e, message } = ctx()
  const arg = argsOf(e, '农场登录')

  if (/^(微信|wx|wechat)$/i.test(arg)) return loginWx(e, message)
  const m = /^(?:输码|code)\s+(\S{8,})$/.exec(arg)
  if (m) return loginCode(e, message, m[1])
  if (/^(?:qq|扫码)(?:\s+.*)?$/i.test(arg)) return loginQQ(e, message)
  if (/^(?:续码|快登|renew)(?:\s+.*)?$/i.test(arg)) return loginRenew(e, message, arg)
  if (!arg) {
    return sendText(message, [
      '用法：',
      '· QQ 扫码（自带取码即退）：#农场登录 QQ',
      '· QQ 快登续码（不掉线换码）：#农场登录 续码 [QQ号]',
      '· QQ 手动输码：#农场登录 输码 <code>',
      '· 微信扫码：#农场登录 微信（扫码后自动建号）',
      '· 同名账号会自动更新 code 并重启挂机',
      '· code 有有效期，过期后需要重新输码'
    ].join('\n'))
  }
  return sendText(message, 'code 太短或格式不对：请发 #农场登录 输码 <完整code>')
}

async function saveQqAccount(code, uin, nickname) {
  const list = ((await call('accounts.list')).accounts || [])
  const exist = list.find(a => String(a.platform || 'qq') === 'qq' && (
    String(a.uin || a.qq || '') === String(uin) ||
    (a.status && String(a.status.uin || '') === String(uin)) ||
    String(a.name || '') === String(uin)
  ))
  const name = exist?.name || nickname || ('QQ' + uin)
  const payload = { name, code, platform: 'qq', uin: String(uin) }
  if (exist) payload.id = String(exist.id)
  return call('login.code', payload, 90000)
}

async function loginCode(e, message, code) {
  await sendText(message, '正在登录并启动挂机…（code 有过期时间，过期需重新输码）')
  try {
    const name = `农场${code.slice(-6)}`
    const r = await call('login.code', { name, code, platform: 'qq' })
    bindUser(e, r.id)
    return sendText(message, [
      '【登录成功】',
      `· 账号：${r.name}（#${r.id}）`,
      r.started ? '· 已开始挂机，自动化按设置执行' : '· 账号已保存，但启动失败（code 可能已过期）',
      '· 注意：code 会过期，掉线后重新 #农场登录 输码 <新code> 即可',
      '· #农场概览 看状态 · #农场设置 改配置'
    ].join('\n'))
  } catch (err) {
    return sendText(message, `【登录失败】${err.message}`)
  }
}

async function loginQQ(e, message) {
  let start
  try {
    start = await qqLogin.startQrLogin()
  } catch (err) {
    qqLogin.stopTemp()
    return sendText(message, `【添加失败】未拿到登录二维码\n· ${err.message}\n· 可稍后重发 #农场登录 QQ，或发 #农场日志 查看`)
  }

  if (start.status === 'success') {
    return finishQq(e, message, start.taskId)
  }

  await sendImage(message, `base64://${start.qrBase64}`, '\n请用手机 QQ 扫码登录（180 秒内有效），登录后自动取码并退出临时登录，不会顶掉机器人')

  for (let i = 0; i < 90; i++) {
    await sleep(2000)
    let r
    try {
      r = await qqLogin.pollQrLogin(start.taskId)
    } catch (err) {
      qqLogin.stopTemp()
      return sendText(message, `【扫码中断】${err.message}`)
    }
    if (r.status === 'waiting' || r.status === 'scanned') continue
    if (r.status === 'success') {
      return finishQq(e, message, start.taskId)
    }
    if (r.status === 'expired') {
      qqLogin.stopTemp()
      return sendText(message, '二维码已过期，请重新 #农场登录 QQ')
    }
    if (r.status === 'cancelled') {
      qqLogin.stopTemp()
      return sendText(message, '已取消扫码')
    }
    if (r.status === 'failed') {
      qqLogin.stopTemp()
      return sendText(message, `【登录失败】${r.error || '腾讯返回失败，请重试'}`)
    }
  }
  qqLogin.stopTemp()
  return sendText(message, '扫码超时，请重新 #农场登录 QQ')
}

async function finishQq(e, message, taskId) {
  let cred
  try {
    cred = await qqLogin.completeQrLogin(taskId)
  } catch (err) {
    return sendText(message, `【登录失败】${err.message}`)
  }
  if (!cred.uin) return sendText(message, '【登录失败】未获取到 QQ 号，请重试 #农场登录 QQ')
  await sendText(message, `已确认登录：${cred.nickname || cred.uin}（${cred.uin}），正在写入农场账号…`)
  try {
    const r = await saveQqAccount(cred.code, cred.uin, cred.nickname)
    bindUser(e, r.id)
    return sendText(message, [
      '【登录成功 · 取码即退】',
      `· 账号：${r.name}（#${r.id}）`,
      r.started ? '· 已开始挂机，自动化按设置执行' : '· 账号已保存，但启动失败，请重发 #农场登录 续码',
      '· 临时扫码登录已退出，不会顶掉机器人',
      '· 掉线可直接发 #农场登录 续码 自动换码'
    ].join('\n'))
  } catch (err) {
    return sendText(message, `【登录失败】${err.message}`)
  }
}

async function loginRenew(e, message, arg) {
  let list = []
  try { list = ((await call('accounts.list')).accounts || []) } catch { /* ignore */ }
  const m = /(\d{5,12})/.exec(arg || '')
  let uin = m ? m[1] : ''
  if (!uin) {
    const offline = list.filter(a => String(a.platform || 'qq') === 'qq' && !a.running)
    if (offline.length === 1) {
      uin = String(offline[0].uin || offline[0].qq || '')
    } else if (offline.length > 1) {
      return sendText(message, '有多个离线 QQ 账号，请指定：#农场登录 续码 <QQ号>\n' + offline.map(a => `· ${a.name}（${a.uin || a.qq || '未知QQ'}）`).join('\n'))
    } else {
      const qqAcc = list.filter(a => String(a.platform || 'qq') === 'qq')
      if (qqAcc.length === 1) uin = String(qqAcc[0].uin || qqAcc[0].qq || '')
    }
  }
  if (!uin) return sendText(message, '未找到可续码的 QQ 账号，请发 #农场登录 续码 <QQ号>')
  await sendText(message, `正在用 QQ ${uin} 快登续码…（临时登录，取码后立即退出）`)
  let cred
  try {
    cred = await qqLogin.quickRenew(uin)
  } catch (err) {
    return sendText(message, `【快登续码失败 · ${uin}】\n· 原因：${err.message}\n· 请重新 #农场登录 QQ 扫码，并在手机 QQ 确认页勾选「下次登录无需确认」`)
  }
  try {
    const r = await saveQqAccount(cred.code, cred.uin || uin, cred.nickname)
    bindUser(e, r.id)
    return sendText(message, [
      `【快登续码完成 · ${cred.nickname || r.name}】`,
      `· 账号：${r.name}（#${r.id}）`,
      r.started ? '· 已恢复在线，自动化继续执行' : '· 已更新 code，但启动失败，请重新扫码登录',
      '· 临时登录已退出，不影响其他账号'
    ].join('\n'))
  } catch (err) {
    return sendText(message, `【续码写入失败】${err.message}`)
  }
}

async function loginWx(e, message) {
  let start
  try {
    start = await call('login.wxStart', {}, 60000)
  } catch (err) {
    return sendText(message, `【二维码生成失败】${err.message}`)
  }
  await sendImage(message, `base64://${start.qrBase64}`, '\n微信扫码登录农场，扫完后自动建号并开始挂机（2 分钟内有效）')

  // 扫码结果在后台轮询，完成后主动发回结果
  for (let i = 0; i < 60; i++) {
    await sleep(2000)
    let r
    try {
      r = await call('login.wxPoll', { taskId: start.taskId })
    } catch (err) {
      return sendText(message, `【扫码中断】${err.message}`)
    }
    if (r.status === 'waiting' || r.status === 'scanned') continue
    if (r.status === 'authorized') {
      try {
        const res = await call('login.wxConfirm', { taskId: start.taskId }, 90000)
        bindUser(e, res.id)
        return sendText(message, [
          '【微信登录成功】',
          `· 账号：${res.name}${res.nickname ? `（${res.nickname}）` : ''}（#${res.id}）`,
          res.started ? '· 已开始挂机' : '· 账号已保存，启动失败请重试 #农场登录 微信',
          '· #农场概览 看状态'
        ].join('\n'))
      } catch (err) {
        return sendText(message, `【登录确认失败】${err.message}`)
      }
    }
    if (r.status === 'expired') return sendText(message, '二维码已过期，请重新 #农场登录 微信')
    if (r.status === 'cancelled') return sendText(message, '已取消扫码')
  }
  return sendText(message, '扫码超时，请重新 #农场登录 微信')
}