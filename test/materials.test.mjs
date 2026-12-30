import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const dir = mkdtempSync(join(tmpdir(), 'tci-materials-'));
process.env.TCI_FARM_DATA = dir;
delete process.env.TCI_FARM_MIRRORS;
const { activeFile, bundleName, catalog, directory, keys, material, missingReport, sha, header } =
  await import('../lib/infrastructure/materials/catalog.js');
const { manage, status } = await import('../lib/infrastructure/materials/manage.js');
const { img } = await import('../lib/infrastructure/engine/assets.js');
const { default: plugin } = await import('../lib/index.js');
const { transport } = await import('../lib/infrastructure/platform/message.js');
after(async () => {
  await plugin.callback.onDispose();
  rmSync(dir, { recursive: true, force: true });
});
const bundles = join(directory, 'bundles');
test('从内置库按内容去重，安装前后每个 ID 仍映射到原图', async () => {
  assert.equal(existsSync(directory), false);
  execFileSync(process.execPath, ['scripts/materials/build.mjs', '--bundle', bundles]);
  for (const key of keys) {
    assert.match(await manage(key, '检查'), /内置图片校验通过/);
    for (const blob of catalog[key].blobs) {
      for (const id of blob.ids) assert.equal(sha(readFileSync(material(key, id))), blob.hash);
    }
    assert.match(await manage(key, '安装'), /离线包/);
    for (const blob of catalog[key].blobs) {
      for (const id of blob.ids) {
        const uri = material(key, id);
        assert.ok(uri.startsWith('data:image/png;base64,'));
        assert.equal(sha(Buffer.from(uri.split(',')[1], 'base64')), blob.hash);
      }
    }
    assert.match(await manage(key, '更新'), /当前版本/);
    await manage(key, '卸载');
    assert.ok(!existsSync(activeFile(key)));
  }
});
test('坏包回退、修复、跨版本更新和非受管文件保护', async () => {
  const file = activeFile('mutant');
  const from = join(bundles, bundleName('mutant'));
  const original = readFileSync(from);
  const bad = Buffer.alloc(original.length);
  writeFileSync(from, bad);
  assert.match(await manage('mutant', '安装'), /内置/);
  writeFileSync(file, Buffer.concat([header('mutant'), bad]));
  assert.match((await status('mutant')).state, /损坏/);
  assert.ok(existsSync(material('mutant', '1')));
  writeFileSync(from, original);
  assert.match(await manage('mutant', '修复'), /离线包/);
  assert.match((await status('mutant')).state, /已安装/);
  writeFileSync(file, Buffer.concat([header('mutant', '0'.repeat(64)), original]));
  assert.match((await status('mutant')).state, /可更新/);
  assert.match(await manage('mutant', '更新'), /更新完成/);
  writeFileSync(file, 'other');
  for (const op of ['卸载', '安装', '修复']) await assert.rejects(manage('mutant', op), /非受管/);
  assert.equal(readFileSync(file, 'utf8'), 'other');
  rmSync(file);
});
test('按包互斥，HTTPS 镜像摘要失败时顺序回退，缺图记录不包含用户 URL', async (t) => {
  const key = 'mutant';
  const from = join(bundles, bundleName(key));
  const original = readFileSync(from);
  rmSync(from);
  const hosts = [];
  process.env.TCI_FARM_MIRRORS = 'http://ignore.invalid,https://first.invalid,https://second.invalid';
  t.after(() => {
    delete process.env.TCI_FARM_MIRRORS;
  });
  t.mock.method(globalThis, 'fetch', async (url) => {
    hosts.push(url.host);
    return new Response(hosts.length === 1 ? Buffer.alloc(original.length) : original);
  });
  const task = manage(key, '安装');
  await assert.rejects(manage(key, '卸载'), /正在处理/);
  assert.match(await task, /镜像/);
  assert.deepEqual(hosts, ['first.invalid', 'second.invalid']);
  await manage(key, '卸载');
  assert.equal(img('/game-config/seed_images_named/seed_images/999999999.png'), '');
  assert.equal(missingReport()[0].id, '作物道具:999999999');
  assert.ok(!readdirSync(directory).some((name) => name.startsWith('.install-')));
});
test('真实素材路由仅允许主人操作，卸载需要明确目标', async (t) => {
  const routes = plugin.callback.register().response.current.filter((r) => r.selects.length);
  const handle = await routes.at(-1).handler();
  const sent = [];
  t.mock.method(transport, 'message', () => ({ send: async ({ format }) => sent.push(format.value) }));
  async function run(MessageText, IsMaster) {
    await handle({ name: 'private.message.create', Platform: 'test', UserId: 'u', MessageText, IsMaster }, () => assert.fail(MessageText));
    if (sent.length === 2 && IsMaster && MessageText.startsWith('/农场安装素材')) assert.match(sent.shift()[0].value, /正在安装/);
    assert.equal(sent.length, 1);
    return sent.pop();
  }
  assert.match((await run('/农场安装素材 超变', false))[0].value, /仅机器人主人/);
  assert.ok(!existsSync(activeFile('mutant')));
  const reply = await run('/农场素材', true);
  assert.equal(reply[0].type, 'Image');
  assert.equal(reply.length, 2);
  assert.equal(reply[1].type, 'BT.group');
  const buttons = reply[1].value.flatMap((row) => row.value);
  for (const key of ['作物道具', '超变', '背景']) assert.equal(buttons.find((b) => b.value === key).options.data, '/农场素材 ' + key);
  const scoped = await run('/农场素材 超变', true);
  const install = await run(scoped[1].value.flatMap((row) => row.value).find((b) => b.value === '安装').options.data, true);
  assert.deepEqual(
    install.map((p) => p.type),
    ['Text', 'Image', 'BT.group']
  );
  assert.ok(install[2].value.flatMap((row) => row.value).some((b) => b.options.data === '/农场检查素材 超变'));
  for (const cmd of ['/农场检查素材 超变', '/农场缺失素材']) {
    assert.deepEqual(
      (await run(cmd, true)).map((x) => x.type),
      ['Image', 'BT.group']
    );
  }
  assert.ok(existsSync(activeFile('mutant')));
  assert.match((await run('/农场卸载素材', true))[0].value, /请指定/);
  assert.ok(existsSync(activeFile('mutant')));
  const prompt = await run('/农场卸载素材 超变', true);
  assert.equal(prompt[0].type, 'Text');
  const yes = prompt[1].value[0].value[0].options.data;
  assert.match((await run(yes, false))[0].value, /仅机器人主人/);
  assert.ok(existsSync(activeFile('mutant')));
  assert.equal((await run(yes, true))[0].type, 'Text');
  assert.match((await run(yes, true))[0].value, /失效/);
  assert.ok(!existsSync(activeFile('mutant')));
});
test('素材来源全部校验失败时保留原有安装文件', async (t) => {
  const key = 'mutant';
  await manage(key, '安装');
  const before = readFileSync(activeFile(key));
  const digest = catalog[key].digest;
  t.after(async () => {
    catalog[key].digest = digest;
    await manage(key, '卸载');
  });
  catalog[key].digest = '0'.repeat(64);
  await assert.rejects(manage(key, '修复'), /校验通过/);
  assert.ok(readFileSync(activeFile(key)).equals(before));
});
test('真实 JSXP 帮助卡在安装、卸载前后保持一致', async () => {
  const { createElement } = await import('react');
  const { Guide } = await import('../lib/img/views/Guide.js');
  const { renderCard } = await import('../lib/infrastructure/renderer/render.js');
  const render = async () => sha(await renderCard(createElement(Guide, { kind: 'help' })));
  const original = await render();
  for (const key of ['scene', 'items']) await manage(key, '安装');
  assert.equal(await render(), original);
  for (const key of ['scene', 'items']) await manage(key, '卸载');
  assert.equal(await render(), original);
});

test('主人帮助图和快捷入口同时出现，普通玩家和登录指南不显示素材管理', async (t) => {
  const { guideSections } = await import('../lib/img/views/Guide.js');
  const routes = plugin.callback.register().response.current.filter((r) => r.selects.length);
  const help = await routes[0].handler();
  const sent = [];
  t.mock.method(transport, 'message', () => ({ send: async ({ format }) => sent.push(format.value) }));
  for (const IsMaster of [true, false]) {
    await help({ name: 'message.create', Platform: 'qq-bot', UserId: 'u', MessageText: '/农场帮助', IsMaster }, () => assert.fail());
    assert.equal(sent.length, 1);
    const parts = sent.pop();
    assert.deepEqual(
      parts.map((p) => p.type),
      ['Image', 'BT.group']
    );
    const actions = parts[1].value.flatMap((row) => row.value.map((b) => b.options.data));
    assert.equal(actions.length, IsMaster ? 7 : 6);
    assert.equal(actions.includes('/农场素材'), IsMaster);
    assert.equal(guideSections('help', IsMaster).flat(2).includes('/农场素材'), IsMaster);
  }
  assert.ok(!guideSections('login', true).flat(2).includes('/农场素材'));
});
