/**
 * 用户 ↔ 农场账号绑定：一个 QQ/微信用户可以绑定多个农场账号。
 * 存 data/bindings.json；账号被删时自动清理。
 */
import fs from 'node:fs';
import path from 'node:path';
import { dataRoot as DATA_DIR } from '@src/app/config';
interface Bindings {
  users: Record<string, { accounts: string[]; default: string }>;
}
const FILE = path.join(DATA_DIR, 'bindings.json');

function read(): Bindings {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!j?.users || typeof j.users !== 'object' || Array.isArray(j.users)) throw new Error('账号绑定文件格式错误');
    return j;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { users: {} };
  }
}

function write(data: Bindings) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temp = FILE + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, FILE);
}

const key = (qq) => String(qq || '').trim();

export function listUsers() {
  return read().users;
}

export function getBindings(qq) {
  const u = read().users[key(qq)];
  return { accounts: Array.isArray(u?.accounts) ? u.accounts.map(String) : [], defaultId: String(u?.default || '') };
}

export function bind(qq, accountId) {
  const data = read();
  const k = key(qq);
  if (!k) throw new Error('无法识别用户');
  const u = data.users[k] || (data.users[k] = { accounts: [], default: '' });
  const id = String(accountId);
  if (!u.accounts.includes(id)) u.accounts.push(id);
  if (!u.default) u.default = id;
  write(data);
  return getBindings(k);
}

export function unbind(qq, accountId) {
  const data = read();
  const k = key(qq);
  const u = data.users[k];
  if (!u) return getBindings(k);
  u.accounts = (u.accounts || []).filter((x) => String(x) !== String(accountId));
  if (String(u.default) === String(accountId)) u.default = u.accounts[0] || '';
  if (!u.accounts.length) delete data.users[k];
  write(data);
  return getBindings(k);
}

export function setDefault(qq, accountId) {
  const data = read();
  const k = key(qq);
  const u = data.users[k];
  if (!u || !(u.accounts || []).map(String).includes(String(accountId))) throw new Error('该账号不在你的绑定里');
  u.default = String(accountId);
  write(data);
  return getBindings(k);
}

// Only a confirmed deletion invalidates other users' bindings. A transient empty list does not.
export function removeDeleted(accountId: string | number) {
  const id = String(accountId);
  const data = read();
  for (const [user, binding] of Object.entries(data.users)) {
    binding.accounts = binding.accounts.map(String).filter((value) => value !== id);
    if (String(binding.default) === id) binding.default = binding.accounts[0] || '';
    if (!binding.accounts.length) delete data.users[user];
  }
  write(data);
}
