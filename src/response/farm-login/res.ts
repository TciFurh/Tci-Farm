import { sendLoginQr } from '@src/infrastructure/platform/cardReply';
import { showGuide } from '../cards';
import { ctx, argsOf, uidOf, sendText } from '@src/infrastructure/platform/message';
import { login } from '@src/features/login/command';
export default async () => {
  const { e, message } = ctx();
  if (e.current.name !== 'private.message.create') {
    return sendText(message, '请私聊机器人发送 /农场登录。请勿在群内发送登录码或二维码。');
  }
  const uid = uidOf(e);
  if (!uid) return sendText(message, '无法识别用户');
  try {
    const arg = argsOf(e, '农场登录');
    if (!arg) return showGuide({ e, message }, 'login');
    await login(uid, arg, {
      text: (value) => sendText(message, value),
      image: (data, caption, active) => sendLoginQr({ e, message }, data, caption, active)
    });
  } catch (err) {
    await sendText(message, '【操作失败】' + err.message);
  }
};
