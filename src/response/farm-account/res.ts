import { ctx, argsOf, uidOf, sendText, sendButtons } from '@src/infrastructure/platform/message';
import { account } from '@src/features/account/command';
export default async () => {
  const { e, message } = ctx();
  const uid = uidOf(e);
  if (!uid) return sendText(message, '无法识别用户');
  try {
    await account(uid, argsOf(e, '农场账号'), {
      text: (value) => sendText(message, value),
      buttons: () => sendButtons(message, 'account')
    });
  } catch (err) {
    await sendText(message, '【操作失败】' + err.message);
  }
};
