import { ctx, argsOf, uidOf, sendText, sendImage } from '@src/infrastructure/platform/message';
import { login } from '@src/features/login/command';
export default async () => {
  const { e, message } = ctx();
  const uid = uidOf(e);
  if (!uid) return sendText(message, '无法识别用户');
  try {
    await login(uid, argsOf(e, '农场登录'), {
      text: (value) => sendText(message, value),
      image: (data, caption) => sendImage(message, data, caption)
    });
  } catch (err) {
    await sendText(message, '【操作失败】' + err.message);
  }
};
