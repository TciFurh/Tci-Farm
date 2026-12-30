import { createFileStore } from '@alemonjs/db';
import { getConfigValue } from 'alemonjs';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, lstat } from 'node:fs/promises';
import path from 'node:path';
import { dataRoot } from '@src/app/config';
import { call } from '../engine/client';

interface Bindings {
  users: Record<string, { accounts: string[]; default: string }>;
  pendingRemoval?: string;
}

const scope = process.env.TCI_FARM_DATA ? createHash('sha256').update(dataRoot).digest('hex').slice(0, 16) + '/' : '';
const file = scope + 'bindings.json';
const legacy = path.join(dataRoot, 'bindings.json');
type Store = ReturnType<typeof createFileStore>;

// 热重载期间两个模块可同时存在。按 FileStore 实际目标串行化，不共享宿主配置对象。
const symbol = Symbol.for('tci-farm.bindingQueues.v1');
const queues: Map<string, Promise<void>> = (globalThis[symbol] ??= new Map());
let session = new AbortController();
let storage: { store: Store; target: string };
let draining = Promise.resolve();

function open() {
  const config = getConfigValue();
  const db = config?.db || config?.['@alemonjs/db'];
  return { store: createFileStore('tci-farm'), target: path.resolve(db?.filesDir || 'data/files', 'tci-farm', file) };
}

export function activateBindings() {
  if (session.signal.aborted) session = new AbortController();
}

export async function closeBindings() {
  session.abort();
  storage = undefined;
  await draining;
}

function idOf(value: unknown): string {
  if ((typeof value !== 'string' || !value.trim() || value.trim() !== value) && !Number.isSafeInteger(value))
    throw Error('账号绑定文件格式错误');
  return String(value);
}

function parse(raw: string): Bindings {
  const data: Bindings = JSON.parse(raw);
  const users = data?.users;
  if (!users || typeof users !== 'object' || Array.isArray(users)) throw Error('账号绑定文件格式错误');
  Object.setPrototypeOf(users, null);
  for (const [uid, user] of Object.entries(users)) {
    if (!uid.trim() || uid.trim() !== uid || !Array.isArray(user?.accounts)) throw Error('账号绑定文件格式错误');
    user.accounts = [...new Set(user.accounts.map(idOf))];
    const selected = user.default == null || user.default === '' ? '' : idOf(user.default);
    user.default = user.accounts.includes(selected) ? selected : user.accounts[0] || '';
    if (!user.accounts.length) delete users[uid];
  }
  if (data.pendingRemoval !== undefined) data.pendingRemoval = idOf(data.pendingRemoval);
  return data;
}

async function write(store: Store, data: Bindings, signal?: AbortSignal) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await store.writeFile(temp, JSON.stringify(data, null, 2));
    signal?.throwIfAborted();
    await store.rename(temp, file);
  } catch (error) {
    await store.unlink(temp).catch(() => {});
    throw error;
  }
}

async function read(store: Store): Promise<Bindings> {
  let data: Bindings;
  try {
    data = parse(await store.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  // 也处理旧版本已导入、原文件仍在的情况。归档失败时阻止修改，下次重试。
  const info = await lstat(legacy).catch((err) => {
    if (err.code !== 'ENOENT') throw err;
    return null;
  });
  if (info) {
    if (!info.isFile()) throw Error('旧绑定文件不是普通文件，请检查数据目录');
    if (!data) {
      data = parse(await readFile(legacy, 'utf8'));
      await write(store, data);
    }
    await rename(legacy, legacy + '.migrated-' + randomUUID());
  }
  if (!data) return { users: Object.create(null) };

  // 只核对有删除意图的账号。中断后不重放删除请求，查询失败则保留记录。
  if (data.pendingRemoval) {
    const id = data.pendingRemoval;
    const { accounts } = await call('accounts.list');
    if (!accounts.some((account) => String(account.id) === id)) dropAll(data, id);
    delete data.pendingRemoval;
    await write(store, data);
  }
  return data;
}

async function access<T>(run: (data: Bindings, store: Store, signal: AbortSignal) => T | Promise<T>, external?: AbortSignal): Promise<T> {
  const signal = external ? AbortSignal.any([session.signal, external]) : session.signal;
  signal.throwIfAborted();
  const { target, store } = (storage ??= open());
  const operation = (queues.get(target) ?? Promise.resolve()).then(async () => {
    signal.throwIfAborted();
    const data = await read(store);
    signal.throwIfAborted();
    return run(data, store, signal);
  });
  const done = operation.then(
    () => {},
    () => {}
  );
  queues.set(target, done);
  draining = done;
  void done.then(() => {
    if (queues.get(target) === done) queues.delete(target);
  });
  return operation;
}

function change<T>(update: (data: Bindings) => T, external?: AbortSignal) {
  return access(async (data, store, signal) => {
    const before = structuredClone(data);
    const result = update(data);
    try {
      await write(store, data, signal);
    } catch (err) {
      // 登录只重试暂时性文件错误，不重放登录请求，也不跨越后续解绑。
      if (!external || !['EBUSY', 'EMFILE', 'EAGAIN', 'EINTR'].includes(err.code)) throw err;
      signal.throwIfAborted();
      await write(store, data, signal);
    }
    // rename 已经开始时无法取消。在释放队列前恢复原快照。
    if (signal.aborted) {
      await write(store, before);
      signal.throwIfAborted();
    }
    return result;
  }, external);
}

function key(uid: string) {
  const value = String(uid || '').trim();
  if (!value) throw Error('无法识别用户');
  return value;
}

function view(data: Bindings, uid: string) {
  const user = data.users[key(uid)];
  return { accounts: user?.accounts ?? [], defaultId: user?.default ?? '' };
}

export function listUsers() {
  return access((data) => data.users);
}

export function getBindings(uid: string) {
  return access((data) => view(data, uid));
}

export function bind(uid: string, accountId: string | number, signal?: AbortSignal) {
  return change((data) => {
    const user = (data.users[key(uid)] ??= { accounts: [], default: '' });
    const id = idOf(accountId);
    if (!user.accounts.includes(id)) user.accounts.push(id);
    user.default ||= id;
    return view(data, uid);
  }, signal);
}

function drop(data: Bindings, k: string, id: string) {
  const user = data.users[k];
  if (!user) return;
  user.accounts = user.accounts.filter((value) => value !== id);
  if (user.default === id) user.default = user.accounts[0] || '';
  if (!user.accounts.length) delete data.users[k];
}

function dropAll(data: Bindings, id: string) {
  for (const k of Object.keys(data.users)) drop(data, k, id);
}

export function unbind(uid: string, accountId: string | number) {
  return change((data) => {
    drop(data, key(uid), idOf(accountId));
    return view(data, uid);
  });
}

export function setDefault(uid: string, accountId: string | number) {
  return change((data) => {
    const user = data.users[key(uid)];
    const id = idOf(accountId);
    if (!user?.accounts.includes(id)) throw Error('该账号不在你的绑定里');
    user.default = id;
    return view(data, uid);
  });
}

export function removeDeleted(accountId: string | number) {
  return change((data) => dropAll(data, idOf(accountId)));
}

export function deleteAccount(uid: string, accountId: string | number) {
  return access(async (data, store, signal) => {
    const id = idOf(accountId);
    if (!view(data, uid).accounts.includes(id)) throw Error('该绑定已失效，请重新选择农场');
    data.pendingRemoval = id;
    await write(store, data, signal);
    signal.throwIfAborted();
    try {
      await call('accounts.remove', { id: accountId });
    } catch {
      throw Error('未能确认引擎删除结果，请刷新农场账号核对。');
    }
    dropAll(data, id);
    delete data.pendingRemoval;
    try {
      await write(store, data);
    } catch {
      throw Error('引擎账号已删除，绑定清理待重试。请检查存储后刷新农场账号。');
    }
  });
}
