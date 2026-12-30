// Build compact runtime previews from the separate, read-only original art checkout.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../../', import.meta.url));
const source = resolve(process.env.TCI_FARM_ASSET_ROOT || join(root, '../Tci-Farm-assets'));
if (source === resolve(root)) throw Error('请指定独立原图库');
const catalog = JSON.parse(readFileSync(join(root, 'resources/materials.json')));
const previews = {};
for (const key of ['items', 'mutant', 'scene']) {
  const pack = catalog[key];
  const paths = pack.blobs.flatMap((b) => b.ids.map((id) => pack.dir + '/' + id + '.png'));
  const dir = join(root, pack.dir);
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < paths.length; i += 100) {
    execFileSync(
      'magick',
      [
        'mogrify',
        '-path',
        dir,
        '-thumbnail',
        key === 'scene' ? '640x440>' : '40x40>',
        '-strip',
        '-depth',
        '8',
        '-colors',
        key === 'scene' ? '256' : '64',
        ...paths.slice(i, i + 100)
      ],
      { cwd: source, env: { ...process.env, MAGICK_THREAD_LIMIT: '1' } }
    );
  }
  previews[key] = {};
  for (const path of paths) {
    const data = readFileSync(join(root, path));
    previews[key][path.slice(pack.dir.length + 1, -4)] = { size: data.length, hash: createHash('sha256').update(data).digest('hex') };
  }
  console.log(key, paths.length);
}
writeFileSync(join(root, 'resources/previews.json'), JSON.stringify(previews, null, 2) + '\n');
