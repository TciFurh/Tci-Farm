import type { ctx } from './message';
import { sendCard } from './cardReply';
import type { Action } from '../../features/farm/presentation/buttons';
const entries = {
  登录: '/农场登录',
  账号: '/农场账号',
  设置: '/农场设置',
  帮助: '/农场帮助',
  素材: '/农场素材',
  QQ扫码: '/农场登录 QQ',
  微信扫码: '/农场登录 微信',
  续码: '/农场登录 续码'
};
export function feedback(c: ReturnType<typeof ctx>, text: string, ...actions: (keyof typeof entries | Action)[]) {
  const row = actions.map((a): Action => (typeof a === 'string' ? [a, entries[a]] : a));
  return sendCard(c, false, [row], text);
}

// 不把底层异常、路径或登录凭据带回会话。
export function publicError(error: unknown, fallback = '暂时无法完成操作，请稍后重试。') {
  const text = error instanceof Error ? error.message : String(error ?? '');
  if (
    !/[一-龥]/.test(text) ||
    text.length > 220 ||
    /https?:|(?:^|\s)at |[a-z]:\\|\/(?:Users|home|var|tmp|srv|opt|etc|root|app)\/|[a-z0-9_-]{24,}|(?:token|cookie|code|password)\s*[=:]/i.test(
      text
    )
  )
    return fallback;
  return text;
}
