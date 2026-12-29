import type { Settings, Account } from '@src/infrastructure/engine/client';
/**
 * 设置模型：农场自动化、施肥与购买、种植策略、巡查时间。
 * 数据来自内置引擎（settings.get / settings.save），改完直接生效。
 */

export const FERT_OPTIONS = [
  { label: '普通 + 有机', value: 'both' },
  { label: '普通 + 快成熟有机', value: 'smart' },
  { label: '仅普通化肥', value: 'normal' },
  { label: '仅有机化肥', value: 'organic' },
  { label: '不施肥', value: 'none' }
];

export const STRATEGY_OPTIONS = [
  { label: '最高等级作物', value: 'level' },
  { label: '最大经验/时', value: 'max_exp' },
  { label: '最大普通肥经验/时', value: 'max_fert_exp' },
  { label: '最大净利润/时', value: 'max_profit' },
  { label: '最大普通肥净利润/时', value: 'max_fert_profit' },
  { label: '优先种植种子', value: 'preferred' },
  { label: '背包种子优先', value: 'bag_priority' }
];

export const LAND_TYPES = [
  { label: '蓝晶', value: 'blue-crystal' },
  { label: '紫金', value: 'purple-gold' },
  { label: '金', value: 'gold' },
  { label: '黑', value: 'black' },
  { label: '红', value: 'red' },
  { label: '普通', value: 'normal' }
];

export const landLabel = (v) => (LAND_TYPES.find((t) => t.value === v) || {}).label || v;
export const optionLabel = (options, v) => (options.find((o) => o.value === v) || {}).label || String(v ?? '—');

interface Setting {
  no: number;
  g: string;
  name: string;
  type: 'bool' | 'reverse_bool' | 'num' | 'enum' | 'landTypes';
  alias?: string[];
  hint?: string;
  unit?: string;
  min?: number;
  max?: number;
  options?: { label: string; value: string }[];
  get: (state: Settings) => unknown;
  patch: (value: unknown) => Settings;
}
const B = (no, g, name, key, extra = {}): Setting => ({
  no,
  g,
  name,
  type: 'bool',
  get: (s) => s.automation?.[key],
  patch: (v) => ({ automation: { [key]: v } }),
  ...extra
});

const N = (no, g, name, key, min, max, unit, extra = {}): Setting => ({
  no,
  g,
  name,
  type: 'num',
  min,
  max,
  unit,
  get: (s) =>
    key.startsWith('automation.') ? s.automation?.[key.slice(11)] : key.startsWith('intervals.') ? s.intervals?.[key.slice(10)] : s[key],
  patch: (v) =>
    key.startsWith('automation.')
      ? { automation: { [key.slice(11)]: v } }
      : key.startsWith('intervals.')
        ? { intervals: { [key.slice(10)]: v } }
        : { [key]: v },
  ...extra
});

/** 25 项设置 */
export const SETTINGS: Setting[] = [
  // ---------- 自动化 ----------
  B(1, '自动化', '自动种植收获', 'farm', { alias: ['种植收获'] }),
  {
    no: 2,
    g: '自动化',
    name: '自动务农',
    type: 'reverse_bool',
    alias: ['一键务农', '务农'],
    hint: '巡田时自动除草/除虫/浇水',
    get: (s) => (s.automation?.skip_own_weed_bug === undefined ? true : !s.automation.skip_own_weed_bug),
    patch: (v) => ({ automation: { skip_own_weed_bug: !v } })
  },
  B(3, '自动化', '自动收获天工作物', 'farm_harvest_tiangong', { alias: ['收获天工'] }),
  B(4, '自动化', '推送触发巡田', 'farm_push', { alias: ['推送巡田'] }),
  B(5, '自动化', '自动卖果实', 'sell', { alias: ['卖果实'], hint: '收获/偷取后自动出售果实' }),
  B(6, '自动化', '自动做任务', 'task', { alias: ['做任务'] }),
  B(7, '自动化', '自动升级土地', 'land_upgrade', { alias: ['升级土地'] }),
  B(8, '自动化', '自动喂狗', 'dog_auto_feed', { alias: ['喂狗'] }),

  // ---------- 施肥 ----------
  {
    no: 9,
    g: '施肥',
    name: '施肥策略',
    type: 'enum',
    options: FERT_OPTIONS,
    get: (s) => s.automation?.fertilizer,
    patch: (v) => ({ automation: { fertilizer: v } })
  },
  {
    no: 10,
    g: '施肥',
    name: '施肥范围',
    type: 'landTypes',
    hint: '仅对选中土地类型的地块施肥',
    get: (s) => s.automation?.fertilizer_land_types,
    patch: (v) => ({ automation: { fertilizer_land_types: v } })
  },
  N(11, '施肥', '快成熟秒数', 'automation.fertilizer_smart_seconds', 30, 3600, '秒', { hint: '距成熟 ≤ 此秒数时施有机肥（smart 策略用）' }),
  B(12, '施肥', '多季补肥', 'fertilizer_multi_season', { alias: ['补肥'] }),
  B(13, '施肥', '自动填充化肥', 'fertilizer_gift', { hint: '开礼包等方式补进化肥' }),

  // ---------- 施肥购买 ----------
  B(14, '施肥购买', '自动购买有机化肥', 'fertilizer_buy_organic', { alias: ['买有机'] }),
  N(15, '施肥购买', '有机购买数量', 'fertilizerBuyOrganicCount', 1, 10000, '个'),
  N(16, '施肥购买', '有机触发阈值', 'fertilizerBuyOrganicThresholdHours', 1, 990, '小时'),
  B(17, '施肥购买', '自动购买无机化肥', 'fertilizer_buy_normal', { alias: ['买无机'] }),
  N(18, '施肥购买', '无机购买数量', 'fertilizerBuyNormalCount', 1, 10000, '个'),
  N(19, '施肥购买', '无机触发阈值', 'fertilizerBuyNormalThresholdHours', 1, 990, '小时'),
  N(20, '施肥购买', '检测间隔', 'fertilizerBuyCheckIntervalMinutes', 1, 1440, '分钟'),

  // ---------- 种植策略 ----------
  {
    no: 21,
    g: '种植策略',
    name: '种植策略',
    type: 'enum',
    options: STRATEGY_OPTIONS,
    get: (s) => s.plantingStrategy ?? s.strategy,
    patch: (v) => ({ plantingStrategy: v })
  },
  { no: 22, g: '种植策略', name: '种植顺序随机', type: 'bool', get: (s) => s.plantOrderRandom, patch: (v) => ({ plantOrderRandom: v }) },
  N(23, '种植策略', '种植延迟', 'plantDelaySeconds', 0, 60, '秒'),

  // ---------- 巡查时间 ----------
  N(24, '巡查时间', '农场巡查最小', 'intervals.farmMin', 1, 360, '分钟', { alias: ['巡查最小'] }),
  N(25, '巡查时间', '农场巡查最大', 'intervals.farmMax', 1, 360, '分钟', { alias: ['巡查最大'] })
];

export function findSetting(nameOrNo) {
  const q = String(nameOrNo ?? '').trim();
  if (!q) return null;
  if (/^\d+$/.test(q)) return SETTINGS.find((s) => s.no === Number(q)) || null;
  return (
    SETTINGS.find((s) => s.name === q) ||
    SETTINGS.find((s) => (s.alias || []).includes(q)) ||
    SETTINGS.find((s) => s.name.includes(q) || q.includes(s.name)) ||
    null
  );
}

export function formatValue(item: Setting, s: Settings) {
  if (!s) return '—';
  const v = item.get(s);
  switch (item.type) {
    case 'bool':
    case 'reverse_bool':
      return v ? '开' : '关';
    case 'enum':
      return optionLabel(item.options, v);
    case 'num':
      return `${Number(v) || 0} ${item.unit || ''}`.trim();
    case 'landTypes':
      return (Array.isArray(v) ? v : []).map(landLabel).join('/') || '全部';
    default:
      return String(v ?? '—');
  }
}

function parseLandTypes(v) {
  const t = String(v || '').trim();
  if (/^(全部|all)$/i.test(t)) return LAND_TYPES.map((x) => x.value);
  const tokens = t.split(/[、,，/\s]+/).filter(Boolean);
  if (!tokens.length) throw new Error('格式：蓝晶,紫金,金,黑,红,普通（或 全部）');
  const out = [];
  for (const tk of tokens) {
    const hit = LAND_TYPES.find((x) => x.label === tk || x.value === tk || x.label.startsWith(tk) || tk.startsWith(x.label));
    if (!hit) throw new Error(`未知土地类型「${tk}」，可选：${LAND_TYPES.map((x) => x.label).join('/')}`);
    if (!out.includes(hit.value)) out.push(hit.value);
  }
  return out;
}

export function parseSetting(item: Setting, cur: Settings, valueStr: string) {
  const v = String(valueStr ?? '').trim();
  let value;

  if (item.type === 'bool' || item.type === 'reverse_bool') {
    if (/^(开|on|true|1|启用)$/i.test(v)) value = true;
    else if (/^(关|off|false|0|停用)$/i.test(v)) value = false;
    else throw new Error(`「${item.name}」只能填 开 / 关`);
  } else if (item.type === 'num') {
    const n = Number(v);
    if (!Number.isFinite(n) || n < item.min || n > item.max) throw new Error(`「${item.name}」要在 ${item.min}~${item.max} 之间`);
    value = Math.trunc(n);
  } else if (item.type === 'enum') {
    const hit =
      item.options.find((o) => o.label === v) ||
      item.options.find((o) => o.value === v) ||
      item.options.find((o) => o.label.includes(v) || v.includes(o.label));
    if (!hit) throw new Error(`「${item.name}」可选：${item.options.map((o) => o.label).join(' / ')}`);
    value = hit.value;
  } else if (item.type === 'landTypes') {
    value = parseLandTypes(v);
  } else {
    throw new Error('该设置项暂不支持修改');
  }

  // 引擎要求巡查最小 ≤ 最大，否则会自动对调，提前拦住避免和回执不一致
  if (item.no === 24 || item.no === 25) {
    const min = Number(cur.intervals?.farmMin) || 0;
    const max = Number(cur.intervals?.farmMax) || 0;
    if (item.no === 24 && value > max)
      throw new Error(`「农场巡查最小」不能大于最大巡查（当前 ${max} 分钟），请先调大：/农场设置 25 ${value}`);
    if (item.no === 25 && value < min)
      throw new Error(`「农场巡查最大」不能小于最小巡查（当前 ${min} 分钟），请先调小：/农场设置 24 ${value}`);
  }

  return value;
}
/**
 * /农场设置                 → 默认账号设置图
 * /农场设置 2               → 第 2 个绑定账号设置图
 * /农场设置 5 关             → 默认账号第 5 项
 * /农场设置 施肥策略 不施肥    → 默认账号按名称
 * /农场设置 2 5 关           → 第 2 个账号第 5 项
 * /农场设置 2 施肥策略 不施肥  → 第 2 个账号按名称
 */
export function resolveTarget(mine: Account[], defaultId: string, tokens: string[]) {
  const fallback = mine.find((a) => String(a.id) === String(defaultId)) || mine[0];
  const isSettingRef = (token) => !!findSetting(token);

  // 只有账号序号：切换到对应农场的设置图
  if (tokens.length === 1 && /^\d{1,2}$/.test(tokens[0])) {
    const idx = Number(tokens[0]) - 1;
    if (!mine[idx]) throw new Error(`你只绑定了 ${mine.length} 个农场，没有第 ${tokens[0]} 个`);
    return { account: mine[idx], rest: '' };
  }

  // 3 段及以上，首段是账号序号且第二段是合法设置项：2 5 关 / 2 施肥策略 不施肥
  if (tokens.length >= 3 && /^\d+$/.test(tokens[0]) && isSettingRef(tokens[1])) {
    const account = mine[Number(tokens[0]) - 1];
    if (!account) throw new Error(`你只绑定了 ${mine.length} 个农场，没有第 ${tokens[0]} 个`);
    return { account, rest: tokens.slice(1).join(' ') };
  }

  // 其它情况都按默认账号解析：5 关 / 24 45 / 施肥策略 不施肥 / 施肥范围 蓝晶 金
  return { account: fallback, rest: tokens.join(' ') };
}
