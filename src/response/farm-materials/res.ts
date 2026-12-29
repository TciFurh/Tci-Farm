import { ctx, sendText, textOf } from '../../infrastructure/platform/message';
import { sendCard } from '../../infrastructure/platform/cardReply';
import { keys, labels, missingReport } from '../../infrastructure/materials/catalog';
import { manage, status } from '../../infrastructure/materials/manage';
import type { Rows } from '../../features/farm/presentation/buttons';

const buttons: Rows = [
  [
    ['状态', '/农场素材'],
    ['检查', '/农场检查素材'],
    ['缺图', '/农场缺失素材']
  ],
  [
    ['安装', '/农场安装素材'],
    ['更新', '/农场更新素材'],
    ['修复', '/农场修复素材']
  ]
];
export default async () => {
  const c = ctx();
  if (!('IsMaster' in c.e.current) || c.e.current.IsMaster !== true) return sendText(c.message, '仅机器人主人可管理农场素材。');
  const match = /^\/农场(安装|检查|修复|更新|卸载|缺失)?素材(?:\s+(.+))?$/.exec(textOf(c.e).trim());
  if (!match) return;
  const [, op, target] = match;
  const reply = (text: string) => sendCard(c, false, buttons, text);
  if (op === '缺失') {
    const rows = missingReport().slice(0, 20);
    return reply(
      rows.length ? '本次运行缺图记录（前 20 项）\n' + rows.map((r) => r.id + ' × ' + r.count).join('\n') : '本次运行暂无缺图记录'
    );
  }
  const selected = keys.filter((k) => !target || target === '全部' || target === labels[k]);
  if (!selected.length || (op === '卸载' && !target))
    return sendText(c.message, '请指定 作物道具、超变、背景 或 全部。例如 /农场卸载素材 超变');
  const lines = ['农场素材 · ' + (op || '状态')];
  for (const key of selected) {
    try {
      if (op === '安装' || op === '修复' || op === '更新' || op === '检查' || op === '卸载')
        lines.push(labels[key] + ' · ' + (await manage(key, op)));
      else lines.push(await status(key));
    } catch (err) {
      const reason = err instanceof Error && !('code' in err) ? err.message : '请检查存储空间和目录权限';
      lines.push(labels[key] + ' · ' + reason);
    }
  }
  if (!op) lines.push('默认使用内置图片。按包操作示例：/农场安装素材 超变');
  return reply(lines.join('\n'));
};
