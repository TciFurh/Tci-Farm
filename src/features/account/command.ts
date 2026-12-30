import { userAccounts, setDefaultAccount, unbindUser, removeAccount, accountRef } from './service';

export async function account(uid: string, arg: string, confirmed?: { op: '删除' | '解绑'; id: string; name: string }) {
  const data = await userAccounts(uid);
  if (confirmed) {
    const acc = data.mine.find((a) => String(a.id) === confirmed.id);
    if (!acc || acc.name !== confirmed.name) throw Error('账号已变更，请重新打开账号列表');
    if (confirmed.op === '删除') await removeAccount(acc.id);
    else unbindUser(uid, acc.id);
    const current = await userAccounts(uid).catch(() => null);
    const notice = '已' + confirmed.op + '「' + acc.name + '」' + (confirmed.op === '删除' ? '，已停止挂机' : '，引擎仍保留账号');
    return { data: current, notice, page: 1 };
  }
  const match = /^(默认|解绑|删除)\s*(\d{1,2}|~[a-f0-9]{16})$/.exec(arg);
  if (match) {
    const target = match[2];
    const acc = target.startsWith('~') ? data.mine.find((a) => accountRef(uid, a.id) === target) : data.mine[Number(target) - 1];
    if (!acc) throw Error('找不到该农场，请重新打开账号列表');
    if (match[1] === '默认') {
      setDefaultAccount(uid, acc.id);
      return {
        data: { ...data, defaultId: String(acc.id) },
        notice: '已将「' + acc.name + '」设为默认农场',
        page: Math.floor(data.mine.indexOf(acc) / 6) + 1
      };
    }
    const op = match[1] === '删除' ? ('删除' as const) : ('解绑' as const);
    return { target: { op, id: String(acc.id), name: acc.name } };
  }
  return { data, notice: '', page: Number(/^第(\d+)页$/.exec(arg)?.[1] || 1) };
}
