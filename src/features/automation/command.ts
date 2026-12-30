import { userAccounts, pickAccount } from '../account/service';
import { resolveTarget, SETTINGS, LAND_TYPES, findSetting } from './settings';
import { applySetting } from './service';
import { getSettingsData } from '../farm/service';
import { settings } from '../farm/presentation/panels';

export const categories = [...new Set(SETTINGS.map((i) => i.g))];
export function choices(no: number) {
  if (no === 10) return ['全部', ...LAND_TYPES.map((o) => o.label)];
  return SETTINGS.find((s) => s.no === no)?.options?.map((o) => o.label) ?? [];
}
async function target(uid: string, arg: string) {
  if (arg.startsWith('~')) return pickAccount(uid, arg);
  const data = await userAccounts(uid);
  if (!data.mine.length) throw Error('你还没有绑定农场，请私聊机器人发送 /农场登录');
  const { account, rest } = resolveTarget(data.mine, data.defaultId, arg.split(/\s+/).filter(Boolean));
  return { account, rest, list: data.mine };
}
export async function configure(uid: string, arg: string) {
  const { account, rest, list } = await target(uid, arg);
  const index = list.findIndex((a) => String(a.id) === String(account.id)) + 1;
  let group = '',
    choice = 0,
    changed = 0,
    notice = '';
  let panel: Awaited<ReturnType<typeof getSettingsData>>;
  if (!rest || rest.startsWith('分类 ') || rest.startsWith('选择 ')) {
    if (rest.startsWith('分类 ')) {
      group = rest.slice(3);
      if (!categories.includes(group)) throw Error('设置分类已失效，请重新打开设置');
    } else if (rest) {
      choice = Number(rest.slice(3));
      if (!choices(choice).length) throw Error('此设置需要输入数值');
      group = findSetting(String(choice)).g;
    }
    panel = await getSettingsData(account);
  } else {
    const [key, ...parts] = rest.split(/\s+/);
    if (!parts.length) throw Error('请填写设置值，例如 /农场设置 5 关');
    const r = await applySetting(uid, account.id, key, parts.join(' '));
    if (!r.confirmed) return { account, warning: '设置已提交，未能确认「' + account.name + '」的「' + r.name + '」已生效，请刷新核对。' };
    group = r.group;
    changed = r.no;
    notice = '已更新 · ' + r.name + '：' + r.valueText;
    panel = settings(account, r.latest);
  }
  if (group) panel.groups = panel.groups.filter((g) => g.name === group);
  return { account, panel, group, changed, choice, notice, index };
}
