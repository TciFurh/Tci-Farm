import { call } from "../../infrastructure/engine/client.js";
import { bind, getBindings, removeDeleted, setDefault, unbind } from "../../infrastructure/storage/bindings.js";
import { createHash } from "node:crypto";

// src/features/account/service.ts
function accountRef(uid, id) {
	return "~" + createHash("sha256").update(JSON.stringify([uid, String(id)])).digest("hex").slice(0, 16);
}
/** 引擎账号列表 + 用户绑定 */
async function userAccounts(uid) {
	if (!uid) throw new Error("无法识别用户");
	const { accounts } = await call("accounts.list");
	const byId = new Map(accounts.map((a) => [String(a.id), a]));
	const b = getBindings(uid);
	return {
		mine: b.accounts.map((id) => byId.get(id)).filter(Boolean),
		defaultId: b.defaultId
	};
}
/**
* 解析「账号序号 + 剩余参数」，序号指用户绑定列表的第 N 个。
* 不带序号时用默认账号。
*/
async function pickAccount(uid, text) {
	const { mine, defaultId } = await userAccounts(uid);
	if (!mine.length) throw new Error("你还没有绑定农场，请私聊机器人发送 /农场登录");
	const t = String(text || "").trim();
	if (t.startsWith("~")) {
		const [ref, ...args] = t.split(/\s+/);
		const account = mine.find((a) => accountRef(uid, a.id) === ref);
		if (!account) throw new Error("此卡片已失效或不属于你，请重新发送 /农场账号");
		return {
			account,
			list: mine,
			rest: args.join(" ")
		};
	}
	const m = /^(\d{1,2})(?:\s+|$)/.exec(t);
	let idx = 0;
	let rest = t;
	if (m) {
		idx = Number(m[1]) - 1;
		rest = t.slice(m[0].length).trim();
		if (!mine[idx]) throw new Error(`你只绑定了 ${mine.length} 个农场，没有第 ${m[1]} 个`);
	} else if (defaultId && mine.some((a) => String(a.id) === String(defaultId))) idx = mine.findIndex((a) => String(a.id) === String(defaultId));
	return {
		account: mine[idx],
		list: mine,
		rest
	};
}
function bindUser(uid, accountId) {
	return bind(uid, accountId);
}
function unbindUser(uid, accountId) {
	return unbind(uid, accountId);
}
function setDefaultAccount(uid, accountId) {
	return setDefault(uid, accountId);
}
async function removeAccount(id) {
	await call("accounts.remove", { id });
	removeDeleted(id);
}

export { accountRef, bindUser, pickAccount, removeAccount, setDefaultAccount, unbindUser, userAccounts };