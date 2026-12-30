import { categories, choices } from './command';
import type { Rows, Action } from '../farm/presentation/buttons';
import type { settings } from '../farm/presentation/panels';
const short: Record<number, string> = {
  1: '种收',
  2: '务农',
  3: '天工',
  4: '巡田',
  5: '卖果',
  6: '任务',
  7: '升地',
  8: '喂狗',
  12: '补肥',
  13: '填充',
  14: '购有机',
  17: '购无机',
  22: '随机'
};
export function settingButtons(ref: string, panel: ReturnType<typeof settings>, group: string, choice: number): Rows {
  const base = '/农场设置 ' + ref;
  const category = (g: string): Action => [g, base + ' 分类 ' + g];
  const all: Action = ['全部设置', base];
  if (!group)
    return [
      categories.slice(0, 2).map(category),
      categories.slice(2, 4).map(category),
      categories.slice(4).map(category),
      [
        ['刷新', base],
        ['概览', '/农场概览 ' + ref],
        ['账号', '/农场账号'],
        ['帮助', '/农场帮助']
      ]
    ];
  const actions: Action[] = [];
  if (choice) {
    choices(choice).forEach((label, i) => actions.push(['选项' + (i + 1), base + ' ' + choice + ' ' + label]));
  } else {
    for (const item of panel.groups[0].items) {
      if (item.isBool) {
        const next = item.on ? '关' : '开';
        actions.push([next + short[item.no], base + ' ' + item.no + ' ' + next]);
      } else if (choices(item.no).length) actions.push([item.name, base + ' 选择 ' + item.no]);
    }
  }
  const rows: Rows = [];
  for (let i = 0; i < actions.length; i += 2) rows.push(actions.slice(i, i + 2));
  rows.push([choice ? ['返回', category(group)[1]] : ['刷新', category(group)[1]], all]);
  return rows;
}
