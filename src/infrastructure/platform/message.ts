/** ALemonJS 适配层：事件/消息工具、账号解析与回复封装。 */
import { useEvent, useMessage, Format } from 'alemonjs';
import { buttonsFor } from '@src/features/farm/presentation/buttons';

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
  const m = new RegExp('^[#/／!！]?' + command + '\\s*');
  return text.replace(m, '').trim();
}

export async function sendText(message, text) {
  return message.send({ format: Format.create().addText(String(text)) });
}

export async function sendImage(message, image, caption?: string) {
  const format = Format.create();
  if (caption) format.addText(caption);
  format.addImage(image);
  return message.send({ format });
}

/** 发送快捷按钮键盘（QQ-Bot 富媒体消息不能和键盘同条，图片后再补一条） */
export async function sendButtons(message, key) {
  const rows = buttonsFor(key);
  if (!rows.length) return null;
  const group = Format.createButtonGroup().smallButton();
  for (const row of rows) {
    if (!row?.length) continue;
    group.addRow();
    for (const [label, cmd] of row) {
      group.addButton(label, cmd, { type: 'command', style: 'blue', rawData: {} });
    }
  }
  const md = Format.createMarkdown().addContent(key === 'help' ? 'Tci-Farm · 点击下方按钮快速查看' : 'Tci-Farm · 快捷操作');
  const format = Format.create().addMarkdown(md).addButtonGroup(group);
  return message.send({ format });
}

/** 图片卡片 + 底部快捷按钮 */
export async function sendPanel(message, image, key) {
  const res = await sendImage(message, image);
  try {
    await sendButtons(message, key);
  } catch (err) {
    try {
      console.warn('[Tci-Farm] 发送快捷按钮失败：' + (err?.message || err));
    } catch {
      /* ignore */
    }
  }
  return res;
}
