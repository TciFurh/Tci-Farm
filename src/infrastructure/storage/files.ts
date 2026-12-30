import { createFileStore } from '@alemonjs/db';
import { getConfigValue } from 'alemonjs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { dataRoot } from '@src/app/config';

export const scope = process.env.TCI_FARM_DATA ? createHash('sha256').update(dataRoot).digest('hex').slice(0, 16) + '/' : '';
export type Store = ReturnType<typeof createFileStore>;

export function openFiles(file: string) {
  const config = getConfigValue();
  const db = config?.db || config?.['@alemonjs/db'];
  // 绝对路径仅作进程内互斥键，文件操作始终传 FileStore 相对路径。
  return { store: createFileStore('tci-farm'), target: path.resolve(db?.filesDir || 'data/files', 'tci-farm', file) };
}
