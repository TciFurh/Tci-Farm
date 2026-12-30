import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { lstat, mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { builtin, previews, activeFile, bundleName, catalog, directory, header, installed, labels, validBundle, type Key } from './catalog';
import { root } from '../../app/config';

async function ownership(key: Key) {
  const path = activeFile(key);
  const info = await lstat(path).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (!info) return previews[key] ? '内置' : '未安装';
  if (!info.isFile()) throw Error('目标不是受管文件');
  const fd = await open(path, 'r');
  try {
    const buf = Buffer.alloc(header(key).length);
    await fd.read(buf, 0, buf.length, 0);
    const version = buf.toString().split(' ')[2]?.trim();
    if (!/^[a-f0-9]{64}$/.test(version) || !buf.equals(header(key, version))) throw Error('拒绝操作非受管文件');
    return version === catalog[key].version ? (installed(key) ? '已安装' : '损坏') : '可更新';
  } finally {
    await fd.close();
  }
}
export function describePack(key: Key, state: string, detail = '') {
  const pack = catalog[key];
  const count = pack.blobs.reduce((n, b) => n + b.ids.length, 0);
  return {
    key,
    name: labels[key],
    state,
    detail,
    count,
    images: pack.blobs.length,
    version: pack.version.slice(0, 8),
    size: (pack.size / 1048576).toFixed(2)
  };
}
export async function status(key: Key, detail = '') {
  return describePack(key, await ownership(key), detail);
}
const library = process.env.TCI_FARM_ASSET_ROOT || join(root, '../Tci-Farm-assets');
async function fromLibrary(key: Key) {
  const pack = catalog[key],
    parts: Buffer[] = [];
  for (const blob of pack.blobs) {
    const file = join(library, pack.dir, blob.ids[0] + '.png');
    const info = await lstat(file);
    if (!info.isFile() || info.size !== blob.size) throw Error('原图不匹配');
    parts.push(await readFile(file));
  }
  return Buffer.concat(parts);
}
async function remote(url: URL, key: Key) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  const size = catalog[key].size;
  if (!res.ok || !res.body || Number(res.headers.get('content-length')) > size) {
    await res.body?.cancel();
    throw Error('下载失败');
  }
  const parts: Buffer[] = [];
  let received = 0;
  for await (const chunk of res.body) {
    received += chunk.length;
    if (received > size) throw Error('超出大小限制');
    parts.push(Buffer.from(chunk));
  }
  return Buffer.concat(parts);
}
async function source(key: Key) {
  const name = bundleName(key);
  const path = join(directory, 'bundles', name);
  const stat = await lstat(path).catch(() => null);
  if (stat?.isFile() && stat.size === catalog[key].size) {
    const bytes = await readFile(path);
    if (validBundle(key, bytes)) return { bytes, origin: '离线包' };
  }
  for (const base of (process.env.TCI_FARM_MIRRORS || '').split(',').slice(0, 3)) {
    if (!base.trim()) continue;
    try {
      const url = new URL(name, base.trim().replace(/\/?$/, '/'));
      if (url.protocol !== 'https:') continue;
      const bytes = await remote(url, key);
      if (validBundle(key, bytes)) return { bytes, origin: '镜像' };
    } catch {
      /* 继续尝试其他来源 */
    }
  }
  const bytes = await fromLibrary(key).catch(() => null);
  if (bytes && validBundle(key, bytes)) return { bytes, origin: '独立图库' };
  throw Error('找不到校验通过的原图，请配置素材库、离线包或镜像');
}
const busy = new Set<Key>();
export async function manage(key: Key, op: '安装' | '更新' | '修复' | '卸载' | '检查') {
  if (busy.has(key)) throw Error('正在处理，请稍后再试');
  busy.add(key);
  try {
    const state = await ownership(key);
    const absent = state === '内置' || state === '未安装';
    if (op === '检查') {
      if (!absent) return state === '已安装' ? '高清包校验通过' : '高清包' + state + '，请修复';
      if (!previews[key]) return '可选包未安装';
      const bad = Object.keys(previews[key]).filter((id) => !builtin(key, id)).length;
      return bad ? '预览图异常 ' + bad + ' 项' : '预览图校验通过';
    }
    if (op === '卸载') {
      if (absent) return '未安装高清包';
      await unlink(activeFile(key));
      installed(key);
      return previews[key] ? '已切换至预览图' : '已卸载';
    }
    if (op === '更新' && absent) return '未安装，已跳过';
    if (state === '已安装' && op !== '修复') return '已是当前版本';
    const { bytes, origin } = await source(key);
    await mkdir(directory, { recursive: true });
    const tmp = join(directory, '.install-' + randomUUID());
    const output = Buffer.concat([header(key), bytes]);
    await writeFile(tmp, output, { flag: 'wx' }).catch(async (err) => {
      if (err.code !== 'EEXIST') await unlink(tmp).catch(() => {});
      throw err;
    });
    try {
      if (!(await readFile(tmp)).equals(output)) throw Error('写入校验失败');
      await rename(tmp, activeFile(key));
    } finally {
      await unlink(tmp).catch(() => {});
    }
    return op + '完成 · 来源：' + origin;
  } finally {
    busy.delete(key);
  }
}
