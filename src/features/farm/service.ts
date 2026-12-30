import { refreshMaterials } from '../../infrastructure/materials/manage';
import { call, type Account } from '@src/infrastructure/engine/client';
import * as view from './presentation/panels';
export async function getOverviewData(account: Account) {
  const id = account.id;
  const [st, lands] = await Promise.all([
    call('data.status', { accountId: id }).catch(() => null),
    call('data.lands', { accountId: id }).catch(() => null)
  ]);

  if (!st?.status && !lands?.lands?.length) throw Error('暂时无法读取农场数据，请检查账号状态。');
  const p = st?.status || {};
  const progress = await call('game.levelProgress', { level: Number(p.level) || 1, exp: Number(p.exp) || 0 }).catch(() => null);
  await refreshMaterials();
  return view.overview(account, st, lands, progress);
}
export async function getFarmData(account: Account) {
  const data = await call('data.lands', { accountId: account.id });
  await refreshMaterials();
  return view.farm(account, data);
}
export async function getBagData(account: Account) {
  const data = await call('data.bag', { accountId: account.id });
  await refreshMaterials();
  return view.bag(account, data);
}
export async function getSettingsData(account: Account) {
  const s = await call('settings.get', { accountId: account.id });
  await refreshMaterials();
  return view.settings(account, s);
}
