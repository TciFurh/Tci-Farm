// Export the last bundled originals directly from local Git objects without checking out the old engine.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../', import.meta.url));
const rev = '78e43e382b8c16abcb0537b08d03b187742f606d';
const packs = JSON.parse(readFileSync(join(root, 'resources/materials.json')));
const dir = process.argv[2] || join(process.env.TCI_FARM_DATA || join(root, 'data'), 'materials', 'bundles');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const git = { cwd: root, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } };
try {
  execFileSync('git', ['cat-file', '-e', rev + '^{commit}'], { ...git, stdio: 'ignore' });
} catch {
  throw Error('本地没有旧版素材。请使用独立图库或由维护者提供的版本包。');
}
for (const [key, pack] of Object.entries(packs)) {
  const input = pack.blobs.map((b) => rev + ':' + pack.dir + '/' + b.ids[0] + '.png\n').join('');
  const output = execFileSync('git', ['cat-file', '--batch'], { ...git, input, maxBuffer: pack.size + pack.blobs.length * 256 });
  let pos = 0;
  const parts = pack.blobs.map((b) => {
    const stop = output.indexOf(10, pos);
    assert(stop > pos && output.toString('utf8', pos, stop).endsWith(' blob ' + b.size), key);
    const part = output.subarray(stop + 1, stop + 1 + b.size);
    assert.equal(sha(part), b.hash);
    pos = stop + 2 + b.size;
    return part;
  });
  const bytes = Buffer.concat(parts);
  assert.equal(sha(bytes), pack.digest);
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, key + '-' + pack.version + '.pack');
  try {
    writeFileSync(dest, bytes, { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST' || sha(readFileSync(dest)) !== pack.digest) throw e;
  }
  console.log(key, bytes.length);
}
