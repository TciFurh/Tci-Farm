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
  try {
    const raw = text.startsWith('file:') ? fileURLToPath(text) : text;
    const local = raw.startsWith(root + path.sep) ? path.relative(root, raw) : raw;
    const relative = local.replaceAll('\\', '/').replace(/^\/game-config\//, '');
    if (relative.split('/').some((part) => part === '..' || !part)) return '';
    const match = /^seed_images_named\/(seed_images|mutant)\/(\d+)\.png$/.exec(relative);
    if (match) return match[1] === 'mutant' ? assets.mutant(match[2]) : assets.item(match[2]);
    const optional = /^(plant_images|seed_images_named\/skinDetail|seed_images_named)\/(.+)\.png$/.exec(relative);
    if (optional)
      return material(optional[1] === 'plant_images' ? 'plants' : optional[1] === 'seed_images_named' ? 'legacy' : 'skins', optional[2]);
    const file = path.join(root, relative);
    if (!/\.(png|jpe?g|webp|gif)$/i.test(file) || !existsSync(file)) return '';
    const resolved = realpathSync(file);
    return resolved.startsWith(realpathSync(root) + path.sep) ? resolved : '';
  } catch {
    return '';
  }
}
