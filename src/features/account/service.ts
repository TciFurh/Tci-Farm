import { createHash } from 'node:crypto';
import type { Account } from '@src/infrastructure/engine/client';
export function accountRef(uid: string, id: Account['id']) {
  return (
    '~' +
    createHash('sha256')
      .update(JSON.stringify([uid, String(id)]))
      .digest('hex')
      .slice(0, 16)
  );
}
import { call } from '@src/infrastructure/engine/client';
import * as bindings from '@src/infrastructure/storage/bindings';
/** 引擎账号列表 + 用户绑定 */
export async function userAccounts(uid: string) {
  if (!uid) throw new Error('无法识别用户');
  const { accounts } = await call('accounts.list');
  const byId = new Map(accounts.map((a) => [String(a.id), a]));

  const b = await bindings.getBindings(uid);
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
  if (!mine.length) throw new Error('你还没有绑定农场，请私聊机器人发送 /农场登录');
  const t = String(text || '').trim();
  if (t.startsWith('~')) {
    const [ref, ...args] = t.split(/\s+/);
    const account = mine.find((a) => accountRef(uid, a.id) === ref);
    if (!account) throw new Error('此卡片已失效或不属于你，请重新发送 /农场账号');
    return { account, list: mine, rest: args.join(' ') };
  }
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

export function bindUser(uid: string, accountId, signal?: AbortSignal) {
  return bindings.bind(uid, accountId, signal);
}

export function unbindUser(uid: string, accountId) {
  return bindings.unbind(uid, accountId);
}

export function setDefaultAccount(uid: string, accountId) {
  return bindings.setDefault(uid, accountId);
}

export function removeAccount(uid: string, id: string | number) {
  return bindings.deleteAccount(uid, id);
}
