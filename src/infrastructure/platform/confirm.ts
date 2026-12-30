import { randomBytes } from 'node:crypto';
import type { Key } from '../materials/catalog';
import { uidOf, type ctx } from './message';
import { sendCard } from './cardReply';

type Context = ReturnType<typeof ctx>;
type Target = { op: '删除' | '解绑'; id: string; name: string } | { op: '卸载'; keys: Key[] };
type Pending = { owner: string; expires: number; target: Target };
const pending = new Map<string, Pending>();
export function clearConfirmations() {
  pending.clear();
}
function owner(c: Context) {
  const e = c.e.current;
  const uid = uidOf(c.e);
  if (!uid) throw Error('无法识别用户');
  const target = 'Target' in e ? e.Target : undefined;
  return JSON.stringify([
    e.Platform,
    e.name,
    'BotId' in e ? e.BotId : null,
    target?.scope,
    target?.targetId,
    target?.BotId,
    'SpaceId' in e ? e.SpaceId : null,
    'ChannelId' in e ? e.ChannelId : null,
    'GuildId' in e ? e.GuildId : null,
    uid
  ]);
}
export function askConfirmation(c: Context, target: Target, warning: string) {
  const scope = owner(c),
    now = Date.now();
  for (const [key, request] of pending) if (request.expires <= now || request.owner === scope) pending.delete(key);
  if (pending.size >= 1024) throw Error('请求过多，请稍后再试');
  const token = randomBytes(10).toString('hex');
  pending.set(token, { owner: scope, expires: now + 60000, target });
  const base = target.op === '卸载' ? '/农场卸载素材' : '/农场账号';
  const yes = base + ' 确认 ' + token;
  return sendCard(
    c,
    false,
    [
      [
        ['确认' + target.op, yes],
        ['取消', base + ' 取消 ' + token]
      ]
    ],
    warning + '\n60 秒内确认，超时自动取消。' + (c.e.current.Platform === 'qq-bot' ? '' : '\n没有按钮时发送：\n' + yes)
  );
}
export function takeConfirmation(c: Context, arg: string, materials = false) {
  const match = /^(确认|取消)\s+([0-9a-f]{20})$/.exec(arg);
  if (!match) return;
  const item = pending.get(match[2]);
  if (!item || item.owner !== owner(c) || item.expires <= Date.now() || (item.target.op === '卸载') !== materials)
    throw Error('确认已失效或不属于当前会话，请重新发起。');
  pending.delete(match[2]);
  return match[1] === '取消' ? '取消' : item.target;
}
