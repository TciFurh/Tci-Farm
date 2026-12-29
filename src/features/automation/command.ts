import { userAccounts, pickAccount } from '../account/service';
import { resolveTarget } from './settings';
import { applySetting } from './service';
import { getSettingsData } from '../farm/service';
export async function configure(uid: string, arg: string) {
  if (arg.startsWith('~')) {
    const { account, rest } = await pickAccount(uid, arg);
    if (rest) throw new Error('请重新打开农场设置');
    return { account, panel: await getSettingsData(account) };
  }
  const data = await userAccounts(uid);
  if (!data.mine.length) throw new Error('你还没有绑定农场\n· QQ：/农场登录 输码 <code>\n· 微信：/农场登录 微信');
  const tokens = arg.split(/\s+/).filter(Boolean);
  const { account, rest } = resolveTarget(data.mine, data.defaultId, tokens);

  if (!rest) {
    const panel = await getSettingsData(account);
    return { panel, account };
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  const key = parts[0];
  const value = parts.slice(1).join(' ');
  if (!value) {
    return [
      '用法：/农场设置 编号 值',
      '· 开关：/农场设置 5 关',
      '· 数值：/农场设置 24 45',
      '· 名称：/农场设置 施肥策略 不施肥',
      '· 指定农场：/农场设置 2 5 关 / /农场设置 2 施肥策略 不施肥'
    ].join('\n');
  }
  const r = await applySetting(account.id, key, value);
  if (!r.confirmed) return `【设置已提交】农场「${account.name}」的「${r.name}」未能确认生效，请用 /农场设置 查看。`;
  return ['【设置成功】', `· 农场：${account.name}`, `· ${r.no}. ${r.name}：${r.valueText}`, '· 已即时生效'].join('\n');
}
