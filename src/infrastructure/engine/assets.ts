import path from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { engineRoot } from '@src/app/config';
import { material } from '../materials/catalog';
export const assets = {
  item: (id: unknown) => material('items', id),
  mutant: (id: unknown) => material('mutant', id),
  background: () => material('scene', 'valley')
};
const root = path.join(engineRoot, 'core', 'src', 'gameConfig');
// Only the bundled game images may be loaded from disk.
export function img(value: unknown): string {
  if (!value) return '';
  const text = String(value);
  if (/^https?:\/\//i.test(text) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(text)) return text;
  const match = /^(?:\/game-config\/)?seed_images_named\/(seed_images|mutant)\/(\d+)\.png$/.exec(text.replaceAll('\\', '/'));
  if (match) return match[1] === 'mutant' ? assets.mutant(match[2]) : assets.item(match[2]);
  try {
    const file = text.startsWith('file:')
      ? fileURLToPath(text)
      : path.join(root, text.replace(/^\/game-config\//, '').replaceAll('\\', '/'));
    if (!/\.(png|jpe?g|webp|gif)$/i.test(file) || !existsSync(file)) return '';
    const resolved = realpathSync(file);
    return resolved.startsWith(realpathSync(root) + path.sep) ? resolved : '';
  } catch {
    return '';
  }
}
