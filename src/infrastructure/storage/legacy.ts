// 仅用于兼容 FileStore 命名空间外的旧目录及独立原图库。禁止在此新增业务存储。
import { randomUUID } from 'node:crypto';
import { lstat, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { dataRoot, root } from '../../app/config';

async function inspect(file: string) {
  try {
    const info = await lstat(file);
    if (info.isSymbolicLink()) throw Error('旧数据目录不允许符号链接');
    return info;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

export async function migrateBindings(current: boolean, save: (raw: string) => Promise<void>) {
  const file = join(dataRoot, 'bindings.json');
  const info = await inspect(file);
  if (!info) return;
  if (!info.isFile()) throw Error('旧绑定文件不是普通文件，请检查数据目录');
  if (!current) await save(await readFile(file, 'utf8'));
  await rename(file, file + '.migrated-' + randomUUID());
}

const old = join(dataRoot, 'materials');
export async function migratePack(key: string, accept: (data: Buffer) => Promise<boolean>) {
  if (!(await inspect(old))?.isDirectory()) return;
  const file = join(old, key + '.pack');
  const info = await inspect(file);
  if (!info?.isFile() || info.size > 64 * 1024 * 1024) return;
  if (await accept(await readFile(file))) await rename(file, file + '.migrated-' + randomUUID());
}

export async function oldBundle(name: string, size: number) {
  if (!(await inspect(old))?.isDirectory() || !(await inspect(join(old, 'bundles')))?.isDirectory()) return;
  const file = join(old, 'bundles', name);
  const info = await inspect(file);
  if (info?.isFile() && info.size === size) return readFile(file);
}

// 兼容 TCI_FARM_ASSET_ROOT 及既有的同级 Tci-Farm-assets 检出，只读原图。
export async function libraryImage(dir: string, id: string, size: number) {
  const library = process.env.TCI_FARM_ASSET_ROOT || join(root, '../Tci-Farm-assets');
  const file = join(library, dir, id + '.png');
  const info = await inspect(file);
  if (!info?.isFile() || info.size !== size) throw Error('原图不匹配');
  return readFile(file);
}
