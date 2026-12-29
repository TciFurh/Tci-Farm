import { showAccounts } from '../cards';
import { ctx, argsOf, uidOf, sendText } from '@src/infrastructure/platform/message';
import { account } from '@src/features/account/command';
export default async () => {
  const { e, message } = ctx();
  const uid = uidOf(e);
  if (!uid) return sendText(message, '无法识别用户');
  try {
    await account(uid, argsOf(e, '农场账号'), {
      text: (value) => sendText(message, value),
      list: (mine, id, page) => showAccounts({ e, message }, uid, mine, id, page)
    });
  } catch (err) {
    await sendText(message, '【操作失败】' + err.message);
  }
};
