import { delayedProgress } from '../../infrastructure/platform/progress';
import { askConfirmation, takeConfirmation } from '../../infrastructure/platform/confirm';
import { feedback, publicError } from '../../infrastructure/platform/feedback';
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
  let confirmed;
  try {
    confirmed = op === '卸载' && target ? takeConfirmation(c, target, true) : undefined;
  } catch (err) {
    return feedback(c, publicError(err), '素材');
  }
  if (confirmed === '取消') return feedback(c, '已取消，素材未变更。', '素材');
  const selected = confirmed?.op === '卸载' ? confirmed.keys : keys.filter((k) => !target || target === '全部' || target === labels[k]);
  if (!selected.length || (op === '卸载' && !target))
    return feedback(c, '请指定 作物道具、超变、背景、生长阶段、皮肤、旧图 或 全部。例如 /农场卸载素材 超变', '素材');
  if (op === '卸载' && !confirmed) {
    try {
      return askConfirmation(
        c,
        { op: '卸载', keys: selected },
        '即将卸载「' + selected.map((k) => labels[k]).join('、') + '」的额外素材包，基础预览图仍可使用。'
      );
    } catch (err) {
      return sendText(c.message, publicError(err));
    }
  }
  const progress = delayedProgress((text) => sendText(c.message, text));
  if (op === '安装' || op === '修复' || op === '更新')
    await progress.start('正在' + op + '素材：' + selected.map((k) => labels[k]).join('、') + '，请稍候。');
  const packs: MaterialPanel['packs'] = [];
  try {
    for (const key of selected) {
      try {
        const detail = op === '安装' || op === '修复' || op === '更新' || op === '检查' || op === '卸载' ? await manage(key, op) : '';
        packs.push(await status(key, detail));
      } catch (err) {
        const reason = err instanceof Error && !('code' in err) ? publicError(err) : '请检查存储空间和目录权限';
        packs.push(describePack(key, '异常', reason));
      }
    }
  } finally {
    await progress.stop();
  }
  return showMaterials(c, { title: op ? op + '结果' : '素材包状态', packs }, op);
};
