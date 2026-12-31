import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const cwd = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'tci-storage-'));
process.chdir(dir);
process.env.TCI_FARM_DATA = dir;
process.env.CFG_PATH = join(dir, 'alemon.config.yaml');
writeFileSync(process.env.CFG_PATH, 'db:\n  filesDir: custom-files\n');
const { getConfig } = await import('alemonjs');
const legacy = join(dir, 'bindings.json');
const scope = createHash('sha256').update(dir).digest('hex').slice(0, 16);
const root = join(dir, 'custom-files/tci-farm', scope);
const file = join(root, 'bindings.json');
const fixture = JSON.stringify({ users: { u: { accounts: [2, '1'], default: 1 }, v: { accounts: ['2'], default: '2' } } });
const storage = '../lib/infrastructure/storage/bindings.js';
const { getBindings, bind, unbind, removeDeleted, setDefault, listUsers, deleteAccount, closeBindings, activateBindings } = await import(
  storage
);

const { engine } = await import('../lib/infrastructure/engine/client.js');
const archives = () => readdirSync(dir).filter((name) => name.startsWith('bindings.json.migrated-'));
beforeEach(() => {
  activateBindings();
  for (const name of archives()) rmSync(join(dir, name));
  rmSync(root, { recursive: true, force: true });
  rmSync(legacy, { force: true });
});
after(() => {
  getConfig().dispose();
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
});

test('首次读取迁移旧绑定，保留顺序、默认项和原文件，重载不恢复已删除的授权', async () => {
  writeFileSync(legacy, fixture);
  assert.deepEqual(await getBindings('u'), { accounts: ['2', '1'], defaultId: '1' });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).users.v.default, '2');
  await removeDeleted(2);
  await unbind('u', 1);
  assert.equal(existsSync(legacy), false);
  assert.equal(archives().length, 1);
  assert.equal(readFileSync(join(dir, archives()[0]), 'utf8'), fixture);
  const reloaded = await import(storage + '?reload');
  assert.deepEqual(Object.keys(await reloaded.listUsers()), []);
  assert.deepEqual(readdirSync(root), ['bindings.json']);
});

test('旧文件损坏、新文件损坏或目录不可用均不覆盖，恢复后可继续读写', async () => {
  writeFileSync(legacy, '{"users":{"u":{"accounts":false}}}');
  await assert.rejects(bind('u', 9), /格式错误/);
  assert.equal(existsSync(file), false);
  writeFileSync(legacy, fixture);
  mkdirSync(root, { recursive: true });
  writeFileSync(file, '{');
  await assert.rejects(bind('u', 9));
  assert.equal(readFileSync(file, 'utf8'), '{');
  rmSync(root, { recursive: true });
  writeFileSync(root, 'blocked');
  await assert.rejects(bind('u', 9));
  assert.equal(readFileSync(legacy, 'utf8'), fixture);
  rmSync(root);
  assert.deepEqual((await bind('u', 9)).accounts, ['2', '1', '9']);
});

test('并发绑定、切换默认、解绑串行生效，单次失败及取消不阻塞队列', async () => {
  const cancelled = new AbortController();
  const writes = Array.from({ length: 12 }, (_, i) => bind('u', i + 1));
  const skipped = bind('u', 99, cancelled.signal);
  cancelled.abort();
  await Promise.all([
    ...writes,
    assert.rejects(skipped, { name: 'AbortError' }),
    assert.rejects(setDefault('u', 77)),
    bind('v', 5),
    setDefault('u', 7),
    unbind('u', 4),
    bind('u', 5)
  ]);
  assert.deepEqual(await getBindings('u'), { accounts: ['1', '2', '3', '5', '6', '7', '8', '9', '10', '11', '12'], defaultId: '7' });
  assert.deepEqual((await listUsers()).v.accounts, ['5']);
  assert.equal(existsSync(legacy), false);
  assert.deepEqual(readdirSync(root), ['bindings.json']);
});

test('原子替换失败时保留上次写入并清除暂存文件', async (t) => {
  await bind('u', 1);
  const rename = t.mock.method(fs, 'rename', async () => {
    throw Error('rename failed');
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(bind('u', 2), /rename failed/);
  } finally {
    rename.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(readdirSync(root), ['bindings.json']);
  assert.deepEqual((await getBindings('u')).accounts, ['1']);
  assert.deepEqual((await bind('u', 3)).accounts, ['1', '3']);
});

// FileStore 使用具名 fs 导入，故障注入和还原时都同步 ESM 绑定。
async function withRename(t, intercept, run) {
  const original = fs.rename;
  const mock = t.mock.method(fs, 'rename', (from, to) => intercept(() => original(from, to), to));
  syncBuiltinESMExports();
  try {
    await run();
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
}

test('旧版已导入但未归档时以新表为准，删除目标文件也不恢复授权', async () => {
  await bind('u', 3);
  writeFileSync(legacy, fixture);
  assert.deepEqual((await getBindings('u')).accounts, ['3']);
  assert.equal(archives().length, 1);
  await unbind('u', 3);
  rmSync(file);
  assert.deepEqual(Object.keys(await (await import(storage + '?lost')).listUsers()), []);
});

test('归档失败时阻止修改，下一次读取完成归档且不覆盖目标', async (t) => {
  writeFileSync(legacy, fixture);
  await withRename(
    t,
    (commit, to) => {
      if (to.includes('.migrated-')) throw Error('archive failed');
      return commit();
    },
    async () => {
      await assert.rejects(unbind('u', 1), /archive failed/);
      assert.equal(readFileSync(legacy, 'utf8'), fixture);
      assert.ok(existsSync(file));
    }
  );
  await unbind('u', 1);
  assert.equal(archives().length, 1);
  rmSync(file);
  assert.deepEqual((await getBindings('u')).accounts, []);
});

test('非法默认值和账号不导入，去重后保留顺序并修正失效默认项', async () => {
  for (const user of [
    { accounts: ['7'], default: {} },
    { accounts: [''] },
    { accounts: [null] },
    { accounts: [true] },
    { accounts: [1.5] }
  ]) {
    writeFileSync(legacy, JSON.stringify({ users: { u: user } }));
    await assert.rejects(getBindings('u'), /格式错误/);
    assert.equal(existsSync(file), false);
    assert.equal(archives().length, 0);
  }
  writeFileSync(legacy, JSON.stringify({ users: { u: { accounts: [2, '1', '2'], default: 42 } } }));
  assert.deepEqual(await getBindings('u'), { accounts: ['2', '1'], defaultId: '2' });
  await assert.rejects(bind('u', '  '), /格式错误/);
});

test('两个模块交错读改写不会覆盖解绑，跨模块读等待前序写入', async (t) => {
  const second = await import(storage + '?parallel');
  await bind('u', 7);
  const entered = Promise.withResolvers(),
    resume = Promise.withResolvers();
  await withRename(
    t,
    async (commit) => {
      entered.resolve();
      await resume.promise;
      await commit();
    },
    async () => {
      const slow = bind('u', 8);
      await entered.promise;
      const next = second.unbind('u', 7);
      const read = second.getBindings('u');
      await new Promise((resolve) => setImmediate(resolve));
      resume.resolve();
      await Promise.all([slow, next]);
      assert.deepEqual(await read, { accounts: ['8'], defaultId: '8' });
      assert.deepEqual(await getBindings('u'), await read);
    }
  );
});

test('重命名期间取消登录或卸载会回滚，关闭后禁止写入，重新激活可用', async (t) => {
  await bind('u', 7);
  for (const dispose of [false, true]) {
    const controller = new AbortController();
    let closing;
    let once = true;
    await withRename(
      t,
      async (commit) => {
        if (once) {
          once = false;
          if (dispose) closing = closeBindings();
          else controller.abort();
        }
        return commit();
      },
      async () => {
        await assert.rejects(bind('u', 8, controller.signal), { name: 'AbortError' });
        await closing;
      }
    );
    if (dispose) {
      await assert.rejects(bind('u', 9), { name: 'AbortError' });
      activateBindings();
    }
    assert.deepEqual(await getBindings('u'), { accounts: ['7'], defaultId: '7' });
  }
});

test('删除前写入失败不会调用引擎，删除请求失败保留原授权', async (t) => {
  await bind('u', 7);
  const rpc = t.mock.method(engine, 'call', async (method) => {
    if (method === 'accounts.list') return { accounts: [{ id: 7 }] };
    throw Error('RPC failed');
  });
  await withRename(
    t,
    () => {
      throw Error('disk full');
    },
    async () => {
      await assert.rejects(deleteAccount('u', 7), /disk full/);
    }
  );
  assert.equal(rpc.mock.callCount(), 0);
  await assert.rejects(deleteAccount('u', 7), /未能确认/);
  assert.deepEqual((await getBindings('u')).accounts, ['7']);
  assert.equal(JSON.parse(readFileSync(file)).pendingRemoval, undefined);
});

test('引擎删除后落盘失败，重载核对并清理所有用户，不重放删除或误清其他绑定', async (t) => {
  writeFileSync(legacy, fixture);
  await getBindings('u');
  let removed = 0,
    offline = true;
  t.mock.method(engine, 'call', async (method) => {
    if (method === 'accounts.remove') {
      removed++;
      return {};
    }
    if (offline) throw Error('offline');
    return { accounts: [] };
  });
  await withRename(
    t,
    (commit) => {
      if (removed) throw Error('disk full');
      return commit();
    },
    async () => {
      await assert.rejects(deleteAccount('u', '2'), /引擎账号已删除.*待重试/);
    }
  );
  const next = await import(storage + '?recover');
  await assert.rejects(next.getBindings('u'), /offline/);
  assert.equal(JSON.parse(readFileSync(file)).pendingRemoval, '2');
  offline = false;
  assert.deepEqual(await next.getBindings('u'), { accounts: ['1'], defaultId: '1' });
  assert.deepEqual((await next.getBindings('v')).accounts, []);
  assert.equal(removed, 1);
  assert.equal(JSON.parse(readFileSync(file)).pendingRemoval, undefined);
});

test('输码、QQ、微信登录后写盘失败均单独提示，临时故障仅重试绑定', async (t) => {
  const { login } = await import('../lib/features/login/command.js');
  const { qqLogin } = await import('../lib/infrastructure/engine/qq.js');
  const results = [];
  const reply = {
    progress: async () => {},
    image: async () => true,
    text: async (value, reason) => results.push([value, reason]),
    result: async () => results.push(['success'])
  };
  let saves = 0;
  t.mock.method(qqLogin, 'startQrLogin', async () => ({ status: 'success', taskId: 'stub' }));
  t.mock.method(qqLogin, 'completeQrLogin', async () => ({ uin: '12123', code: 'stub' }));
  t.mock.method(engine, 'call', async (method) => {
    if (method === 'accounts.list') return { accounts: [] };
    if (method === 'login.wxStart') return { taskId: 'stub', qrBase64: 'stub' };
    if (method === 'login.wxPoll') return { status: 'authorized' };
    saves++;
    return { id: '5', name: '农场', started: true };
  });
  await withRename(
    t,
    () => {
      throw Object.assign(Error('disk full'), { code: 'ENOSPC' });
    },
    async () => {
      for (const arg of ['输码 0123456789', 'QQ', '微信']) {
        await login('u', arg, reply);
        const [text, reason] = results.at(-1);
        assert.equal(reason, 'binding');
        assert.match(text, /引擎已保存.*绑定保存失败/);
        assert.doesNotMatch(text, /重新扫码|disk full/);
        assert.deepEqual((await getBindings('u')).accounts, []);
      }
    }
  );
  assert.equal(results.length, 3);
  assert.equal(saves, 3);
  let attempts = 0;
  await withRename(
    t,
    (commit, to) => {
      // FileStore 也会重命名中间文件，只在提交绑定表时模拟占用。
      if (basename(to) !== 'bindings.json') return commit();
      if (++attempts === 1) throw Object.assign(Error('busy'), { code: 'EBUSY' });
      return commit();
    },
    async () => login('u', '输码 0123456789', reply)
  );
  assert.equal(attempts, 2);
  assert.equal(saves, 4);
  assert.deepEqual(results.at(-1), ['success']);
  assert.deepEqual((await getBindings('u')).accounts, ['5']);
});
