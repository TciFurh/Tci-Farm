import { dataRoot } from "../../app/config.js";
import { call } from "../engine/client.js";
import { getConfigValue } from "alemonjs";
import { createFileStore } from "@alemonjs/db";
import { createHash, randomUUID } from "node:crypto";
import { lstat, readFile, rename } from "node:fs/promises";
import path from "node:path";

// src/infrastructure/storage/bindings.ts
const file = (process.env.TCI_FARM_DATA ? createHash("sha256").update(dataRoot).digest("hex").slice(0, 16) + "/" : "") + "bindings.json";
const legacy = path.join(dataRoot, "bindings.json");
const symbol = Symbol.for("tci-farm.bindingQueues.v1");
const queues = globalThis[symbol] ??= /* @__PURE__ */ new Map();
let session = new AbortController();
let storage;
let draining = Promise.resolve();
function open$1() {
	const config = getConfigValue();
	const db = config?.db || config?.["@alemonjs/db"];
	return {
		store: createFileStore("tci-farm"),
		target: path.resolve(db?.filesDir || "data/files", "tci-farm", file)
	};
}
function activateBindings() {
	if (session.signal.aborted) session = new AbortController();
}
async function closeBindings() {
	session.abort();
	storage = void 0;
	await draining;
}
function idOf(value) {
	if ((typeof value !== "string" || !value.trim() || value.trim() !== value) && !Number.isSafeInteger(value)) throw Error("账号绑定文件格式错误");
	return String(value);
}
function parse(raw) {
	const data = JSON.parse(raw);
	const users = data?.users;
	if (!users || typeof users !== "object" || Array.isArray(users)) throw Error("账号绑定文件格式错误");
	Object.setPrototypeOf(users, null);
	for (const [uid, user] of Object.entries(users)) {
		if (!uid.trim() || uid.trim() !== uid || !Array.isArray(user?.accounts)) throw Error("账号绑定文件格式错误");
		user.accounts = [...new Set(user.accounts.map(idOf))];
		const selected = user.default == null || user.default === "" ? "" : idOf(user.default);
		user.default = user.accounts.includes(selected) ? selected : user.accounts[0] || "";
		if (!user.accounts.length) delete users[uid];
	}
	if (data.pendingRemoval !== void 0) data.pendingRemoval = idOf(data.pendingRemoval);
	return data;
}
async function write(store, data, signal) {
	const temp = file + "." + randomUUID() + ".tmp";
	try {
		await store.writeFile(temp, JSON.stringify(data, null, 2));
		signal?.throwIfAborted();
		await store.rename(temp, file);
	} catch (error) {
		await store.unlink(temp).catch(() => {});
		throw error;
	}
}
async function read(store) {
	let data;
	try {
		data = parse(await store.readFile(file, "utf8"));
	} catch (err) {
		if (err.code !== "ENOENT") throw err;
	}
	const info = await lstat(legacy).catch((err) => {
		if (err.code !== "ENOENT") throw err;
		return null;
	});
	if (info) {
		if (!info.isFile()) throw Error("旧绑定文件不是普通文件，请检查数据目录");
		if (!data) {
			data = parse(await readFile(legacy, "utf8"));
			await write(store, data);
		}
		await rename(legacy, legacy + ".migrated-" + randomUUID());
	}
	if (!data) return { users: Object.create(null) };
	if (data.pendingRemoval) {
		const id = data.pendingRemoval;
		const { accounts } = await call("accounts.list");
		if (!accounts.some((account) => String(account.id) === id)) dropAll(data, id);
		delete data.pendingRemoval;
		await write(store, data);
	}
	return data;
}
async function access(run, external) {
	const signal = external ? AbortSignal.any([session.signal, external]) : session.signal;
	signal.throwIfAborted();
	const { target, store } = storage ??= open$1();
	const operation = (queues.get(target) ?? Promise.resolve()).then(async () => {
		signal.throwIfAborted();
		const data = await read(store);
		signal.throwIfAborted();
		return run(data, store, signal);
	});
	const done = operation.then(() => {}, () => {});
	queues.set(target, done);
	draining = done;
	done.then(() => {
		if (queues.get(target) === done) queues.delete(target);
	});
	return operation;
}
function change(update, external) {
	return access(async (data, store, signal) => {
		const before = structuredClone(data);
		const result = update(data);
		try {
			await write(store, data, signal);
		} catch (err) {
			if (!external || ![
				"EBUSY",
				"EMFILE",
				"EAGAIN",
				"EINTR"
			].includes(err.code)) throw err;
			signal.throwIfAborted();
			await write(store, data, signal);
		}
		if (signal.aborted) {
			await write(store, before);
			signal.throwIfAborted();
		}
		return result;
	}, external);
}
function key(uid) {
	const value = String(uid || "").trim();
	if (!value) throw Error("无法识别用户");
	return value;
}
function view(data, uid) {
	const user = data.users[key(uid)];
	return {
		accounts: user?.accounts ?? [],
		defaultId: user?.default ?? ""
	};
}
function listUsers() {
	return access((data) => data.users);
}
function getBindings(uid) {
	return access((data) => view(data, uid));
}
function bind(uid, accountId, signal) {
	return change((data) => {
		const user = data.users[key(uid)] ??= {
			accounts: [],
			default: ""
		};
		const id = idOf(accountId);
		if (!user.accounts.includes(id)) user.accounts.push(id);
		user.default ||= id;
		return view(data, uid);
	}, signal);
}
function drop(data, k, id) {
	const user = data.users[k];
	if (!user) return;
	user.accounts = user.accounts.filter((value) => value !== id);
	if (user.default === id) user.default = user.accounts[0] || "";
	if (!user.accounts.length) delete data.users[k];
}
function dropAll(data, id) {
	for (const k of Object.keys(data.users)) drop(data, k, id);
}
function unbind(uid, accountId) {
	return change((data) => {
		drop(data, key(uid), idOf(accountId));
		return view(data, uid);
	});
}
function setDefault(uid, accountId) {
	return change((data) => {
		const user = data.users[key(uid)];
		const id = idOf(accountId);
		if (!user?.accounts.includes(id)) throw Error("该账号不在你的绑定里");
		user.default = id;
		return view(data, uid);
	});
}
function removeDeleted(accountId) {
	return change((data) => dropAll(data, idOf(accountId)));
}
function deleteAccount(uid, accountId) {
	return access(async (data, store, signal) => {
		const id = idOf(accountId);
		if (!view(data, uid).accounts.includes(id)) throw Error("该绑定已失效，请重新选择农场");
		data.pendingRemoval = id;
		await write(store, data, signal);
		signal.throwIfAborted();
		try {
			await call("accounts.remove", { id: accountId });
		} catch {
			throw Error("未能确认引擎删除结果，请刷新农场账号核对。");
		}
		dropAll(data, id);
		delete data.pendingRemoval;
		try {
			await write(store, data);
		} catch {
			throw Error("引擎账号已删除，绑定清理待重试。请检查存储后刷新农场账号。");
		}
	});
}

export { activateBindings, bind, closeBindings, deleteAccount, getBindings, listUsers, removeDeleted, setDefault, unbind };