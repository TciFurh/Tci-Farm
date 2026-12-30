import { accountRef } from '../../account/service';
import type { Account } from '../../../infrastructure/engine/client';
export type Action = readonly [label: string, command: string];
export type Rows = Action[][];
export const pages = {
  overview: ['概览', '/农场概览'],
  farm: ['农田', '/我的农场'],
  bag: ['背包', '/农场背包'],
  settings: ['设置', '/农场设置']
} as const;
export type Page = keyof typeof pages;
const help: Action = ['帮助', '/农场帮助'],
  login: Action = ['登录', '/农场登录'],
  account: Action = ['账号', '/农场账号'];
export function guideButtons(kind: 'help' | 'login', master = false): Rows {
  return kind === 'help'
    ? [
        [pages.overview, pages.farm, pages.bag],
        [pages.settings, account, login],
        ...(master ? [[['素材管理', '/农场素材'] as Action]] : [])
      ]
    : [
        [
          ['QQ扫码', '/农场登录 QQ'],
          ['微信扫码', '/农场登录 微信']
        ],
        [['续码', '/农场登录 续码'], account, help]
      ];
}
function pager(base: string, page: number, count: number): Action[] {
  const row: Action[] = [];
  if (page > 1) row.push(['上一页', base + ' 第' + (page - 1) + '页']);
  if (page < count) row.push(['下一页', base + ' 第' + (page + 1) + '页']);
  return row;
}
export function farmButtons(key: Page, ref: string, page = 1, count = 1, offline = false): Rows {
  const base = pages[key][1] + ' ' + ref;
  const refresh: Action = ['刷新', base + (page > 1 ? ' 第' + page + '页' : '')];
  const links = Object.entries(pages)
    .filter(([k]) => k !== key)
    .map(([, [name, command]]) => [name, command + ' ' + ref] as const);
  const rows: Rows = [[refresh, ...pager(base, page, count)], links, offline ? [login, account, help] : [account, help]];
  if (key === 'overview')
    rows.push([
      ['设为默认', '/农场账号 默认 ' + ref],
      ['解绑', '/农场账号 解绑 ' + ref],
      ['删除', '/农场账号 删除 ' + ref]
    ]);
  return rows;
}
export function landButtons(ref: string, filters: Record<string, unknown[]>, selected: string): Rows {
  const [, links, nav] = farmButtons('farm', ref);
  const base = pages.farm[1] + ' ' + ref;
  const choices: Action[] = selected ? [['全部', base]] : [];
  for (const [label, plots] of Object.entries(filters)) {
    if (plots.length && label !== selected) choices.push([label, base + ' ' + label]);
  }
  return [[['刷新', selected ? base + ' ' + selected : base], ...choices], links, nav];
}
export function accountButtons(uid: string, mine: Account[], offset: number, page: number, count: number): Rows {
  const links = mine.map(
    (a, i) => [(a.running ? '在线' : '离线') + (offset + i + 1), pages.overview[1] + ' ' + accountRef(uid, a.id)] as const
  );
  return [links.slice(0, 2), links.slice(2, 4), links.slice(4), pager('/农场账号', page, count), [login, help]];
}
