import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'tci-engine-'));
process.env.TCI_FARM_DATA = dir;
const { EngineClient } = await import('../lib/infrastructure/engine/client.js');
after(() => rmSync(dir, { recursive: true, force: true }));
test('真实内置引擎在独立空目录启动、并发握手、查询及卸载', async (t) => {
  const client = new EngineClient();
  t.after(() => client.stop());
  const [list, progress] = await Promise.all([client.call('accounts.list'), client.call('game.levelProgress', { level: 1, exp: 0 })]);
  assert.deepEqual(list.accounts, []);
  assert.equal(typeof progress.current, 'number');
  await client.stop();
  await assert.rejects(client.call('accounts.list'), /已停止/);
});
test('异常退出自动恢复，超时清理，主动停止不重启', async (t) => {
  const runner = path.join(dir, 'test.cjs');
  writeFileSync(
    runner,
    `
 require('node:fs').appendFileSync(__dirname+'/starts','+')
 process.on('message',msg=>{
 if(msg.method==='exit')process.exit(1)
 if(msg.method==='hang')return
 process.send({type:'rpc',id:msg.id,ok:true,result:{ready:true,pid:process.pid}})
 })
 `
  );
  const client = new EngineClient(runner, 25);
  t.after(() => client.stop());
  const first = await client.call('read');
  await assert.rejects(client.call('hang', {}, 20), /超时/);
  await assert.rejects(client.call('exit'), /退出/);
  const starts = () => readFileSync(path.join(dir, 'starts'), 'utf8');
  for (let i = 0; i < 50 && starts().length < 2; i++) await wait(20);
  assert.equal(starts(), '++');
  assert.notEqual((await client.call('read')).pid, first.pid);
  await client.stop();
  await wait(120);
  assert.equal(starts(), '++');
});
