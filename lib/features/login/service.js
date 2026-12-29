import { call } from "../../infrastructure/engine/client.js";
import { userAccounts } from "../account/service.js";

// src/features/login/service.ts
const qqNumber = (a) => String(a.uin || a.qq || a.status?.uin || "");
async function renewalTarget(uid, arg) {
	const { mine } = await userAccounts(uid);
	const list = mine.filter((a) => (a.platform || "qq") === "qq");
	const requested = arg.trim().split(/\s+/).slice(1).join(" ");
	if (requested && !/^\d{5,12}$/.test(requested)) throw new Error("请使用 /农场登录 续码 [QQ号]");
	if (requested) {
		const match = list.find((a) => qqNumber(a) === requested);
		if (!match) throw new Error("该 QQ 未绑定到你的农场，请先扫码登录");
		return match;
	}
	const offline = list.filter((a) => !a.running);
	if (offline.length > 1) throw new Error("有多个离线 QQ 账号，请指定：/农场登录 续码 <QQ号>\n" + offline.map((a) => "· " + a.name + "（" + qqNumber(a) + "）").join("\n"));
	const target = offline[0] || (list.length === 1 ? list[0] : null);
	if (!target || !qqNumber(target)) throw new Error("未找到可续码的 QQ 账号，请发 /农场登录 续码 <QQ号>");
	return target;
}
async function saveQqAccount(code, uin, nickname, signal, target) {
	const list = target ? [target] : (await call("accounts.list")).accounts || [];
	signal.throwIfAborted();
	const exist = list.find((a) => (a.platform || "qq") === "qq" && qqNumber(a) === String(uin));
	const payload = {
		name: exist?.name || nickname || "QQ" + uin,
		code,
		platform: "qq",
		uin: String(uin),
		...exist ? { id: String(exist.id) } : {}
	};
	return call("login.code", payload, 9e4);
}

export { qqNumber, renewalTarget, saveQqAccount };