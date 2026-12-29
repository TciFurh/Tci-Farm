import { showAccounts } from "../cards.js";
import { argsOf, ctx, sendText, uidOf } from "../../infrastructure/platform/message.js";
import { account } from "../../features/account/command.js";

// src/response/farm-account/res.ts
var res_default = async () => {
	const { e, message } = ctx();
	const uid = uidOf(e);
	if (!uid) return sendText(message, "无法识别用户");
	try {
		await account(uid, argsOf(e, "农场账号"), {
			text: (value) => sendText(message, value),
			list: (mine, id, page) => showAccounts({
				e,
				message
			}, uid, mine, id, page)
		});
	} catch (err) {
		await sendText(message, "【操作失败】" + err.message);
	}
};

export { res_default as default };