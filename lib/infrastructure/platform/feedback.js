import { sendCard } from "./cardReply.js";

// src/infrastructure/platform/feedback.ts
const entries = {
	登录: "/农场登录",
	账号: "/农场账号",
	设置: "/农场设置",
	帮助: "/农场帮助",
	素材: "/农场素材",
	QQ扫码: "/农场登录 QQ",
	微信扫码: "/农场登录 微信",
	续码: "/农场登录 续码"
};
function feedback(c, text, ...actions) {
	const row = actions.map((a) => typeof a === "string" ? [a, entries[a]] : a);
	return sendCard(c, false, [row], text);
}

export { feedback };