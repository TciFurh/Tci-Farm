import { Format, useEvent, useMessage } from "alemonjs";

// src/infrastructure/platform/message.ts
/** ALemonJS 适配层：事件/消息工具、账号解析与回复封装。 */
const transport = { message: () => useMessage()[0] };
function ctx() {
	const [e] = useEvent();
	return {
		e,
		message: transport.message()
	};
}
function uidOf(e) {
	return String(e?.UserId || e?.current?.UserId || e?.user_id || e?.sender?.UserId || "");
}
function textOf(e) {
	return String(e?.MessageText ?? e?.current?.MessageText ?? e?.msg ?? "");
}
/** 去掉命令前缀与命令名，返回剩余参数 */
function argsOf(e, command) {
	const text = textOf(e).trim();
	const m = new RegExp("^/" + command + "\\s*");
	return text.replace(m, "").trim();
}
async function sendText(message, text) {
	return message.send({ format: Format.create().addText(String(text)) });
}

export { argsOf, ctx, sendText, textOf, transport, uidOf };