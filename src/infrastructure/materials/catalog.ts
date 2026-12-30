import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { root, dataRoot } from '../../app/config';

export const labels = { items: '作物道具', mutant: '超变', scene: '背景', plants: '生长阶段', skins: '皮肤', legacy: '旧图' };
export type Key = keyof typeof labels;
export const keys = Object.keys(labels) as Key[];
type BlobEntry = { hash: string; size: number; ids: string[] };
type Pack = { aliases?: Record<string, [Key, string]>; dir: string; version: string; digest: string; size: number; blobs: BlobEntry[] };
export const catalog: Record<Key, Pack> = JSON.parse(readFileSync(join(root, 'resources/materials.json'), 'utf8'));
export const previews: Partial<Record<Key, Record<string, { hash: string; size: number }>>> = JSON.parse(
  readFileSync(join(root, 'resources/previews.json'), 'utf8')
);
export const directory = join(dataRoot, 'materials');
export const activeFile = (key: Key) => join(directory, key + '.pack');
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

// File metadata invalidates the cache on replacement, including installs from another process.
const verified = new Map<string, { stamp: string; valid: boolean }>();
const loaded = new Map<Key, { stamp: string; bytes: Buffer }>();
function stamp(file: string, size: number, base: string) {
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size !== size || !realpathSync(file).startsWith(realpathSync(base) + sep)) return '';
  return [stat.ino, stat.ctimeMs, stat.mtimeMs].join(':');
}
export function builtin(key: Key, id: string) {
  const blob = previews[key]?.[id];
  if (!blob || !/^(?:\d+|valley)$/.test(id)) return '';

  const base = join(root, catalog[key].dir),
    file = join(base, id + '.png');
  try {
    const token = stamp(file, blob.size, base);
    if (!token) return '';
    if (verified.get(file)?.stamp !== token) verified.set(file, { stamp: token, valid: sha(readFileSync(file)) === blob.hash });
    return verified.get(file)?.valid ? file : '';
  } catch {
    return '';
  }
}
export function validBundle(key: Key, bytes: Buffer) {
  const pack = catalog[key];
  return bytes.length === pack.size && sha(bytes) === pack.digest;
}
export function installed(key: Key) {
  const file = activeFile(key),
    tag = header(key);
  try {
    const token = stamp(file, catalog[key].size + tag.length, directory);
    if (token) {
      const cached = loaded.get(key);
      if (cached?.stamp === token) return cached.bytes;
      const data = readFileSync(file);
      const bytes = data.subarray(tag.length);
      if (data.subarray(0, tag.length).equals(tag) && validBundle(key, bytes)) {
        loaded.set(key, { stamp: token, bytes });
        return bytes;
      }
    }
  } catch {
    /* 缺少可选包时沿用内置图片 */
  }
  loaded.delete(key);
}
export function material(key: Key, value: unknown): string {
  const id = String(value);
  if (key === 'legacy' && Object.hasOwn(catalog.legacy.aliases, id)) {
    const [pack, target] = catalog.legacy.aliases[id];
    return material(pack, target);
  }
  const blob = index.get(key + ':' + id);
  if (!blob) return miss(labels[key] + ':' + (/^\d{1,16}$/.test(id) ? id : '未知'));
  const bytes = installed(key);
  if (bytes) return 'data:image/png;base64,' + bytes.subarray(blob.offset, blob.offset + blob.size).toString('base64');
  for (const alias of blob.ids) {
    const file = builtin(key, alias);
    if (file) return file;
  }
  return miss(labels[key] + ':' + id);
}
