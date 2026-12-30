import { fork, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { dataRoot, engineRoot } from '@src/app/config';

export interface Account {
  id: string | number;
  name: string;
  platform?: string;
  running?: boolean;
  uin?: string;
  qq?: string;
  wxid?: string;
  avatar?: string;
  status?: { nickname?: string; uin?: string; avatarUrl?: string; level?: number };
}
type LoginResult = Account & { started: boolean; nickname?: string };
export type Settings = {
  [field: string]: unknown;
  automation?: Record<string, unknown>;
  intervals?: { farmMin?: number; farmMax?: number };
};
export interface Results {
  'accounts.list': { accounts: Account[] };
  'accounts.remove': unknown;
  'login.code': LoginResult;
  'login.wxStart': { taskId: string; qrBase64: string };
  'login.wxPoll': { status: string };
  'login.wxConfirm': LoginResult;
  'data.status': {
    status?: Record<string, unknown>;
    operations?: Record<string, number>;
    uptime?: number;
    sessionExpGained?: number;
    connection?: { connected: boolean };
  };
  'data.lands': { lands?: (Record<string, unknown> & { landInfo?: { needLevel: number } })[]; summary?: Record<string, number> };
  'data.bag': { items?: (Record<string, unknown> & { category?: string })[] };
  'game.levelProgress': { current: number; needed: number };
  'settings.get': Settings;
  'settings.save': { saved: boolean };
}
type Reply = { type: string; id: string; ok: boolean; error?: string; result: unknown };
type Completion = (error: Error | null, result?: unknown) => void;

export class EngineClient {
  private child?: ChildProcess;
  private ready?: Promise<void>;
  private restart?: NodeJS.Timeout;
  private disposed = false;
  private seq = 0;
  private pending = new Map<string, Completion>();
  constructor(
    private runner = path.join(engineRoot, 'runner.cjs'),
    private retryMs = 3000
  ) {}
  activate() {
    this.disposed = false;
  }
  private launch() {
    clearTimeout(this.restart);
    const child = fork(this.runner, [], {
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      env: { ...process.env, FARM_DATA_DIR: path.join(dataRoot, 'engine') }
    });
    this.child = child;
    child.stdout.on('data', (d) => console.log('[Tci-Farm]', String(d).trim().slice(0, 400)));
    child.stderr.on('data', (d) => console.warn('[Tci-Farm]', String(d).trim().slice(0, 400)));
    child.on('message', (msg: Reply) => {
      if (this.child !== child || msg?.type !== 'rpc') return;
      this.pending.get(msg.id)?.(msg.ok ? null : new Error(msg.error || '引擎调用失败'), msg.result);
    });
    child.once('error', (err) => this.disconnect(child, err));
    child.once('exit', (code) => this.disconnect(child, new Error('引擎已退出（code ' + code + '）')));
    return child;
  }
  private disconnect(child: ChildProcess, error: Error) {
    if (this.child !== child) return;
    this.child = undefined;
    this.ready = undefined;
    for (const finish of this.pending.values()) finish(error);
    if (child.exitCode === null && !child.signalCode) child.kill();
    if (!this.disposed)
      this.restart = setTimeout(() => {
        if (!this.disposed && !this.child) this.launch();
      }, this.retryMs);
  }
  private request(child: ChildProcess, method: string, params: object, timeout: number) {
    return new Promise<unknown>((resolve, reject) => {
      const id = String(++this.seq);
      const finish: Completion = (error, result) => {
        if (!this.pending.delete(id)) return;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result);
      };
      const timer = setTimeout(() => finish(new Error('引擎响应超时（' + method + '）')), timeout);
      this.pending.set(id, finish);
      try {
        child.send({ type: 'rpc', id, method, params }, (err) => {
          if (err) finish(err);
        });
      } catch (err) {
        finish(err);
      }
    });
  }
  async call<K extends keyof Results>(method: K, params: object = {}, timeout = 45000): Promise<Results[K]> {
    if (this.disposed) throw new Error('引擎已停止');
    const child = this.child || this.launch();
    this.ready ??= this.request(child, 'ping', {}, 90000)
      .then((reply: { ready: boolean; startError?: string }) => {
        if (!reply?.ready) throw new Error(reply?.startError || '内置引擎启动失败');
      })
      .catch((err) => {
        if (this.child === child) this.ready = undefined;
        throw err;
      });
    await this.ready;
    if (child !== this.child) throw new Error('引擎已退出');
    return this.request(child, method, params, timeout) as Promise<Results[K]>;
  }
  async stop() {
    this.disposed = true;
    clearTimeout(this.restart);
    const child = this.child;
    if (!child) return;
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
    this.disconnect(child, new Error('引擎已停止'));
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    await exited;
    clearTimeout(timer);
  }
}
export const engine = new EngineClient();
export const call: EngineClient['call'] = (method, params, timeout) => engine.call(method, params, timeout);
