import { pickAccount, accountRef } from '../../features/account/service';
import { getBindings } from '../../infrastructure/storage/bindings';
import { showAccounts, showAccountDetail } from '../cards';
import { ctx, argsOf, uidOf, sendText } from '@src/infrastructure/platform/message';
import { account } from '@src/features/account/command';
import { askConfirmation, takeConfirmation } from '../../infrastructure/platform/confirm';
import { feedback, publicError } from '../../infrastructure/platform/feedback';
export default async () => {
  const c = ctx(),
    uid = uidOf(c.e),
    arg = argsOf(c.e, '农场账号');
  try {
    const manage = /^管理\s+(~[a-f0-9]{16}|\d{1,2})$/.exec(arg);
    if (manage) {
      const { account: selected, list } = await pickAccount(uid, manage[1]);
      return showAccountDetail(c, selected, list.indexOf(selected) + 1, (await getBindings(uid)).defaultId, accountRef(uid, selected.id));
    }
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
    if (r.notice) {
      if (confirmed || !r.data) return feedback(c, r.notice, ['账号列表', '/农场账号'], '帮助');
      return feedback(c, r.notice, ['农场概览', '/农场概览 ' + accountRef(uid, r.data.defaultId)], ['账号列表', '/农场账号']);
    }
    return showAccounts(c, uid, r.data.mine, r.data.defaultId, r.page);
  } catch (err) {
    return uid ? feedback(c, publicError(err), '账号') : sendText(c.message, '无法识别用户');
  }
};
