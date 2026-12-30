import { randomBytes } from 'node:crypto';
import { call } from '@src/infrastructure/engine/client';
import type { Account } from '../../infrastructure/engine/client';
export interface Reply {
  result(account: Account & { started: boolean }, notice: string, active: () => boolean): Promise<unknown>;
  progress(value: string): Promise<unknown>;
  text(value: string, reason?: 'binding'): Promise<unknown>;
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
  return message.text('code 太短或格式不对：请发 /农场登录 输码 <完整code>');
}

async function finishLogin(uid: string, message: Reply, account: Account & { started: boolean }, notice: string, signal: AbortSignal) {
  if (signal.aborted) return;
  try {
    await bindUser(uid, account.id, signal);
  } catch {
    if (signal.aborted) return;
    return message.text(
      '引擎已保存农场账号，但绑定保存失败。请勿重复登录，请联系机器人主人检查存储空间和写入权限，恢复绑定后查看 /农场账号。',
      'binding'
    );
  }
  if (!signal.aborted) return message.result(account, notice, () => !signal.aborted);
}

async function loginCode(uid: string, message: Reply, code: string) {
  const signal = controller.signal;
  await message.progress('正在登录并启动挂机…（code 有过期时间，过期需重新输码）');
  try {
    if (signal.aborted) return;
    const name = `农场${randomBytes(3).toString('hex')}`;
    const r = await call('login.code', { name, code, platform: 'qq' });
    return finishLogin(uid, message, r, 'QQ 登录成功', signal);
  } catch {
    return message.text('登录失败，请重新扫码或使用新的登录码。');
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

  const delivered = await message.image(start.qrBase64, '\n请用手机 QQ 扫码授权。180 秒内有效，请勿转发。', () => !signal.aborted);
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
  await message.progress(`已确认登录：${cred.nickname || cred.uin}（${cred.uin}），正在写入农场账号…`);
  try {
    const r = await saveQqAccount(cred.code, cred.uin, cred.nickname, signal);
    return finishLogin(uid, message, r, 'QQ 登录成功', signal);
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
  await message.progress(`正在用 QQ ${uin} 快登续码…（临时登录，取码后立即退出）`);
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
    return message.result(r, '快登续码完成', () => !signal.aborted);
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
  const delivered = await message.image(start.qrBase64, '\n请用微信扫码授权。2 分钟内有效，请勿转发。', () => !signal.aborted);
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
        return finishLogin(uid, message, res, '微信登录成功', signal);
      } catch (err) {
        return message.text(`【登录确认失败】${wxError(err.message)}`);
      }
    }
    if (r.status === 'expired') return message.text('二维码已过期，请重新 /农场登录 微信');
    if (r.status === 'cancelled') return message.text('已取消扫码');
  }
  return message.text('扫码超时，请重新 /农场登录 微信');
}
