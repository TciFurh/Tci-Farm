import { ctx, sendText, textOf } from '../../infrastructure/platform/message';
import { showMaterials } from '../cards';
import type { MaterialPanel } from '../../img/views/Materials';
import { keys, labels, missingReport } from '../../infrastructure/materials/catalog';
import { describePack, manage, status } from '../../infrastructure/materials/manage';
export default async () => {
  const c = ctx();
  if (!('IsMaster' in c.e.current) || c.e.current.IsMaster !== true) return sendText(c.message, '仅机器人主人可管理农场素材。');
  const match = /^\/农场(安装|检查|修复|更新|卸载|缺失)?素材(?:\s+(.+))?$/.exec(textOf(c.e).trim());
  if (!match) return;
  const [, op, target] = match;
  if (op === '缺失') return showMaterials(c, { title: '缺图记录', packs: [], missing: missingReport().slice(0, 20) });
  const selected = keys.filter((k) => !target || target === '全部' || target === labels[k]);
  if (!selected.length || (op === '卸载' && !target))
    return sendText(c.message, '请指定 作物道具、超变、背景 或 全部。例如 /农场卸载素材 超变');
  const packs: MaterialPanel['packs'] = [];
  for (const key of selected) {
    try {
      const detail = op === '安装' || op === '修复' || op === '更新' || op === '检查' || op === '卸载' ? await manage(key, op) : '';
      packs.push(await status(key, detail));
    } catch (err) {
      const reason = err instanceof Error && !('code' in err) ? err.message : '请检查存储空间和目录权限';
      packs.push(describePack(key, '异常', reason));
    }
  }
  return showMaterials(c, { title: op ? op + '结果' : '素材包状态', packs });
};
