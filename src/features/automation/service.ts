import { call, type Account } from '@src/infrastructure/engine/client';
import { findSetting, formatValue, parseSetting } from './settings';
import { getBindings } from '../../infrastructure/storage/bindings';
/** 保存前复核绑定，回读结果必须和用户指定的值相同。 */
export async function applySetting(uid: string, accountId: Account['id'], nameOrNo: string, valueStr: string) {
  const item = findSetting(nameOrNo);
  if (!item) throw new Error(`没有「${nameOrNo}」这项，发 /农场设置 看编号`);
  const cur = await call('settings.get', { accountId });
  const before = item.get(cur) == null ? '' : formatValue(item, cur);
  const value = parseSetting(item, cur, valueStr);
  const patch = item.patch(value);
  if (!(await getBindings(uid)).accounts.includes(String(accountId))) throw Error('该绑定已失效，请重新选择农场');
  const result = await call('settings.save', { accountId, patch });
  if (result?.saved === false) throw Error('引擎未保存「' + item.name + '」，请刷新设置后重试。');
  const latest = await call('settings.get', { accountId }).catch(() => null);
  const actual = latest && item.get(latest);
  const confirmed =
    !!latest &&
    (item.type !== 'reverse_bool' || latest.automation?.skip_own_weed_bug !== undefined) &&
    (Array.isArray(value) && Array.isArray(actual)
      ? value.length === actual.length && value.every((v) => actual.includes(v))
      : actual === value);
  return { before, latest, group: item.g, no: item.no, name: item.name, confirmed, valueText: latest ? formatValue(item, latest) : '' };
}
