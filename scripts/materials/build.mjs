import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = 'engine/core/src/gameConfig/seed_images_named/';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const catalog = {};
const bundles = new Map();
const [mode, output] = process.argv.slice(2);
assert(['--check', '--build', '--bundle'].includes(mode));
if (mode === '--bundle') assert(output, '请指定离线包输出目录');
const originals = resolve(process.env.TCI_FARM_ASSET_ROOT || join(root, '../Tci-Farm-assets'));
const file = join(root, 'resources/materials.json');
const dirs = {
  items: source + 'seed_images',
  mutant: source + 'mutant',
  scene: 'resources',
  plants: 'engine/core/src/gameConfig/plant_images',
  skins: source + 'skinDetail',
  legacy: source.slice(0, -1)
};
if (mode === '--check') {
  const saved = JSON.parse(readFileSync(file));
  const previews = JSON.parse(readFileSync(join(root, 'resources/previews.json')));
  assert.deepEqual(Object.keys(saved), Object.keys(dirs));
  for (const [key, dir] of Object.entries(dirs)) {
    const p = saved[key];
    assert.equal(p.dir, dir);
    assert.equal(sha(JSON.stringify(p.blobs)), p.version);
    assert.equal(
      p.blobs.reduce((a, b) => a + b.size, 0),
      p.size
    );
    assert.match(p.digest, /^[0-9a-f]{64}$/);
    const ids = p.blobs.flatMap((b) => b.ids);
    assert.equal(new Set(ids).size, ids.length);
    if (['items', 'mutant', 'scene'].includes(key)) {
      assert.deepEqual(Object.keys(previews[key]).sort(), ids.sort());
      for (const id of ids) {
        assert.match(id, /^(?:\d+|valley)$/);
        const bytes = readFileSync(join(root, dir, id + '.png'));
        assert.deepEqual({ size: bytes.length, hash: sha(bytes) }, previews[key][id], id);
      }
    }
    if (key === 'legacy') {
      for (const [name, [pack, id]] of Object.entries(p.aliases)) {
        assert(pack !== 'legacy' && !ids.includes(name) && saved[pack]?.blobs.some((b) => b.ids.includes(id)), name);
      }
    }
    console.log(key, ids.length, 'IDs', p.blobs.length, 'PNGs');
  }
  process.exit(0);
}
assert.notEqual(originals, resolve(root));
for (const [key, dir] of Object.entries(dirs)) {
  const files =
    key === 'scene'
      ? ['valley.png']
      : readdirSync(join(originals, dir), { recursive: key === 'plants' || key === 'legacy' })
          .map((name) => name.replaceAll('\\', '/'))
          .filter((name) =>
            key === 'legacy'
              ? name.endsWith('.png') && !name.startsWith('skinDetail/') && !/^(?:seed_images|mutant)\/\d+\.png$/.test(name)
              : key === 'plants' || key === 'skins'
                ? name.endsWith('.png')
                : /^\d+\.png$/.test(name)
          )
          .sort();
  assert(files.length);
  const unique = new Map();
  const aliases = {};
  const known = new Map();
  if (key === 'legacy')
    for (const [pack, meta] of Object.entries(catalog)) for (const blob of meta.blobs) known.set(blob.hash, [pack, blob.ids[0]]);
  for (const name of files) {
    assert(!name.split('/').some((part) => !part || part === '..' || /[\r\n]/.test(part)), name);
    const bytes = readFileSync(join(originals, dir, name));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
    const digest = sha(bytes);
    if (known.has(digest)) {
      aliases[name.slice(0, -4)] = known.get(digest);
      continue;
    }
    if (!unique.has(digest)) unique.set(digest, { bytes, ids: [] });
    unique.get(digest).ids.push(name.slice(0, -4));
  }
  const blobs = Array.from(unique, ([hash, { bytes, ids }]) => ({ hash, size: bytes.length, ids }));
  // Bind the ID mapping to the version even if only aliases changed.
  const version = sha(JSON.stringify(blobs));
  const bundle = Buffer.concat(Array.from(unique.values(), (v) => v.bytes));
  const digest = sha(bundle);
  catalog[key] = { dir, version, digest, size: bundle.length, blobs };
  if (key === 'legacy') catalog[key].aliases = aliases;
  console.log(key, files.length, 'IDs', blobs.length, 'PNGs', bundle.length, 'bytes', version.slice(0, 10));
  if (mode === '--bundle') bundles.set(key + '-' + version + '.pack', bundle);
}

const text = JSON.stringify(catalog, null, 2) + '\n';
if (mode === '--build') writeFileSync(file, text);
else assert(readFileSync(file, 'utf8') === text, '素材清单不一致，请检查来源后运行 npm run materials:build');

// Publish only after the entire source tree matches the trusted manifest.
for (const [name, bytes] of bundles) {
  const target = resolve(output, name);
  mkdirSync(dirname(target), { recursive: true });
  try {
    writeFileSync(target, bytes, { flag: 'wx' });
  } catch (err) {
    if (err.code !== 'EEXIST' || sha(readFileSync(target)) !== sha(bytes)) throw err;
  }
}
