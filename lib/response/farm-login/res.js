import { sendLoginQr } from "../../infrastructure/platform/cardReply.js";
import { showGuide } from "../cards.js";
import { argsOf, ctx, sendText, uidOf } from "../../infrastructure/platform/message.js";
import { login } from "../../features/login/command.js";

// src/response/farm-login/res.ts
var res_default = async () => {
	const { e, message } = ctx();
	if (e.current.name !== "private.message.create") return sendText(message, "请私聊机器人发送 /农场登录。请勿在群内发送登录码或二维码。");
	const uid = uidOf(e);
	if (!uid) return sendText(message, "无法识别用户");
	try {
		const arg = argsOf(e, "农场登录");
		if (!arg) return showGuide({
			e,
			message
		}, "login");
		await login(uid, arg, {
			text: (value) => sendText(message, value),
			image: (data, caption, active) => sendLoginQr({
				e,
				message
			}, data, caption, active)
		});
	} catch (err) {
		await sendText(message, "【操作失败】" + err.message);
	}
};

export { res_default as default };