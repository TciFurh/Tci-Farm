import React from 'react';
import { ctx, argsOf, uidOf } from '../infrastructure/platform/message';
import { sendCard } from '../infrastructure/platform/cardReply';
import { renderCard } from '../infrastructure/renderer/render';
import { pickAccount, accountRef } from '../features/account/service';
import { getBagData, getFarmData, getOverviewData } from '../features/farm/service';
import { feedback, publicError } from '../infrastructure/platform/feedback';
import { settingButtons } from '../features/automation/buttons';
import { choices, optionLabel } from '../features/automation/choices';
import { findSetting } from '../features/automation/settings';
import { configure } from '../features/automation/command';
import { accountButtons, farmButtons, guideButtons, landButtons, pages, type Page } from '../features/farm/presentation/buttons';
import { Materials, type MaterialPanel } from '../img/views/Materials';
import { Guide, Accounts, AccountDetail, guideSections } from '../img/views/Guide';
import { Bag, Land, Overview, Settings } from '../img/views/Farm';
import type { Account } from '../infrastructure/engine/client';

type Context = ReturnType<typeof ctx>;
export function showGuide(c: Context, kind: 'help' | 'login') {
  const master = kind === 'help' && 'IsMaster' in c.e.current && c.e.current.IsMaster === true;
  const text = guideSections(kind, master)
    .map(([title, ...rows]) => [title, ...rows.map((row) => row.join('　'))].join('\n'))
    .join('\n\n');
  return sendCard(c, renderCard(<Guide kind={kind} master={master} />), guideButtons(kind, master), text);
}
export function showAccounts(c: Context, uid: string, all: Account[], defaultId: string, requested: number) {
  if (!all.length) return feedback(c, '还没有绑定农场，请私聊机器人完成登录。', '登录', '帮助');
  const count = Math.max(1, Math.ceil(all.length / 6));
  const page = Math.max(1, Math.min(requested, count)),
    offset = (page - 1) * 6;
  const mine = all.slice(offset, offset + 6);
  const text = mine.length
    ? mine
        .map((a, i) => i + 1 + offset + '. ' + a.name + (String(a.id) === defaultId ? '（默认）' : '') + (a.running ? ' 在线' : ' 离线'))
        .join('\n') + '\n/农场账号 默认 2\n/农场账号 解绑 2\n/农场账号 删除 2'
    : '你还没有绑定农场，请私聊机器人发送 /农场登录';
  return sendCard(
    c,
    renderCard(<Accounts {...{ mine, defaultId, offset, total: all.length }} />),
    accountButtons(uid, mine, offset, page, count),
    text
  );
}
export function bagPage(data: Awaited<ReturnType<typeof getBagData>>, requested: number) {
  const size = 24;
  const count = Math.max(1, Math.ceil(data.totalKinds / size));
  const page = Math.max(1, Math.min(requested, count));
  const start = (page - 1) * size;
  let pos = 0;
  const groups = data.groups
    .map((group) => {
      const items = group.items.filter(() => {
        const i = pos++;
        return i >= start && i < start + size;
      });
      return { ...group, items };
    })
    .filter((g) => g.items.length);
  return { data: { ...data, groups }, page, count };
}
export function panelHandler(key: Page) {
  return async () => {
    const c = ctx(),
      uid = uidOf(c.e),
      arg = argsOf(c.e, pages[key][1].slice(1));
    try {
      if (key === 'settings') {
        const result = await configure(uid, arg);
        const ref = accountRef(uid, result.account.id);
        if (result.warning) return feedback(c, result.warning, ['刷新设置', '/农场设置 ' + ref], '账号');
        const { account, panel, group, choice, changed, notice, index } = result;
        const actions = settingButtons(ref, panel, group, choice);
        if (changed) return sendCard(c, false, actions, notice);
        const item = choice && findSetting(String(choice));
        if (item && item.type === 'num') {
          const items = panel.groups[0].items;
          const current = items.find((i) => i.no === choice);
          const min = choice === 25 ? Math.max(item.min, panel.farmMin ?? item.min) : item.min;
          const max = choice === 24 ? Math.min(item.max, panel.farmMax ?? item.max) : item.max;
          const other = group === '巡查时间' ? items.find((i) => i.no !== choice) : undefined;
          return sendCard(
            c,
            false,
            actions,
            [
              account.name + ' · ' + item.name,
              '当前值：' + current.valueText,
              other && other.name + '：' + other.valueText,
              '可设范围：' + min + '–' + max + item.unit,
              '自定义：/农场设置 ' + index + ' ' + choice + ' 数值'
            ]
              .filter(Boolean)
              .join('\n')
          );
        }
        const options = choices(choice, panel);
        const text = panel.groups.flatMap((g) => g.items.map((i) => i.no + '. ' + i.name + ' ' + i.valueText));
        return sendCard(
          c,
          renderCard(<Settings data={panel} {...{ group, index, choice, options }} />),
          actions,
          [
            account.name,
            ...text,
            ...options.map((v, i) => (choice === 9 || choice === 21 ? optionLabel(choice, v, i) + ' · ' + v : optionLabel(choice, v, i)))
          ]
            .filter(Boolean)
            .join('\n')
        );
      }
      const { account, rest } = await pickAccount(uid, arg);
      const ref = accountRef(uid, account.id);
      if (key === 'bag') {
        const { data, page, count } = bagPage(await getBagData(account), Number(/^第(\d+)页$/.exec(rest)?.[1] || 1));
        if (!data.totalKinds) return sendCard(c, false, farmButtons(key, ref), account.name + ' · 背包里还没有物品。');
        const text = data.groups.flatMap((g) => g.items.map((i) => i.name + ' × ' + i.count)).join('\n');
        return sendCard(
          c,
          renderCard(<Bag data={data} page={page} pages={count} />),
          farmButtons(key, ref, page, count),
          account.name + ' · 背包 ' + page + '/' + count + '\n' + (text || '暂无物品')
        );
      }
      if (key === 'farm') {
        if (rest !== '' && rest !== '待照料' && rest !== '可收获') {
          return feedback(c, '请发送 /我的农场 [序号]，可在末尾加 可收获 或 待照料', ['全部农田', '/我的农场 ' + ref]);
        }
        const data = await getFarmData(account),
          s = data.summary;
        if (!data.lands.length)
          return feedback(c, '暂无农田数据，请检查在线状态。', ['刷新', '/我的农场 ' + ref], ['概览', '/农场概览 ' + ref]);
        if (rest && !data.filters[rest].length) {
          const tip =
            rest === '可收获'
              ? '暂无成熟作物。' + (data.nextText === '—' ? '' : '预计 ' + data.nextText + ' 后成熟。')
              : '暂时没有需要照料的作物。';
          return sendCard(c, false, landButtons(ref, data.filters, rest), account.name + ' · ' + tip);
        }
        return sendCard(
          c,
          renderCard(<Land data={data} filter={rest} />),
          landButtons(ref, data.filters, rest),
          rest
            ? account.name +
                ' · ' +
                rest +
                '\n' +
                (data.filters[rest].map((l) => l.id + '号 ' + l.displayPlant + (rest === '待照料' ? ' ' + l.careText : '')).join('\n') ||
                  '暂无符合条件的地块')
            : account.name +
                ' · ' +
                s.total +
                ' 块地，成熟 ' +
                s.ripe +
                '，生长中 ' +
                s.growing +
                '，空地 ' +
                s.empty +
                '\n' +
                data.nextText
        );
      }
      return await showOverview(c, uid, account);
    } catch (err) {
      const text = '【农场】' + publicError(err);
      if (text.includes('没有绑定')) return feedback(c, text, '登录', '帮助');
      if (text.includes('失效') || text.includes('只绑定')) return feedback(c, text, '账号', '帮助');
      if (key === 'settings') {
        const target = /^(~[a-f0-9]{16})(?:\s|$)/.exec(arg)?.[1];
        return feedback(c, text, ['设置', '/农场设置' + (target ? ' ' + target : '')], '账号');
      }
      return feedback(c, text, ['重试', pages[key][1] + (arg ? ' ' + arg : '')], '账号');
    }
  };
}

export function showMaterials(c: Context, panel: MaterialPanel, op = '') {
  const { packs, missing } = panel;
  const suffix = packs.length === 1 ? ' ' + packs[0].name : '';
  if (missing && !missing.length) return feedback(c, '本次运行暂无缺图记录。', '素材', ['检查', '/农场检查素材']);
  const operation = ['安装', '修复', '更新', '卸载'].includes(op);
  const failed = packs.filter((p) => p.state === '异常');
  const report = packs.map((p) => p.name + ' · ' + p.detail).join('\n');
  if (op === '卸载' || (operation && failed.length === packs.length))
    return feedback(
      c,
      report,
      '素材',
      ['检查', '/农场检查素材' + suffix],
      ...(op === '卸载' ? [] : [['重试', '/农场' + op + '素材' + suffix] as const])
    );
  const caption = operation
    ? failed.length
      ? '请重试：' + failed.map((p) => p.name + '（' + p.detail + '）').join('、')
      : Array.from(new Set(packs.map((p) => p.detail))).join('\n')
    : '';
  const view = operation ? { title: '素材包状态', packs: packs.map((p) => ({ ...p, detail: '' })) } : panel;
  const text = missing
    ? missing.map((r) => r.id + ' × ' + r.count).join('\n') || '本次运行暂无缺图记录'
    : view.packs
        .map((p) => [p.name, p.state, p.count + ' 项 / ' + p.images + ' 张', p.version, p.detail].filter(Boolean).join(' · '))
        .join('\n');
  return sendCard(
    c,
    renderCard(<Materials {...view} />),
    [
      [
        ['状态', '/农场素材'],
        ['检查', '/农场检查素材' + suffix],
        ['缺图', '/农场缺失素材']
      ],
      [
        ['安装', '/农场安装素材' + suffix],
        ['更新', '/农场更新素材' + suffix],
        ['修复', '/农场修复素材' + suffix]
      ],
      [
        ['作物道具', '/农场素材 作物道具'],
        ['超变', '/农场素材 超变'],
        ['背景', '/农场素材 背景']
      ],
      [
        ['生长阶段', '/农场素材 生长阶段'],
        ['皮肤', '/农场素材 皮肤'],
        ['旧图', '/农场素材 旧图']
      ],
      [['帮助', '/农场帮助']]
    ],
    '农场素材 · ' + view.title + '\n' + text,
    undefined,
    caption
  );
}

export async function showOverview(c: Context, uid: string, account: Account, notice = '', active: () => boolean | Promise<boolean> = () => true) {
  const ref = accountRef(uid, account.id);
  const data = await getOverviewData(account).catch(() => null);
  if (!(await active())) return;
  if (!data)
    return feedback(
      c,
      [notice, '暂时无法读取农场数据，请稍后刷新。'].filter(Boolean).join('\n'),
      ['刷新', '/农场概览 ' + ref],
      '账号',
      '登录'
    );
  const text =
    account.name +
    ' · Lv.' +
    data.account.level +
    ' ' +
    (data.account.connected ? '在线' : '离线') +
    '\n金币 ' +
    data.assets.gold +
    '　点券 ' +
    data.assets.coupon +
    '　钻石 ' +
    data.assets.diamond +
    '　金豆豆 ' +
    data.assets.goldBean +
    '\n今日操作 ' +
    data.todayTotal;
  const actions = farmButtons('overview', ref, 1, 1, !data.account.connected);
  if (
    !data.account.connected &&
    account.platform !== 'wx' &&
    c.e.current.name === 'private.message.create' &&
    /^\d{5,12}$/.test(account.uin || '')
  ) {
    actions[2].unshift(['续码', '/农场登录 续码 ' + account.uin]);
  }
  const caption = notice
    ? notice + (data.account.connected ? '，已启动自动经营。' : '，已提交启动请求，请稍后刷新确认。')
    : data.account.connected
      ? ''
      : c.e.current.name === 'message.create'
        ? '请私聊机器人重新登录，恢复自动经营。'
        : actions[2].some(([label]) => label === '续码')
          ? '请尝试续码或重新扫码登录。'
          : '请重新扫码登录。';
  return sendCard(c, renderCard(<Overview data={data} />), actions, text, active, caption);
}

export function showAccountDetail(c: Context, selected: Account, index: number, defaultId: string, ref: string) {
  return sendCard(
    c,
    renderCard(<AccountDetail a={selected} index={index} defaultId={defaultId} />),
    [
      [
        ['返回概览', '/农场概览 ' + ref],
        ['账号列表', '/农场账号']
      ],
      [['设为默认', '/农场账号 默认 ' + ref]],
      [
        ['解绑', '/农场账号 解绑 ' + ref],
        ['删除', '/农场账号 删除 ' + ref]
      ]
    ],
    '账号管理 · ' +
      selected.name +
      ' (#' +
      selected.id +
      ') · ' +
      (selected.running ? '运行中' : '未运行') +
      (String(selected.id) === defaultId ? ' · 默认' : '')
  );
}
