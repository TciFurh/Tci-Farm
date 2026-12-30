import { showAccounts } from '../cards';
import { ctx, argsOf, uidOf, sendText } from '@src/infrastructure/platform/message';
import { account } from '@src/features/account/command';
import { askConfirmation, takeConfirmation } from '../../infrastructure/platform/confirm';
import { feedback } from '../../infrastructure/platform/feedback';
export default async () => {
  const c = ctx(),
    uid = uidOf(c.e),
    arg = argsOf(c.e, '农场账号');
  try {
    const confirmed = takeConfirmation(c, arg);
    if (confirmed === '取消') return feedback(c, '已取消，账号未变更。', '账号');
    if (confirmed?.op === '卸载') return;
    const r = await account(uid, arg, confirmed);
    if (r.target) {
      const { op, name, id } = r.target;
      return askConfirmation(
        c,
        r.target,
        '即将' +
          op +
          '「' +
          name +
          '」 (#' +
          id +
          ')。' +
          (op === '删除' ? '这会删除引擎账号、停止挂机，并移除所有关联绑定。' : '仅解除你的绑定，账号仍保留在引擎中。')
      );
    }
    if (!r.data) return feedback(c, r.notice + '。请重新查看账号列表。', '账号');
    return showAccounts(c, uid, r.data.mine, r.data.defaultId, r.page, r.notice);
  } catch (err) {
    return uid ? feedback(c, err.message, '账号') : sendText(c.message, '无法识别用户');
  }
};
