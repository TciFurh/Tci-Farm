import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'tci-test-'));
const cwd = process.cwd();
process.chdir(dir);
process.env.TCI_FARM_DATA = dir;
const { default: plugin } = await import('../lib/index.js');
const { engine } = await import('../lib/infrastructure/engine/client.js');
const { qqLogin } = await import('../lib/infrastructure/engine/qq.js');
const { login } = await import('../lib/features/login/command.js');
const { account } = await import('../lib/features/account/command.js');
const { pickAccount } = await import('../lib/features/account/service.js');
const { getBindings } = await import('../lib/infrastructure/storage/bindings.js');
const { configure } = await import('../lib/features/automation/command.js');
const { SETTINGS, parseSetting, findSetting } = await import('../lib/features/automation/settings.js');
const panels = await import('../lib/features/farm/service.js');
const { renderCard } = await import('../lib/infrastructure/renderer/render.js');
const { argsOf, sendPanel, transport } = await import('../lib/infrastructure/platform/message.js');
const bindings = path.join(dir, 'bindings.json');
const accounts = [
  { id: '1', name: '甲', uin: '12345' },
  { id: '2', name: '乙', platform: 'wx' },
  { id: '3', name: '丙', uin: '54321' }
];
const state = { intervals: { farmMin: 2, farmMax: 60 }, automation: { sell: true } };
const events = [];
const reply = { text: async (v) => events.push(v), image: async () => events.push('image'), buttons: async () => events.push('buttons') };
const calls = [];
const mockRpc = async (method, p) => {
  calls.push([method, p]);
  switch (method) {
    case 'accounts.list':
      return { accounts };
    case 'accounts.remove':
      return {};
    case 'login.code':
      return { id: p.id || '4', name: p.name, started: true };
    case 'login.wxStart':
      return { taskId: 'wx', qrBase64: 'stub' };
    case 'login.wxPoll':
      return { status: 'authorized' };
    case 'login.wxConfirm':
      return { id: '5', name: '微信', started: true };
    case 'settings.get':
      return state;
    case 'settings.save':
      Object.assign(state.automation, p.patch.automation);
      return {};
    case 'data.status':
      return { status: { level: 7, gold: 123 }, operations: { plant: 6 } };
    case 'game.levelProgress':
      return { current: 5, needed: 10 };
    case 'data.lands':
      return {
        lands: Array.from({ length: 24 }, (_, i) => ({
          id: i + 1,
          plantName: '白菜',
          needWater: true,
          matureInSec: 20,
          totalGrowTime: 100
        }))
      };
    case 'data.bag':
      return { items: [{ name: '苹果', category: 'fruit', count: 6 }] };
    default:
      throw new Error(method);
  }
};
beforeEach((t) => {
  writeFileSync(
    bindings,
    JSON.stringify({ users: { u: { accounts: ['1', '2'], default: '2' }, other: { accounts: ['3'], default: '3' } } })
  );
  calls.length = events.length = 0;
  t.mock.method(engine, 'call', mockRpc);
});
after(async () => {
  await plugin.callback.onDispose();
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
});

test('ALemonJS 注册七组群聊和私聊路由，兼容前缀和参数', async (t) => {
  const routes = plugin.callback.register().response.current.filter((route) => route.selects.length);
  assert.equal(routes.length, 7);
  for (const route of routes) {
    assert.deepEqual(route.selects, ['message.create', 'private.message.create']);
    let skipped = false;
    await (
      await route.handler()
    )({ name: 'message.create', MessageText: '无关消息' }, () => {
      skipped = true;
    });
    assert.ok(skipped);
  }
  for (const prefix of ['', '#', '/', '／', '!', '！'])
    assert.equal(argsOf({ MessageText: prefix + '农场设置 2 5 关' }, '农场设置'), '2 5 关');
  const sent = [];
  t.mock.method(transport, 'message', () => ({ send: async ({ format }) => sent.push(format.value) }));
  for (const [i, cmd] of ['农场帮助', '农场登录', '农场账号 默认 1', '农场概览', '我的农场', '农场背包', '农场设置'].entries()) {
    sent.length = 0;
    const handler = await routes[i].handler();
    await handler(
      { name: i % 2 ? 'private.message.create' : 'message.create', Platform: 'test', UserId: 'u', MessageText: '#' + cmd },
      () => assert.fail('未匹配 ' + cmd)
    );
    assert.equal(sent.length, i === 1 || i === 2 ? 1 : 2, cmd);
  }
  assert.equal(getBindings('u').defaultId, '1');
});
test('旧绑定可读，默认、切换、解绑和删除不影响其他用户', async () => {
  assert.equal((await pickAccount('u', '')).account.id, '2');
  await assert.rejects(pickAccount('u', '3'), /只绑定了/);
  await account('u', '默认 1', reply);
  assert.equal((await pickAccount('u', '')).account.id, '1');
  await account('u', '解绑 1', reply);
  assert.equal(getBindings('u').defaultId, '2');
  await account('u', '删除 1', reply);
  assert.deepEqual(calls.at(-1), ['accounts.remove', { id: '2' }]);
  assert.deepEqual(getBindings('other').accounts, ['3']);
});
test('损坏的绑定文件不会被覆盖', async () => {
  writeFileSync(bindings, '{');
  await assert.rejects(pickAccount('u', ''));
  assert.equal(readFileSync(bindings, 'utf8'), '{');
});
test('模拟输码、扫码和续码，拒绝他人的账号', async (t) => {
  await login('u', '输码 123456789', reply);
  assert.ok(getBindings('u').accounts.includes('4'));
  t.mock.method(qqLogin, 'quickRenew', async (uin) => ({ uin, code: 'mock' }));
  await login('u', '续码 54321', reply);
  assert.match(events.at(-1), /未绑定/);
  assert.equal(qqLogin.quickRenew.mock.callCount(), 0);
  await login('u', '续码', reply);
  assert.equal(calls.at(-1)[1].id, '1');
  t.mock.method(qqLogin, 'startQrLogin', async () => ({ status: 'success', taskId: 'fake' }));
  t.mock.method(qqLogin, 'completeQrLogin', async () => ({ uin: '12345', code: 'mock' }));
  await login('u', 'QQ', reply);
  assert.match(events.at(-1), /登录成功/);
  await login('u', '微信', reply);
  assert.ok(getBindings('u').accounts.includes('5'));
});
test('25 个设置项逐项解析，指定账号修改并回读，校验巡查范围', async () => {
  assert.equal(SETTINGS.length, 25);
  for (const [index, item] of SETTINGS.entries()) {
    assert.equal(findSetting(String(index + 1)), item);
    const value = item.no === 25 ? 60 : (item.options?.[0].label ?? item.min ?? (item.type === 'landTypes' ? '全部' : '开'));
    const patch = item.patch(parseSetting(item, state, String(value)));
    assert.ok(Object.keys(patch).length);
  }
  assert.match(await configure('u', '1 5 关'), /自动卖果实：关/);
  assert.deepEqual(calls.find(([m]) => m === 'settings.save')[1], { accountId: '1', patch: { automation: { sell: false } } });
  await assert.rejects(configure('u', '24 70'), /不能大于/);
  await assert.rejects(configure('u', '11 10'), /30~3600/);
});
test('图片后单独发送快捷按钮', async () => {
  const sent = [];
  await sendPanel({ send: async ({ format }) => sent.push(format.value) }, 'base64://aGVsbG8=', 'help');
  assert.equal(sent.length, 2);
});
test('模拟查询及五张卡片真实浏览器渲染', async () => {
  const a = accounts[0];
  const farm = await panels.getFarmData(a);
  const overview = await panels.getOverviewData(a);
  const bag = await panels.getBagData(a);
  const settings = await panels.getSettingsData(a);
  assert.equal(farm.lands.length, 24);
  assert.equal(overview.exp.pct, 50);
  assert.equal(bag.groups[0].total, 6);
  assert.equal(settings.total, 25);
  for (const [name, data, width] of [
    ['help', {}, 720],
    ['overview', overview, 450],
    ['farm', farm, 690],
    ['bag', bag, 940],
    ['settings', settings, 760]
  ]) {
    const result = await renderCard(name, data, { width });
    const png = Buffer.from(result.slice(9), 'base64');
    assert.equal(png.toString('ascii', 1, 4), 'PNG', name);
    assert.ok(png.length > 10000 && png.readUInt32BE(20) > 200, name);
  }
});

test('越界的账号序号不得回落到默认账号修改设置', async () => {
  await assert.rejects(configure('u', '9 9 不施肥'), /没有第 9 个/);
  assert.ok(!calls.some(([method]) => method === 'settings.save'));
  assert.match(await configure('u', '10 蓝晶 金'), /施肥范围/);
});
test('回读超时只能报告已提交，不能确认即时生效', async () => {
  let saved = false;
  engine.call.mock.mockImplementation(async (method, params) => {
    if (method === 'settings.save') saved = true;
    if (saved && method === 'settings.get') throw new Error('超时');
    return mockRpc(method, params);
  });
  const result = await configure('u', '5 开');
  assert.match(result, /未能确认/);
  assert.doesNotMatch(result, /即时生效/);
});
test('续码参数无效时不自动选择其他账号', async (t) => {
  t.mock.method(qqLogin, 'quickRenew', async (uin) => ({ uin, code: 'fake' }));
  await login('u', '续码 123', reply);
  assert.equal(qqLogin.quickRenew.mock.callCount(), 0);
});
test('续码等待期间解绑，不再写入引擎或恢复绑定', async (t) => {
  t.mock.method(qqLogin, 'quickRenew', async (uin) => {
    await account('u', '解绑 1', reply);
    return { uin, code: 'fake' };
  });
  await login('u', '续码 12345', reply);
  assert.deepEqual(getBindings('u').accounts, ['2']);
  assert.ok(!calls.some(([method]) => method === 'login.code'));
});
test('卸载并重新加载后丢弃旧扫码结果', async (t) => {
  t.mock.method(qqLogin, 'startQrLogin', async () => ({ status: 'success', taskId: 'old' }));
  t.mock.method(qqLogin, 'completeQrLogin', async () => {
    await plugin.callback.onDispose();
    plugin.callback.onCreated();
    return { uin: '12345', code: 'fake' };
  });
  await login('u', 'QQ', reply);
  assert.ok(!calls.some(([method]) => method === 'login.code'));
});
