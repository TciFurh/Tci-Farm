import { call } from '@src/infrastructure/engine/client';
export interface Reply {
  text(value: string): Promise<unknown>;
  image(data: string, caption: string, active: () => boolean): Promise<unknown>;
}
import { bindUser } from '@src/features/account/service';
import { saveQqAccount, renewalTarget, qqNumber } from './service';
import { qqLogin } from '@src/infrastructure/engine/qq';
import { setTimeout as delay } from 'node:timers/promises';
let controller = new AbortController();
export function activateLogin() {
  if (controller.signal.aborted) controller = new AbortController();
}
export function stopLogin() {
  controller.abort();
  qqLogin.stopTemp();
}
// The embedded NapCat bridge owns one temporary login at a time.
let qqBusy = false;
async function withQqSession(message: Reply, run: () => Promise<unknown>) {
  if (qqBusy) return message.text('已有 QQ 登录任务进行中，请稍后重试');
  qqBusy = true;
  try {
    return await run();
  } finally {
    qqBusy = false;
    qqLogin.stopTemp();
  }
}
export async function login(uid: string, arg: string, message: Reply) {
  if (/^(微信|wx|wechat)$/i.test(arg)) return loginWx(uid, message);
  const m = /^(?:输码|code)\s+(\S{8,})$/.exec(arg);
  if (m) return loginCode(uid, message, m[1]);
  if (/^(?:qq|扫码)(?:\s+.*)?$/i.test(arg)) return withQqSession(message, () => loginQQ(uid, message));
  if (/^(?:续码|快登|renew)(?:\s+.*)?$/i.test(arg)) return withQqSession(message, () => loginRenew(uid, message, arg));
  if (!arg) {
    return message.text(
      [
        '用法：',
        '· QQ 扫码（自带取码即退）：/农场登录 QQ',
        '· QQ 快登续码（不掉线换码）：/农场登录 续码 [QQ号]',
        '· QQ 手动输码：/农场登录 输码 <code>',
        '· 微信扫码：/农场登录 微信（扫码后自动建号）',
        '· 同名账号会自动更新 code 并重启挂机',
        '· code 有有效期，过期后需要重新输码'
      ].join('\n')
    );
  }
  return message.text('code 太短或格式不对：请发 /农场登录 输码 <完整code>');
}

async function loginCode(uid: string, message: Reply, code: string) {
  const signal = controller.signal;
  await message.text('正在登录并启动挂机…（code 有过期时间，过期需重新输码）');
  try {
    if (signal.aborted) return;
    const name = `农场${code.slice(-6)}`;
    const r = await call('login.code', { name, code, platform: 'qq' });
    if (signal.aborted) return;
    bindUser(uid, r.id);
    return message.text(
      [
        '【登录成功】',
        `· 账号：${r.name}（#${r.id}）`,
        r.started ? '· 已开始挂机，自动化按设置执行' : '· 账号已保存，但启动失败（code 可能已过期）',
        '· 注意：code 会过期，掉线后重新 /农场登录 输码 <新code> 即可',
        '· /农场概览 看状态 · /农场设置 改配置'
      ].join('\n')
    );
  } catch (err) {
    return message.text(`【登录失败】${err.message}`);
  }
}

async function loginQQ(uid: string, message: Reply) {
  const signal = controller.signal;
  let start;
  try {
    start = await qqLogin.startQrLogin();
  } catch (err) {
    return message.text(`【添加失败】未拿到登录二维码\n· ${err.message}\n· 可稍后重发 /农场登录 QQ`);
  }

  if (signal.aborted) return;
  if (start.status === 'success') {
    return finishQq(uid, message, start.taskId, signal);
  }

  const delivered = await message.image(
    start.qrBase64,
    '\n请用手机 QQ 扫码登录（180 秒内有效），登录后自动取码并退出临时登录，不会顶掉机器人',
    () => !signal.aborted
  );
  if (delivered === false) return;

  for (let i = 0; i < 90; i++) {
    try {
      await delay(2000, undefined, { signal });
    } catch {
      return;
    }
    let r;
    try {
      r = await qqLogin.pollQrLogin(start.taskId);
    } catch (err) {
      return message.text(`【扫码中断】${err.message}`);
    }
    if (signal.aborted) return;
    if (r.status === 'waiting' || r.status === 'scanned') continue;
    if (r.status === 'success') {
      return finishQq(uid, message, start.taskId, signal);
    }
    if (r.status === 'expired') {
      return message.text('二维码已过期，请重新 /农场登录 QQ');
    }
    if (r.status === 'cancelled') {
      return message.text('已取消扫码');
    }
    if (r.status === 'failed') {
      return message.text(`【登录失败】${r.error || '腾讯返回失败，请重试'}`);
    }
  }
  return message.text('扫码超时，请重新 /农场登录 QQ');
}

async function finishQq(uid: string, message: Reply, taskId: string, signal: AbortSignal) {
  let cred;
  try {
    cred = await qqLogin.completeQrLogin(taskId);
  } catch (err) {
    return message.text(`【登录失败】${err.message}`);
  }
  if (signal.aborted) return;
  if (!cred.uin) return message.text('【登录失败】未获取到 QQ 号，请重试 /农场登录 QQ');
  await message.text(`已确认登录：${cred.nickname || cred.uin}（${cred.uin}），正在写入农场账号…`);
  try {
    const r = await saveQqAccount(cred.code, cred.uin, cred.nickname, signal);
    if (signal.aborted) return;
    bindUser(uid, r.id);
    return message.text(
      [
        '【登录成功 · 取码即退】',
        `· 账号：${r.name}（#${r.id}）`,
        r.started ? '· 已开始挂机，自动化按设置执行' : '· 账号已保存，但启动失败，请重发 /农场登录 续码',
        '· 临时扫码登录已退出，不会顶掉机器人',
        '· 掉线可直接发 /农场登录 续码 自动换码'
      ].join('\n')
    );
  } catch (err) {
    return message.text(`【登录失败】${err.message}`);
  }
}

async function loginRenew(uid: string, message: Reply, arg: string) {
  const signal = controller.signal;
  let target;
  try {
    target = await renewalTarget(uid, arg);
  } catch (err) {
    return message.text(err.message);
  }
  const uin = qqNumber(target);
  await message.text(`正在用 QQ ${uin} 快登续码…（临时登录，取码后立即退出）`);
  let cred;
  try {
    if (signal.aborted) return;
    cred = await qqLogin.quickRenew(uin);
  } catch (err) {
    return message.text(
      `【快登续码失败 · ${uin}】\n· 原因：${err.message}\n· 请重新 /农场登录 QQ 扫码，并在手机 QQ 确认页勾选「下次登录无需确认」`
    );
  }
  try {
    if (cred.uin && String(cred.uin) !== uin) throw new Error('续码账号不匹配');
    if (signal.aborted) return;
    const current = await renewalTarget(uid, '续码 ' + uin);
    if (String(current.id) !== String(target.id)) throw new Error('绑定已变更，请重新续码');
    const r = await saveQqAccount(cred.code, uin, cred.nickname, signal, current);
    if (signal.aborted) return;
    if (String(r.id) !== String(target.id)) throw new Error('返回账号与续码账号不一致');
    return message.text(
      [
        `【快登续码完成 · ${cred.nickname || r.name}】`,
        `· 账号：${r.name}（#${r.id}）`,
        r.started ? '· 已恢复在线，自动化继续执行' : '· 已更新 code，但启动失败，请重新扫码登录',
        '· 临时登录已退出，不影响其他账号'
      ].join('\n')
    );
  } catch (err) {
    return message.text(`【续码写入失败】${err.message}`);
  }
}

// 内置引擎的二维码失效提示仍使用旧前缀。
function wxError(message: string) {
  return String(message).replace(/#(?=农场登录 微信)/g, '/');
}

async function loginWx(uid: string, message: Reply) {
  const signal = controller.signal;
  let start;
  try {
    start = await call('login.wxStart', {}, 60000);
  } catch (err) {
    return message.text(`【二维码生成失败】${wxError(err.message)}`);
  }
  if (signal.aborted) return;
  const delivered = await message.image(
    start.qrBase64,
    '\n微信扫码登录农场，扫完后自动建号并开始挂机（2 分钟内有效）',
    () => !signal.aborted
  );
  if (delivered === false) return;

  // 扫码结果在后台轮询，完成后主动发回结果
  for (let i = 0; i < 60; i++) {
    try {
      await delay(2000, undefined, { signal });
    } catch {
      return;
    }
    let r;
    try {
      r = await call('login.wxPoll', { taskId: start.taskId });
    } catch (err) {
      return message.text(`【扫码中断】${wxError(err.message)}`);
    }
    if (signal.aborted) return;
    if (r.status === 'waiting' || r.status === 'scanned') continue;
    if (r.status === 'authorized') {
      try {
        const res = await call('login.wxConfirm', { taskId: start.taskId }, 90000);
        if (signal.aborted) return;
        bindUser(uid, res.id);
        return message.text(
          [
            '【微信登录成功】',
            `· 账号：${res.name}${res.nickname ? `（${res.nickname}）` : ''}（#${res.id}）`,
            res.started ? '· 已开始挂机' : '· 账号已保存，启动失败请重试 /农场登录 微信',
            '· /农场概览 看状态'
          ].join('\n')
        );
      } catch (err) {
        return message.text(`【登录确认失败】${wxError(err.message)}`);
      }
    }
    if (r.status === 'expired') return message.text('二维码已过期，请重新 /农场登录 微信');
    if (r.status === 'cancelled') return message.text('已取消扫码');
  }
  return message.text('扫码超时，请重新 /农场登录 微信');
}
