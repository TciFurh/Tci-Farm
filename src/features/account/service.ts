import { call } from '@src/infrastructure/engine/client';
import * as bindings from '@src/infrastructure/storage/bindings';
/** 引擎账号列表 + 用户绑定 */
export async function userAccounts(uid: string) {
  if (!uid) throw new Error('无法识别用户');
  const { accounts } = await call('accounts.list');
  const byId = new Map(accounts.map((a) => [String(a.id), a]));

  const b = bindings.getBindings(uid);
  const mine = b.accounts.map((id) => byId.get(id)).filter(Boolean);
  return {
    mine,
    defaultId: b.defaultId
  };
}

/**
 * 解析「账号序号 + 剩余参数」，序号指用户绑定列表的第 N 个。
 * 不带序号时用默认账号。
 */
export async function pickAccount(uid: string, text) {
  const { mine, defaultId } = await userAccounts(uid);
  if (!mine.length) throw new Error('你还没有绑定农场\n· QQ 扫码：#农场登录 QQ\n· QQ 输码：#农场登录 输码 <code>\n· 微信：#农场登录 微信');
  const t = String(text || '').trim();
  const m = /^(\d{1,2})(?:\s+|$)/.exec(t);
  let idx = 0;
  let rest = t;
  if (m) {
    idx = Number(m[1]) - 1;
    rest = t.slice(m[0].length).trim();
    if (!mine[idx]) throw new Error(`你只绑定了 ${mine.length} 个农场，没有第 ${m[1]} 个`);
  } else if (defaultId && mine.some((a) => String(a.id) === String(defaultId))) {
    idx = mine.findIndex((a) => String(a.id) === String(defaultId));
  }
  return { account: mine[idx], list: mine, rest };
}

export function bindUser(uid: string, accountId) {
  return bindings.bind(uid, accountId);
}

export function unbindUser(uid: string, accountId) {
  return bindings.unbind(uid, accountId);
}

export function setDefaultAccount(uid: string, accountId) {
  return bindings.setDefault(uid, accountId);
}

export async function removeAccount(id: string | number) {
  await call('accounts.remove', { id });
  bindings.removeDeleted(id);
}
