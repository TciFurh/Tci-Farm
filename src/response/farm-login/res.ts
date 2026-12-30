import { sendLoginQr } from '@src/infrastructure/platform/cardReply';
import { feedback } from '@src/infrastructure/platform/feedback';
import { showGuide, showOverview } from '../cards';
import { ctx, argsOf, uidOf, sendText } from '@src/infrastructure/platform/message';
import { login } from '@src/features/login/command';
import { getBindings } from '../../infrastructure/storage/bindings';
export default async () => {
  const c = ctx(),
    { e, message } = c;
  if (e.current.name !== 'private.message.create') {
    return sendText(message, '请私聊机器人发送 /农场登录。请勿在群内发送登录码或二维码。');
  }
  const uid = uidOf(e);
  if (!uid) return sendText(message, '无法识别用户');
  const arg = argsOf(e, '农场登录');
  if (!arg) return showGuide(c, 'login');
  const retry = /^(微信|wx|wechat)$/i.test(arg) ? '微信扫码' : 'QQ扫码';
  try {
    await login(uid, arg, {
      progress: (value) => sendText(message, value),
      text: (value) => feedback(c, value, retry, '登录'),
      result: async (account, notice, active) => {
        if (!active()) return;
        if (!account.started) return feedback(c, '账号已保存，但启动失败。请重新登录并检查在线状态。', retry, '账号');
        const bound = () => active() && getBindings(uid).accounts.includes(String(account.id));
        if (!bound()) return;
        await showOverview(c, uid, account, notice, bound);
      },
      image: (data, caption, active) => sendLoginQr(c, data, caption, active, retry === '微信扫码' ? '/农场登录 微信' : '/农场登录 QQ')
    });
  } catch (err) {
    await feedback(c, '【操作失败】' + err.message, '登录', '账号');
  }
};
