import type { Account, Results } from '@src/infrastructure/engine/client';
import { img } from '@src/infrastructure/engine/assets';

import { SETTINGS, formatValue } from '@src/features/automation/settings';

const num = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(2).replace(/\.?0+$/, '') + '亿';
  if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1).replace(/\.0$/, '') + '万';
  return v.toLocaleString('en-US');
};

const rawNum = (n) => Number(n) || 0;

function fmtUptime(sec) {
  sec = Number(sec) || 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}小时${m}分` : `${m}分钟`;
}

function fmtLeft(sec) {
  sec = Number(sec) || 0;
  if (sec <= 0) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

function shortClock(sec) {
  const t = new Date(Date.now() + (Number(sec) || 0) * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(t.getMonth() + 1)}/${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`;
}

const ICON = {
  gold: '/game-config/seed_images_named/seed_images/1001.png',
  coupon: '/game-config/seed_images_named/seed_images/1002.png',
  diamond: '/game-config/seed_images_named/seed_images/1004.png',
  goldBean: '/game-config/seed_images_named/seed_images/1005.png',
  exp: '/game-config/seed_images_named/seed_images/1014.png'
};

// ============================ 概览 ============================

export function overview(account: Account, st: Results['data.status'], lands: Results['data.lands'], r: Results['game.levelProgress']) {
  const p = st?.status || {};
  const uptime = Number(st?.uptime) || 0;
  const expGain = Number(st?.sessionExpGained) || 0;
  const expPerHour = uptime > 5 ? Math.round((expGain / uptime) * 3600) : 0;

  const levelExp = { current: 0, needed: 0, pct: 0, leftHours: '' };
  if (r) {
    levelExp.current = r.current;
    levelExp.needed = r.needed;
    levelExp.pct = r.needed ? Math.round((r.current / r.needed) * 100) : 0;
    if (expPerHour > 0 && r.needed > r.current) {
      const hrs = (r.needed - r.current) / expPerHour;
      levelExp.leftHours = hrs >= 1 ? `${hrs.toFixed(1)} 小时` : `${Math.max(1, Math.round(hrs * 60))} 分钟`;
    }
  }
  const ops = st?.operations || {};
  const today = {
    harvest: rawNum(ops.harvest),
    farming: rawNum(ops.farming),
    plant: rawNum(ops.plant),
    fertilize: rawNum(ops.fertilize),
    task: rawNum(ops.taskClaim)
  };

  return {
    icons: Object.fromEntries(Object.entries(ICON).map(([k, v]) => [k, img(v)])),
    account: {
      name: account.name,
      uin: account.uin || account.wxid || '',
      platform: account.platform === 'wx' ? '微信' : 'QQ',
      avatar: img(p.avatarUrl || account.avatar),
      level: p.level ?? '—',
      connected: !!st?.connection?.connected,
      uptime: fmtUptime(uptime)
    },
    exp: {
      current: num(levelExp.current),
      needed: num(levelExp.needed),
      pct: levelExp.pct,
      perHour: num(expPerHour),
      leftHours: levelExp.leftHours || '—',
      planted: rawNum(lands?.summary?.growing)
    },
    assets: {
      gold: num(p.gold),
      coupon: num(p.coupon),
      diamond: num(p.diamond),
      goldBean: num(p.goldBean)
    },
    today,
    todayTotal: Object.values(today).reduce((a, b) => a + b, 0)
  };
}

// ============================ 我的农场 ============================

export function farm(account: Account, data: Results['data.lands']) {
  const lands = Array.isArray(data?.lands) ? data.lands : [];
  const s = data?.summary || {};
  const SOIL = { 0: '普通', 1: '普通', 2: '红土', 3: '黑土', 4: '金土', 5: '紫金', 6: '蓝晶' };
  const SOIL_CLASS = { 2: 'soil-red', 3: 'soil-black', 4: 'soil-gold', 5: 'soil-purple', 6: 'soil-blue' };

  const rows = lands.map((l, index) => {
    const needs: string[] = [];
    if (l.needWater) needs.push('water');
    if (l.needWeed) needs.push('weed');
    if (l.needBug) needs.push('bug');
    const total = Number(l.totalGrowTime) || 0;
    const left = Number(l.matureInSec) || 0;
    const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((1 - left / total) * 100))) : 0;
    const dead = l.status === 'dead' || l.phaseName === '枯死';
    const ripe = !l.locked && !dead && !!l.plantName && ((l.matureInSec != null && left <= 0) || l.phaseName === '成熟');
    const effects =
      Array.isArray(l.mutantEffects) && l.mutantEffects.length
        ? l.mutantEffects
        : Array.isArray(l.mutantConfigIds)
          ? l.mutantConfigIds.map((id) => ({ id }))
          : [];
    const mutants = effects
      .map((e) => ({ id: Number(e.id) || 0, name: String(e.name || '').trim() }))
      .filter((m) => m.id > 0)
      .map((m) => ({ ...m, img: img(`/game-config/seed_images_named/mutant/${m.id}.png`) }));

    return {
      id: l.id ?? index + 1,
      empty: !l.plantName,
      plant: l.plantName || '',
      img: l.seedImage ? img(l.seedImage) : '',
      season: (Number(l.totalSeason) || 1) > 1 && l.plantName ? `${Number(l.currentSeason) || 1}/${Number(l.totalSeason)}季` : '',
      tick: left > 0 ? fmtLeft(left) : '',
      matureAt: left > 0 && !ripe ? shortClock(left) : '',
      pct,
      ripe,
      dead,
      careText: needs.map((k) => ({ water: '缺水', weed: '有草', bug: '有虫' })[k]).join(' '),
      needs: l.locked || !l.plantName || dead ? [] : needs,
      soil: SOIL[Number(l.level) || 0] || '普通',
      soilClass: SOIL_CLASS[Number(l.level) || 0] || '',
      locked: !!l.locked,
      needLevel: Number(l.landInfo?.needLevel) || 0,
      upReady: !!l.couldUpgrade,
      mutants,
      displayPlant: String(l.plantName || '').replace(/^(黄金|白银|青铜|传说)[+·]\s*/, '')
    };
  });

  const open = rows.filter((l) => !l.locked);
  const planted = open.filter((l) => !l.empty);
  const growing = planted.filter((l) => !l.dead && !l.ripe);
  const need = (key: string) => planted.filter((l) => l.needs.includes(key)).length;
  return {
    account: { name: account.name, uin: account.uin || account.wxid || '', platform: account.platform === 'wx' ? '微信' : 'QQ' },
    summary: {
      total: lands.length,
      growing: s.growing ?? growing.length,
      ripe: s.harvestable ?? planted.filter((l) => l.ripe).length,
      empty: s.empty ?? open.length - planted.length,
      dead: s.dead ?? planted.filter((l) => l.dead).length,
      needWater: s.needWater ?? need('water'),
      needWeed: s.needWeed ?? need('weed'),
      needBug: s.needBug ?? need('bug')
    },
    filters: {
      可收获: planted.filter((l) => l.ripe),
      待照料: planted.filter((l) => l.needs.length > 0)
    },
    nextText: (() => {
      const alive = lands.filter((l) => !l.locked && l.plantName && l.status !== 'dead' && l.phaseName !== '枯死');
      if (planted.some((l) => l.ripe)) return '可收获';
      const soon = alive
        .map((l) => Number(l.matureInSec) || 0)
        .filter((s) => s > 0)
        .sort((a, b) => a - b)[0];
      return soon ? fmtLeft(soon) : '—';
    })(),
    mutTotal: rows.reduce((n, l) => n + l.mutants.length, 0),
    lands: rows
  };
}

// ============================ 背包 ============================

export function bag(account: Account, data: Results['data.bag']) {
  const CAT = { fruit: '果实', seed: '种子', item: '道具', tool: '道具', mutant: '超变' };
  const ORDER = ['fruit', 'seed', 'item', 'mutant', 'other'];

  const list = (data?.items || [])
    .map((i) => {
      const cat = !i.category || i.category === 'tool' ? 'item' : Object.hasOwn(CAT, i.category) ? i.category : 'other';
      const mutList = Array.isArray(i.mutantTypeNames) ? i.mutantTypeNames.filter(Boolean) : [];
      return {
        name:
          String(i.name || '')
            .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
            .trim() || `#${i.id}`,
        img: img(i.image),
        count: rawNum(i.count),
        cat,
        catLabel: CAT[cat] || '其他',
        locked: !!i.locked,
        mut: mutList.join(' + '),
        mutList
      };
    })
    .sort((a, b) => b.count - a.count);

  const groups = ORDER.map((cat) => {
    const items = list.filter((i) => i.cat === cat);
    return { cat, label: CAT[cat] || '其他', count: items.length, total: items.reduce((x, i) => x + i.count, 0), items };
  }).filter((g) => g.items.length);

  return {
    account: { name: account.name, uin: account.uin || account.wxid || '' },
    totalKinds: list.length,
    totalCount: list.reduce((x, i) => x + i.count, 0),
    groups
  };
}

// ============================ 设置 ============================

export function settings(account: Account, s: Results['settings.get']) {
  const groups = [];
  for (const item of SETTINGS) {
    let g = groups.find((x) => x.name === item.g);
    if (!g) groups.push((g = { name: item.g, items: [] }));
    const valueText = formatValue(item, s);
    g.items.push({
      no: item.no,
      name: item.name,
      hint: item.hint || '',
      valueText,
      type: item.type,
      isBool: item.type === 'bool' || item.type === 'reverse_bool',
      on: valueText === '开',
      off: valueText === '关'
    });
  }
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    account: { name: account.name, uin: account.uin || account.wxid || '', platform: account.platform === 'wx' ? '微信' : 'QQ' },
    time: `${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    total: SETTINGS.length,
    groups
  };
}
