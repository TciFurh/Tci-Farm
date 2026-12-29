import path from 'node:path';
import { fileURLToPath } from 'node:url';

// src/app and lib/app have the same depth, regardless of the host's cwd.
export const root = fileURLToPath(new URL('../../', import.meta.url));
export const dataRoot = path.resolve(process.env.TCI_FARM_DATA || path.join(root, 'data'));
export const engineRoot = path.join(root, 'engine');
export const templateRoot = path.join(root, 'resources', 'farm');
