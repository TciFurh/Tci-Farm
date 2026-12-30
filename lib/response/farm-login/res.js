import { delayedProgress } from "../../infrastructure/platform/progress.js";
import { sendLoginQr } from "../../infrastructure/platform/cardReply.js";
import { feedback, publicError } from "../../infrastructure/platform/feedback.js";
import { showGuide, showOverview } from "../cards.js";
import { argsOf, ctx, sendText, uidOf } from "../../infrastructure/platform/message.js";
import { login } from "../../features/login/command.js";
import { getBindings } from "../../infrastructure/storage/bindings.js";

// src/response/farm-login/res.ts
var res_default = async () => {
	const c = ctx(), { e, message } = c;
	if (e.current.name !== "private.message.create") return sendText(message, "请私聊机器人发送 /农场登录。请勿在群内发送登录码或二维码。");
	const uid = uidOf(e);
	if (!uid) return sendText(message, "无法识别用户");
	const arg = argsOf(e, "农场登录");
	if (!arg) return showGuide(c, "login");
	const retry = /^(微信|wx|wechat)$/i.test(arg) ? "微信扫码" : "QQ扫码";
	const progress = delayedProgress((value) => sendText(message, value));
	try {
		await login(uid, arg, {
			progress: progress.start,
			text: async (value, reason) => {
				await progress.stop();
				if (reason === "binding") return feedback(c, value, "账号");
				return feedback(c, publicError(value, "登录未完成，请重新扫码。"), retry, "登录");
			},
			result: async (account, notice, active) => {
				await progress.stop();
				if (!active()) return;
				if (!account.started) return feedback(c, "账号已保存，但启动失败。请重新登录并检查在线状态。", retry, "账号");
				const bound = async () => (await getBindings(uid)).accounts.includes(String(account.id)) && active();
				if (!await bound()) return;
				await showOverview(c, uid, account, notice, bound);
			},
			image: (data, caption, active) => sendLoginQr(c, data, caption, active, retry === "微信扫码" ? "/农场登录 微信" : "/农场登录 QQ")
		});
	} catch (err) {
		await progress.stop();
		await feedback(c, "【操作失败】" + publicError(err), "登录", "账号");
	} finally {
		await progress.stop();
	}
};

export { res_default as default };