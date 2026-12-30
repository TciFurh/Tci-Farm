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
for (const [key, dir] of Object.entries({ items: source + 'seed_images', mutant: source + 'mutant', scene: 'resources' })) {
  const files =
    key === 'scene'
      ? ['valley.png']
      : readdirSync(join(root, dir))
          // 卡片按数字 ID 取图，跳过引擎同目录的命名别名和自定义预览图。
          .filter((x) => /^\d+\.png$/.test(x))
          .sort();
  assert(files.length);
  const unique = new Map();
  for (const name of files) {
    assert(/^(?:\d+|valley)\.png$/.test(name), name);
    const bytes = readFileSync(join(root, dir, name));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
    const digest = sha(bytes);
    if (!unique.has(digest)) unique.set(digest, { bytes, ids: [] });
    unique.get(digest).ids.push(name.slice(0, -4));
  }
  const blobs = Array.from(unique, ([hash, { bytes, ids }]) => ({ hash, size: bytes.length, ids }));
  // Bind the ID mapping to the version even if only aliases changed.
  const version = sha(JSON.stringify(blobs));
  const bundle = Buffer.concat(Array.from(unique.values(), (v) => v.bytes));
  const digest = sha(bundle);
  catalog[key] = { dir, version, digest, size: bundle.length, blobs };
  console.log(key, files.length, 'IDs', blobs.length, 'PNGs', bundle.length, 'bytes', version.slice(0, 10));
  if (mode === '--bundle') bundles.set(key + '-' + version + '.pack', bundle);
}
const file = join(root, 'resources/materials.json');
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
