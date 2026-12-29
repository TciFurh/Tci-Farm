/** ALemonJS 适配层：事件/消息工具、账号解析与回复封装。 */
import { useEvent, useMessage, Format } from 'alemonjs';

// Keep framework hooks inside the active event. Tests can substitute the outbound transport.
export const transport = { message: () => useMessage()[0] };
export function ctx() {
  const [e] = useEvent();
  const message = transport.message();
  return { e, message };
}

export function uidOf(e) {
  return String(e?.UserId || e?.current?.UserId || e?.user_id || e?.sender?.UserId || '');
}

export function textOf(e) {
  return String(e?.MessageText ?? e?.current?.MessageText ?? e?.msg ?? '');
}

/** 去掉命令前缀与命令名，返回剩余参数 */
export function argsOf(e, command) {
  const text = textOf(e).trim();
  const m = new RegExp('^/' + command + '\\s*');
  return text.replace(m, '').trim();
}

export async function sendText(message, text) {
  return message.send({ format: Format.create().addText(String(text)) });
}
