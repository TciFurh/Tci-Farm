import { call } from "../../infrastructure/engine/client.js";
import { bindUser } from "../account/service.js";
import { qqNumber, renewalTarget, saveQqAccount } from "./service.js";
import { qqLogin } from "../../infrastructure/engine/qq.js";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";

// src/features/login/command.ts
let controller = new AbortController();
function activateLogin() {
	if (controller.signal.aborted) controller = new AbortController();
}
function stopLogin() {
	controller.abort();
	qqLogin.stopTemp();
}
let qqBusy = false;
async function withQqSession(message, run) {
	if (qqBusy) return message.text("已有 QQ 登录任务进行中，请稍后重试");
	qqBusy = true;
	try {
		return await run();
	} finally {
		qqBusy = false;
		qqLogin.stopTemp();
	}
}
async function login(uid, arg, message) {
	if (/^(微信|wx|wechat)$/i.test(arg)) return loginWx(uid, message);
	const m = /^(?:输码|code)\s+(\S{8,})$/.exec(arg);
	if (m) return loginCode(uid, message, m[1]);
	if (/^(?:qq|扫码)(?:\s+.*)?$/i.test(arg)) return withQqSession(message, () => loginQQ(uid, message));
	if (/^(?:续码|快登|renew)(?:\s+.*)?$/i.test(arg)) return withQqSession(message, () => loginRenew(uid, message, arg));
	return message.text("code 太短或格式不对：请发 /农场登录 输码 <完整code>");
}
async function finishLogin(uid, message, account, notice, signal) {
	if (signal.aborted) return;
	try {
		await bindUser(uid, account.id, signal);
	} catch {
		if (signal.aborted) return;
		return message.text("引擎已保存农场账号，但绑定保存失败。请勿重复登录，请联系机器人主人检查存储空间和写入权限，恢复绑定后查看 /农场账号。", "binding");
	}
	if (!signal.aborted) return message.result(account, notice, () => !signal.aborted);
}
async function loginCode(uid, message, code) {
	const signal = controller.signal;
	await message.progress("正在登录并启动挂机…（code 有过期时间，过期需重新输码）");
	try {
		if (signal.aborted) return;
		const name = `农场${randomBytes(3).toString("hex")}`;
		return finishLogin(uid, message, await call("login.code", {
			name,
			code,
			platform: "qq"
		}), "QQ 登录成功", signal);
	} catch {
		return message.text("登录失败，请重新扫码或使用新的登录码。");
	}
}
async function loginQQ(uid, message) {
	const signal = controller.signal;
	let start;
	try {
		start = await qqLogin.startQrLogin();
	} catch (err) {
		return message.text(`【添加失败】未拿到登录二维码\n· ${err.message}\n· 可稍后重发 /农场登录 QQ`);
	}
	if (signal.aborted) return;
	if (start.status === "success") return finishQq(uid, message, start.taskId, signal);
	if (await message.image(start.qrBase64, "\n请用手机 QQ 扫码授权。180 秒内有效，请勿转发。", () => !signal.aborted) === false) return;
	for (let i = 0; i < 90; i++) {
		try {
			await setTimeout(2e3, void 0, { signal });
		} catch {
			return;
		}
		let r;
		try {
			r = await qqLogin.pollQrLogin(start.taskId);
		} catch (err) {
			return message.text(`【扫码中断】${err.message}`);
		}
		if (signal.aborted) return;
		if (r.status === "waiting" || r.status === "scanned") continue;
		if (r.status === "success") return finishQq(uid, message, start.taskId, signal);
		if (r.status === "expired") return message.text("二维码已过期，请重新 /农场登录 QQ");
		if (r.status === "cancelled") return message.text("已取消扫码");
		if (r.status === "failed") return message.text(`【登录失败】${r.error || "腾讯返回失败，请重试"}`);
	}
	return message.text("扫码超时，请重新 /农场登录 QQ");
}
async function finishQq(uid, message, taskId, signal) {
	let cred;
	try {
		cred = await qqLogin.completeQrLogin(taskId);
	} catch (err) {
		return message.text(`【登录失败】${err.message}`);
	}
	if (signal.aborted) return;
	if (!cred.uin) return message.text("【登录失败】未获取到 QQ 号，请重试 /农场登录 QQ");
	await message.progress(`已确认登录：${cred.nickname || cred.uin}（${cred.uin}），正在写入农场账号…`);
	try {
		return finishLogin(uid, message, await saveQqAccount(cred.code, cred.uin, cred.nickname, signal), "QQ 登录成功", signal);
	} catch (err) {
		return message.text(`【登录失败】${err.message}`);
	}
}
async function loginRenew(uid, message, arg) {
	const signal = controller.signal;
	let target;
	try {
		target = await renewalTarget(uid, arg);
	} catch (err) {
		return message.text(err.message);
	}
	const uin = qqNumber(target);
	await message.progress(`正在用 QQ ${uin} 快登续码…（临时登录，取码后立即退出）`);
	let cred;
	try {
		if (signal.aborted) return;
		cred = await qqLogin.quickRenew(uin);
	} catch (err) {
		return message.text(`【快登续码失败 · ${uin}】\n· 原因：${err.message}\n· 请重新 /农场登录 QQ 扫码，并在手机 QQ 确认页勾选「下次登录无需确认」`);
	}
	try {
		if (cred.uin && String(cred.uin) !== uin) throw new Error("续码账号不匹配");
		if (signal.aborted) return;
		const current = await renewalTarget(uid, "续码 " + uin);
		if (String(current.id) !== String(target.id)) throw new Error("绑定已变更，请重新续码");
		const r = await saveQqAccount(cred.code, uin, cred.nickname, signal, current);
		if (signal.aborted) return;
		if (String(r.id) !== String(target.id)) throw new Error("返回账号与续码账号不一致");
		return message.result(r, "快登续码完成", () => !signal.aborted);
	} catch (err) {
		return message.text(`【续码写入失败】${err.message}`);
	}
}
function wxError(message) {
	return String(message).replace(/#(?=农场登录 微信)/g, "/");
}
async function loginWx(uid, message) {
	const signal = controller.signal;
	let start;
	try {
		start = await call("login.wxStart", {}, 6e4);
	} catch (err) {
		return message.text(`【二维码生成失败】${wxError(err.message)}`);
	}
	if (signal.aborted) return;
	if (await message.image(start.qrBase64, "\n请用微信扫码授权。2 分钟内有效，请勿转发。", () => !signal.aborted) === false) return;
	for (let i = 0; i < 60; i++) {
		try {
			await setTimeout(2e3, void 0, { signal });
		} catch {
			return;
		}
		let r;
		try {
			r = await call("login.wxPoll", { taskId: start.taskId });
		} catch (err) {
			return message.text(`【扫码中断】${wxError(err.message)}`);
		}
		if (signal.aborted) return;
		if (r.status === "waiting" || r.status === "scanned") continue;
		if (r.status === "authorized") try {
			return finishLogin(uid, message, await call("login.wxConfirm", { taskId: start.taskId }, 9e4), "微信登录成功", signal);
		} catch (err) {
			return message.text(`【登录确认失败】${wxError(err.message)}`);
		}
		if (r.status === "expired") return message.text("二维码已过期，请重新 /农场登录 微信");
		if (r.status === "cancelled") return message.text("已取消扫码");
	}
	return message.text("扫码超时，请重新 /农场登录 微信");
}

export { activateLogin, login, stopLogin };