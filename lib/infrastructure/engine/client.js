import { dataRoot, engineRoot } from "../../app/config.js";
import path from "node:path";
import { fork } from "node:child_process";

// src/infrastructure/engine/client.ts
var EngineClient = class {
	runner;
	retryMs;
	child;
	ready;
	restart;
	disposed = false;
	seq = 0;
	pending = /* @__PURE__ */ new Map();
	constructor(runner = path.join(engineRoot, "runner.cjs"), retryMs = 3e3) {
		this.runner = runner;
		this.retryMs = retryMs;
	}
	activate() {
		this.disposed = false;
	}
	launch() {
		clearTimeout(this.restart);
		const child = fork(this.runner, [], {
			stdio: [
				"ignore",
				"pipe",
				"pipe",
				"ipc"
			],
			env: {
				...process.env,
				FARM_DATA_DIR: path.join(dataRoot, "engine")
			}
		});
		this.child = child;
		child.stdout.on("data", (d) => console.log("[Tci-Farm]", String(d).trim().slice(0, 400)));
		child.stderr.on("data", (d) => console.warn("[Tci-Farm]", String(d).trim().slice(0, 400)));
		child.on("message", (msg) => {
			if (this.child !== child || msg?.type !== "rpc") return;
			this.pending.get(msg.id)?.(msg.ok ? null : new Error(msg.error || "引擎调用失败"), msg.result);
		});
		child.once("error", (err) => this.disconnect(child, err));
		child.once("exit", (code) => this.disconnect(child, /* @__PURE__ */ new Error("引擎已退出（code " + code + "）")));
		return child;
	}
	disconnect(child, error) {
		if (this.child !== child) return;
		this.child = void 0;
		this.ready = void 0;
		for (const finish of this.pending.values()) finish(error);
		if (child.exitCode === null && !child.signalCode) child.kill();
		if (!this.disposed) this.restart = setTimeout(() => {
			if (!this.disposed && !this.child) this.launch();
		}, this.retryMs);
	}
	request(child, method, params, timeout) {
		return new Promise((resolve, reject) => {
			const id = String(++this.seq);
			const finish = (error, result) => {
				if (!this.pending.delete(id)) return;
				clearTimeout(timer);
				if (error) reject(error);
				else resolve(result);
			};
			const timer = setTimeout(() => finish(/* @__PURE__ */ new Error("引擎响应超时（" + method + "）")), timeout);
			this.pending.set(id, finish);
			try {
				child.send({
					type: "rpc",
					id,
					method,
					params
				}, (err) => {
					if (err) finish(err);
				});
			} catch (err) {
				finish(err);
			}
		});
	}
	async call(method, params = {}, timeout = 45e3) {
		if (this.disposed) throw new Error("引擎已停止");
		const child = this.child || this.launch();
		this.ready ??= this.request(child, "ping", {}, 9e4).then((reply) => {
			if (!reply?.ready) throw new Error(reply?.startError || "内置引擎启动失败");
		}).catch((err) => {
			if (this.child === child) this.ready = void 0;
			throw err;
		});
		await this.ready;
		if (child !== this.child) throw new Error("引擎已退出");
		return this.request(child, method, params, timeout);
	}
	async stop() {
		this.disposed = true;
		clearTimeout(this.restart);
		const child = this.child;
		if (!child) return;
		const exited = new Promise((resolve) => child.once("exit", () => resolve()));
		this.disconnect(child, /* @__PURE__ */ new Error("引擎已停止"));
		const timer = setTimeout(() => child.kill("SIGKILL"), 3e3);
		await exited;
		clearTimeout(timer);
	}
};
const engine = new EngineClient();
const call = (method, params, timeout) => engine.call(method, params, timeout);

export { EngineClient, call, engine };