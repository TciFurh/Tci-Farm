import { createHash } from 'node:crypto';
import { scope } from '../storage/files';
import packs from '../../../resources/materials.json' with { type: 'json' };
import manifest from '../../../resources/previews.json' with { type: 'json' };
import images from 'virtual:tci-farm-previews';

export const labels = { items: '作物道具', mutant: '超变', scene: '背景', plants: '生长阶段', skins: '皮肤', legacy: '旧图' };
export type Key = keyof typeof labels;
export const keys = Object.keys(labels) as Key[];
type BlobEntry = { hash: string; size: number; ids: string[] };
type Pack = { aliases?: Record<string, [Key, string]>; dir: string; version: string; digest: string; size: number; blobs: BlobEntry[] };
export const catalog = packs as unknown as Record<Key, Pack>;
export const previews: Partial<Record<Key, Record<string, { hash: string; size: number }>>> = manifest;
export const directory = scope + 'materials';
export const activeFile = (key: Key) => directory + '/' + key + '.pack';
export const bundleName = (key: Key) => key + '-' + catalog[key].version + '.pack';
export const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export const header = (key: Key, version = catalog[key].version) => Buffer.from('TCI-FARM/1 ' + key + ' ' + version + '\n');
const index = new Map<string, BlobEntry & { offset: number }>();
for (const key of keys) {
  const pack = catalog[key];
  let offset = 0;
  for (const blob of pack.blobs) {
    const entry = { ...blob, offset };
    for (const id of blob.ids) index.set(key + ':' + id, entry);
    offset += blob.size;
  }
  if (offset !== pack.size || sha(JSON.stringify(pack.blobs)) !== pack.version) throw Error('农场素材清单损坏：' + key);
}

const misses = new Map<string, number>();
export function missingReport() {
  return Array.from(misses, ([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
}
function miss(id: string) {
  if (misses.size < 128 || misses.has(id)) misses.set(id, (misses.get(id) || 0) + 1);
  return '';
}

// 面板和 React 渲染同步读取已校验的内存快照，异步加载在渲染前完成。
export const loaded = new Map<Key, { target: string; stamp: string; bytes: Buffer }>();
export function builtin(key: Key, id: string) {
  const blob = previews[key]?.[id];
  if (!blob || !/^(?:\d+|valley)$/.test(id)) return '';

  return images[blob.hash] || '';
}
export function validBundle(key: Key, bytes: Buffer) {
  const pack = catalog[key];
  return bytes.length === pack.size && sha(bytes) === pack.digest;
}
export function material(key: Key, value: unknown): string {
  const id = String(value);
  if (key === 'legacy' && Object.hasOwn(catalog.legacy.aliases, id)) {
    const [pack, target] = catalog.legacy.aliases[id];
    return material(pack, target);
  }
  const blob = index.get(key + ':' + id);
  if (!blob) return miss(labels[key] + ':' + (/^\d{1,16}$/.test(id) ? id : '未知'));
  const bytes = loaded.get(key)?.bytes;
  if (bytes) return 'data:image/png;base64,' + bytes.subarray(blob.offset, blob.offset + blob.size).toString('base64');
  for (const alias of blob.ids) {
    const file = builtin(key, alias);
    if (file) return file;
  }
  return miss(labels[key] + ':' + id);
}
