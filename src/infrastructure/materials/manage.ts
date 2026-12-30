import { randomUUID } from 'node:crypto';
import {
  builtin,
  previews,
  activeFile,
  bundleName,
  catalog,
  directory,
  header,
  loaded,
  keys,
  labels,
  validBundle,
  type Key
} from './catalog';
import { openFiles, type Store } from '../storage/files';
import { libraryImage, migratePack, oldBundle } from '../storage/legacy';

function versionOf(key: Key, data: Buffer) {
  const tag = data.subarray(0, header(key).length);
  const version = tag.toString().split(' ')[2]?.trim();
  return /^[a-f0-9]{64}$/.test(version) && tag.equals(header(key, version)) ? version : '';
}

async function replace(store: Store, key: Key, data: Buffer) {
  const temp = directory + '/.install-' + randomUUID();
  try {
    await store.writeFile(temp, data);
    if (!(await store.readFile(temp)).equals(data)) throw Error('写入校验失败');
    await store.rename(temp, activeFile(key));
  } finally {
    await store.unlink(temp).catch(() => {});
  }
}

type Files = ReturnType<typeof openFiles>;
async function inspect(key: Key, files: Files) {
  try {
    return await readSnapshot(key, files);
  } catch (err) {
    loaded.delete(key);
    throw err;
  }
}

async function readSnapshot(key: Key, { store, target }: Files) {
  const file = activeFile(key);
  let current = await store.exists(file);
  await migratePack(key, async (data) => {
    if (!versionOf(key, data)) return false;
    if (!current) {
      await replace(store, key, data);
      current = true;
    }
    return true;
  });
  if (!current) {
    loaded.delete(key);
    return previews[key] ? '内置' : '未安装';
  }
  const stat = await store.stat(file);
  if (!stat.isFile() || stat.size > 64 * 1024 * 1024) throw Error('拒绝操作非受管文件');
  const stamp = [stat.ino, stat.size, stat.ctimeMs, stat.mtimeMs].join(':');
  const cached = loaded.get(key);
  if (cached?.target === target && cached.stamp === stamp) return '已安装';
  loaded.delete(key);
  const data = await store.readFile(file);
  const version = versionOf(key, data);
  if (!version) throw Error('拒绝操作非受管文件');
  if (version !== catalog[key].version) return '可更新';
  const bytes = data.subarray(header(key).length);
  if (!validBundle(key, bytes)) return '损坏';
  loaded.set(key, { target, stamp, bytes });
  return '已安装';
}

const lock = Symbol.for('tci-farm.materials.v1');
const busy: Map<string, Promise<unknown>> = (globalThis[lock] ??= new Map());
async function exclusive<T>(files: Files, operation: (files: Files) => Promise<T>, wait = false): Promise<T> {
  while (busy.has(files.target)) {
    if (!wait) throw Error('正在处理，请稍后再试');
    await busy.get(files.target).catch(() => {});
  }
  const task = operation(files);
  busy.set(files.target, task);
  try {
    return await task;
  } finally {
    busy.delete(files.target);
  }
}

export async function refreshMaterials() {
  await Promise.all(
    keys.map(async (key) => {
      // 下载期间继续使用上一个完整快照，不阻塞普通卡片。
      try {
        const files = openFiles(activeFile(key));
        if (busy.has(files.target)) return;
        await exclusive(files, (entry) => inspect(key, entry));
      } catch {
        loaded.delete(key);
      }
    })
  );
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
  return describePack(key, await exclusive(openFiles(activeFile(key)), (files) => inspect(key, files), true), detail);
}
async function fromLibrary(key: Key) {
  const pack = catalog[key],
    parts: Buffer[] = [];
  for (const blob of pack.blobs) parts.push(await libraryImage(pack.dir, blob.ids[0], blob.size));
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
async function source(key: Key, store: Store) {
  const name = bundleName(key);
  const path = directory + '/bundles/' + name;
  const size = catalog[key].size;
  if ((await store.exists(path)) && (await store.stat(path)).size === size) {
    const bytes = await store.readFile(path);
    if (validBundle(key, bytes)) return { bytes, origin: '离线包' };
  }
  const legacy = await oldBundle(name, size);
  if (legacy && validBundle(key, legacy)) return { bytes: legacy, origin: '离线包' };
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
export async function manage(key: Key, op: '安装' | '更新' | '修复' | '卸载' | '检查') {
  return exclusive(openFiles(activeFile(key)), async (files) => {
    const { store } = files;
    const state = await inspect(key, files);
    const absent = state === '内置' || state === '未安装';
    if (op === '检查') {
      if (!absent) return state === '已安装' ? '高清包校验通过' : '高清包' + state + '，请修复';
      if (!previews[key]) return '可选包未安装';
      const bad = Object.keys(previews[key]).filter((id) => !builtin(key, id)).length;
      return bad ? '预览图异常 ' + bad + ' 项' : '预览图校验通过';
    }
    if (op === '卸载') {
      if (absent) return '未安装高清包';
      await store.unlink(activeFile(key));
      loaded.delete(key);
      return previews[key] ? '已切换至预览图' : '已卸载';
    }
    if (op === '更新' && absent) return '未安装，已跳过';
    if (state === '已安装' && op !== '修复') return '已是当前版本';
    const { bytes, origin } = await source(key, store);
    await replace(store, key, Buffer.concat([header(key), bytes]));
    await inspect(key, files);
    return op + '完成 · 来源：' + origin;
  });
}
