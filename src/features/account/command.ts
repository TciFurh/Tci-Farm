import type { Account } from '@src/infrastructure/engine/client';
import { userAccounts, setDefaultAccount, unbindUser, removeAccount } from './service';
export interface Reply {
  text(value: string): Promise<unknown>;
  list(mine: Account[], defaultId: string, page: number): Promise<unknown>;
}

export async function account(uid: string, arg: string, message: Reply) {
  let data;
  try {
    data = await userAccounts(uid);
  } catch (err) {
    return message.text(`【读取失败】${err.message}`);
  }

  const mDefault = /^默认\s*(\d{1,2})$/.exec(arg);
  if (mDefault) {
    const acc = data.mine[Number(mDefault[1]) - 1];
    if (!acc) return message.text(`没有第 ${mDefault[1]} 个农场`);
    setDefaultAccount(uid, acc.id);
    return message.text(`已把「${acc.name}」设为默认农场`);
  }

  const mUnbind = /^解绑\s*(\d{1,2})$/.exec(arg);
  if (mUnbind) {
    const acc = data.mine[Number(mUnbind[1]) - 1];
    if (!acc) return message.text(`没有第 ${mUnbind[1]} 个农场`);
    unbindUser(uid, acc.id);
    return message.text(`已解绑「${acc.name}」（账号仍在引擎里保留）`);
  }

  const mDel = /^删除\s*(\d{1,2})$/.exec(arg);
  if (mDel) {
    const acc = data.mine[Number(mDel[1]) - 1];
    if (!acc) return message.text(`没有第 ${mDel[1]} 个农场`);
    await removeAccount(acc.id);
    return message.text(`已删除「${acc.name}」并停止挂机`);
  }

  const match = /^第(\d+)页$/.exec(arg);
  return message.list(data.mine, data.defaultId, match ? Number(match[1]) : 1);
}
