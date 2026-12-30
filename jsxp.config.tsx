import { choices } from './src/features/automation/choices';
import React from 'react';
import { defineConfig } from 'jsxp';
import { Materials } from './src/img/views/Materials';
import { describePack } from './src/infrastructure/materials/manage';
import { Guide, Accounts } from './src/img/views/Guide';
import { Bag, Overview, Land, Settings } from './src/img/views/Farm';
import * as panel from './src/features/farm/presentation/panels';
const a = { id: '1', name: '青禾庄园', running: true, status: { level: 25, nickname: '小禾' }, uin: '100001', platform: 'qq' };
const crops = ['草莓', '白萝卜', '胡萝卜', '玉米', '土豆', '茄子', '番茄', '豌豆'];
const crop = (i: number) => '/game-config/seed_images_named/seed_images/' + (20001 + (i % 8)) + '.png';
const field = panel.farm(a, {
  summary: { growing: 16, harvestable: 6, empty: 1, needWater: 4, needWeed: 1, needBug: 1 },
  lands: Array.from({ length: 24 }, (_, i) => ({
    id: i + 1,
    plantName: i < 22 ? crops[i % 8] : '',
    seedImage: i < 22 ? crop(i) : '',
    level: 1 + (i % 6),
    matureInSec: i < 6 ? 0 : 30 * i,
    totalGrowTime: 800,
    needWater: i >= 6 && i < 10,
    needWeed: i === 10,
    needBug: i === 11,
    locked: i === 23,
    landInfo: { needLevel: 30 },
    couldUpgrade: i === 2,
    totalSeason: i === 8 ? 2 : 1,
    mutantEffects: i === 3 ? [{ id: 1, name: '超变' }] : []
  }))
});
const demo = panel.settings(a, {
  automation: { farm: true, sell: true, land_upgrade: true, task: true, fertilizer: 'both', fertilizer_smart_seconds: 90 },
  plantingStrategy: 'level',
  plantDelaySeconds: 2,
  intervals: { farmMin: 5, farmMax: 10 }
});
function category(name: string, sell = true) {
  const groups = demo.groups
    .filter((g) => g.name === name)
    .map((g) => ({
      ...g,
      items: g.items.map((item) => (item.no === 5 && !sell ? { ...item, on: false, off: true, valueText: '关' } : item))
    }));
  return { ...demo, groups };
}
export default defineConfig({
  routes: {
    '/owner': { component: <Guide kind="help" master /> },
    '/materials': {
      component: (
        <Materials
          title="素材包状态"
          packs={[describePack('items', '内置'), describePack('mutant', '已安装'), describePack('scene', '内置')]}
        />
      )
    },
    '/help': { component: <Guide kind="help" /> },
    '/login': { component: <Guide kind="login" /> },
    '/account': {
      component: (
        <Accounts
          mine={[a, { id: '2', name: '夏日农庄', platform: 'wx', status: { level: 12, nickname: '夏夏' } }]}
          defaultId="1"
          total={2}
          offset={0}
        />
      )
    },
    '/overview': {
      component: (
        <Overview
          data={panel.overview(
            a,
            {
              status: { gold: 123456, level: 25, diamond: 98, coupon: 360, goldBean: 35 },
              connection: { connected: true },
              uptime: 3600,
              sessionExpGained: 498,
              operations: { plant: 24, harvest: 16, farming: 8, fertilize: 12, taskClaim: 2 }
            },
            { summary: { growing: 16 } },
            { current: 450, needed: 600 }
          )}
        />
      )
    },
    '/land': { component: <Land data={field} /> },
    '/ripe': { component: <Land data={field} filter="可收获" /> },
    '/care': { component: <Land data={field} filter="待照料" /> },
    '/bag': {
      component: (
        <Bag
          data={panel.bag(a, {
            items: Array.from({ length: 12 }, (_, i) => ({
              category: i < 4 ? 'seed' : 'fruit',
              name: crops[i % 8] + (i < 4 ? '种子' : ''),
              count: i + 3,
              image: crop(i),
              locked: i === 4,
              mutantTypeNames: i === 6 ? ['超变'] : []
            }))
          })}
        />
      )
    },
    '/settings': { component: <Settings data={demo} /> },
    '/automation': { component: <Settings data={category('自动化')} group="自动化" /> },
    '/updated': { component: <Settings data={category('自动化', false)} group="自动化" notice="已更新 · 自动卖果实：关" changed={5} /> },
    '/intervals': { component: <Settings data={category('巡查时间')} group="巡查时间" /> },
    '/minimum': { component: <Settings data={category('巡查时间')} group="巡查时间" choice={24} options={choices(24, demo)} /> },
    '/maximum': { component: <Settings data={category('巡查时间')} group="巡查时间" choice={25} options={choices(25, demo)} /> },
    '/strategy': {
      component: <Settings data={category('种植策略')} group="种植策略" choice={21} options={choices(21, demo)} />
    }
  }
});
