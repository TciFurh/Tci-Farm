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
const { sendCard, delivery, layout } = await import('../lib/infrastructure/platform/cardReply.js');
const { accountRef } = await import('../lib/features/account/service.js');
const { bagPage } = await import('../lib/response/cards.js');
const { farmButtons } = await import('../lib/features/farm/presentation/buttons.js');
const { ResultCode } = await import('alemonjs');
const { argsOf, transport } = await import('../lib/infrastructure/platform/message.js');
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

test('ALemonJS 注册七组群聊和私聊路由，仅接受半角斜杠前缀并解析参数', async (t) => {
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
  assert.equal(argsOf({ MessageText: '/农场设置 2 5 关' }, '农场设置'), '2 5 关');
  const sent = [];
  t.mock.method(transport, 'message', () => ({ send: async ({ format }) => sent.push(format.value) }));
  for (const [i, cmd] of ['农场帮助', '农场登录', '农场账号 默认 1', '农场概览', '我的农场', '农场背包', '农场设置'].entries()) {
    sent.length = 0;
    const handler = await routes[i].handler();
    for (const name of routes[i].selects) {
      for (const prefix of ['', '#', '＃', '／', '!', '！', '//']) {
        let skipped = false;
        await handler({ name, Platform: 'test', UserId: 'u', MessageText: prefix + cmd }, () => {
          skipped = true;
        });
        assert.ok(skipped, name + ' ' + prefix + cmd);
      }
    }
    assert.equal(sent.length, 0);
    await handler(
      { name: i % 2 ? 'private.message.create' : 'message.create', Platform: 'test', UserId: 'u', MessageText: '/' + cmd },
      () => assert.fail('未匹配 ' + cmd)
    );
    assert.equal(sent.length, 1, cmd);
    for (const row of sent[0][1]?.value ?? []) {
      for (const button of row.value) assert.match(button.options.data, /^\/(?:农场|我的农场)/);
    }
    if (i !== 2)
      assert.deepEqual(
        sent[0].map((x) => x.type),
        ['Image', 'BT.group'],
        cmd
      );
  }
  assert.equal(getBindings('u').defaultId, '1');
});
test('群内登录只给私聊提示，不回显参数或启动登录', async (t) => {
  const routes = plugin.callback.register().response.current.filter((route) => route.selects.length);
  const handle = await routes[1].handler();
  const sent = [];
  t.mock.method(transport, 'message', () => ({ send: async ({ format }) => sent.push(format.value) }));
  for (const arg of ['', ' QQ', ' 微信', ' 续码 12345', ' 输码 secret-login-code']) {
    await handle({ name: 'message.create', Platform: 'test', UserId: 'u', MessageText: '/农场登录' + arg }, () => assert.fail());
    const parts = sent.pop();
    assert.equal(parts.length, 1);
    assert.equal(parts[0].type, 'Text');
    assert.match(parts[0].value, /请私聊/);
    assert.doesNotMatch(parts[0].value, /12345|secret-login-code/);
  }
  assert.equal(calls.length, 0);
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
test('农场查询、账户资产及库存分页', async () => {
  const a = accounts[0];
  const farm = await panels.getFarmData(a);
  const overview = await panels.getOverviewData(a);
  const bag = await panels.getBagData(a);
  const settings = await panels.getSettingsData(a);
  assert.equal(farm.lands.length, 24);
  assert.equal(overview.exp.pct, 50);
  assert.equal(bag.groups[0].total, 6);
  assert.equal(settings.total, 25);
  const { bag: build } = await import('../lib/features/farm/presentation/panels.js');
  const data = build(a, {
    items: Array.from({ length: 49 }, (_, i) => ({
      category: i < 20 ? 'tool' : i < 40 ? 'fruit' : 'special',
      name: '物品' + i,
      count: i + 1
    }))
  });
  const names = [1, 2, 3].flatMap((n) => bagPage(data, n).data.groups.flatMap((g) => g.items.map((i) => i.name)));
  assert.equal(names.length, 49);
  assert.equal(new Set(names).size, 49);
  assert.equal(bagPage(data, 100).page, 3);
  assert.equal(bagPage(data, 2).data.groups.flatMap((g) => g.items).length, 24);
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
test('组合消息、拆发、回执不明、拒投回退与会话失效', async (t) => {
  const sent = [];
  let receipt = [{ code: ResultCode.Ok }];
  const c = {
    e: { current: { Platform: 'qq-bot', MessageId: 'm' } },
    message: {
      send: async ({ format, replyId }) => {
        assert.equal(replyId, 'm');
        sent.push(format.value);
        return receipt;
      }
    }
  };
  const send = (active) => sendCard(c, Promise.resolve(Buffer.from('mock')), [[['刷新', '/农场概览']]], '备用', active);
  t.mock.method(delivery, 'canCombine', async () => true);
  await send();
  assert.deepEqual(
    sent.pop().map((x) => x.type),
    ['Image', 'BT.group']
  );
  delivery.canCombine.mock.mockImplementation(async () => false);
  await send();
  assert.deepEqual(
    sent.splice(0).map((v) => v.map((x) => x.type)),
    [['Image'], ['Text', 'BT.group']]
  );
  receipt = [{ code: 5000, message: 'timeout' }];
  await send();
  assert.equal(sent.splice(0).length, 1);
  receipt = [{ code: 5000, media: { stage: 'prepare' } }];
  await send();
  assert.equal(sent.length, 2);
  assert.equal(sent.pop()[0].value, '备用');
  sent.length = 0;
  await send(() => false);
  assert.equal(sent.length, 0);
  await sendCard(c, Promise.reject(new Error('模拟浏览器不可用')), [[['帮助', '/农场帮助']]], '文本');
  assert.deepEqual(
    sent[0].map((x) => x.type),
    ['Text', 'BT.group']
  );
});
test('真实路由中点击第二个农场的按钮，账号重排后仍指向原账号，解绑后拒绝', async (t) => {
  const sent = [];
  t.mock.method(transport, 'message', () => ({
    send: async ({ format }) => {
      sent.push(format.value);
      return [{ code: ResultCode.Ok }];
    }
  }));
  const routes = plugin.callback.register().response.current.filter((r) => r.selects.length);
  const run = async (index, MessageText) =>
    (await routes[index].handler())({ name: 'message.create', Platform: 'test', UserId: 'u', MessageText }, () => assert.fail(MessageText));
  await run(2, '/农场账号 默认 1');
  await run(4, '/我的农场 2');
  const actions = sent.at(-1)[1].value.flatMap((r) => r.value);
  assert.ok(actions.every((b) => b.options.autoEnter));
  const command = actions.find((b) => b.value === '背包').options.data;
  assert.equal(command, '/农场背包 ' + accountRef('u', '2'));
  writeFileSync(bindings, JSON.stringify({ users: { u: { accounts: ['2', '1'], default: '1' } } }));
  const care = actions.find((b) => b.value === '待照料').options.data;
  assert.equal(care, '/我的农场 ' + accountRef('u', '2') + ' 待照料');
  assert.ok(!actions.some((b) => b.value === '可收获'));
  await run(4, care);
  assert.equal(calls.filter(([m]) => m === 'data.lands').at(-1)[1].accountId, '2');
  const filtered = sent.at(-1)[1].value.flatMap((r) => r.value);
  assert.equal(filtered.find((b) => b.value === '刷新').options.data, care);
  assert.equal(filtered.find((b) => b.value === '全部').options.data, '/我的农场 ' + accountRef('u', '2'));
  await run(5, command);
  assert.equal(calls.filter(([m]) => m === 'data.bag').at(-1)[1].accountId, '2');
  await run(6, '/农场设置 ' + accountRef('u', '2'));
  assert.equal(calls.filter(([m]) => m === 'settings.get').at(-1)[1].accountId, '2');
  await run(2, '/农场账号 解绑 1');
  await run(5, command);
  assert.match(sent.at(-1)[0].value, /失效/);
  assert.equal(calls.filter(([m]) => m === 'data.bag').length, 1);
  await run(2, '/农场账号');
  assert.deepEqual(
    sent.at(-1).map((x) => x.type),
    ['Image', 'BT.group']
  );
});
test('翻页保留账号、去重且不超过五行', () => {
  const rows = layout(farmButtons('bag', '~abc', 2, 3));
  assert.equal(rows[0][2][1], '/农场背包 ~abc 第3页');
  assert.ok(rows.length <= 5 && rows.every((r) => r.length <= 5));
  assert.equal(layout([...rows, rows[0]]).flat().length, rows.flat().length);
});
test('QQ 登录临时上传后复核会话，过期二维码不投递', async (t) => {
  const { sendLoginQr } = await import('../lib/infrastructure/platform/cardReply.js');
  let active = true;
  const c = { e: { current: { Platform: 'qq-bot', MessageId: 'qr' } }, message: { send: async () => assert.fail('已失效') } };
  t.mock.method(delivery, 'uploadQr', async () => {
    active = false;
    return Buffer.from('demo');
  });
  assert.equal(await sendLoginQr(c, 'demo', '扫码', () => active), false);
});
test('JSXP 只接受游戏资源目录内的本地图片', async () => {
  const { img } = await import('../lib/infrastructure/engine/assets.js');
  const file = img('/game-config/seed_images_named/seed_images/20001.png');
  assert.ok(path.isAbsolute(file));
  assert.equal(img('file:///outside/fake.png'), '');
  assert.equal(img('/game-config/../foo.png'), '');
});
test('农田汇总保留引擎返回的零值，缺项按地块计算，锁地和枯死作物不参与收获', async () => {
  const { farm } = await import('../lib/features/farm/presentation/panels.js');
  const view = farm(accounts[0], {
    summary: { needWater: 0 },
    lands: [
      { locked: true, needWater: true },
      { plantName: '草莓', phaseName: '枯死', matureInSec: 0 },
      {},
      { plantName: '玉米', matureInSec: 60, needWater: true, needBug: true },
      { plantName: '豌豆', matureInSec: 120, needWeed: true }
    ]
  });
  assert.deepEqual(view.summary, { total: 5, ripe: 0, dead: 1, growing: 2, empty: 1, needWater: 0, needBug: 1, needWeed: 1 });
  assert.equal(view.nextText, '1分0秒');
  assert.equal(view.lands[1].ripe, false);
});

test('筛选保留原地号，去掉锁地、枯死作物与空地，同一地块的多项照料只计一次', async () => {
  const { farm } = await import('../lib/features/farm/presentation/panels.js');
  const view = farm(accounts[0], {
    lands: [
      { plantName: '草莓', locked: true, needWater: true },
      { plantName: '草莓', status: 'dead', needWater: true },
      { needWeed: true },
      { plantName: '玉米', matureInSec: 60, needWater: true, needBug: true },
      { id: 9, plantName: '白菜', matureInSec: 0 }
    ]
  });
  assert.deepEqual(
    view.filters.可收获.map((l) => l.id),
    [9]
  );
  assert.deepEqual(
    view.filters.待照料.map((l) => l.id),
    [4]
  );
  assert.equal(view.filters.待照料[0].careText, '缺水 有虫');
});
