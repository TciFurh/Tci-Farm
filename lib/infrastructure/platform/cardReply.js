import { Format, ResultCode, useMedia } from "alemonjs";

// src/infrastructure/platform/cardReply.ts
function layout(actions) {
	const seen = /* @__PURE__ */ new Set(), out = [];
	for (const group of actions) {
		let row = [], size = 0;
		for (const [title, command] of group) {
			if (!command.trim() || seen.has(command)) continue;
			seen.add(command);
			const label = Array.from(title.trim()).slice(0, 8).join("");
			if (row.length === 5 || size + Array.from(label).length > 8) {
				out.push(row);
				row = [];
				size = 0;
			}
			row.push([label, command]);
			size += Array.from(label).length;
		}
		if (row.length) out.push(row);
	}
	if (out.length > 5) throw new RangeError("操作过多，请分页");
	return out;
}
const delivery = { async uploadQr(e, data) {
	const [media] = useMedia(e.current);
	const result = await media.upload({
		type: "image",
		usage: "message",
		data
	});
	return result.code === ResultCode.Ok ? result.data : null;
} };
function buttons(actions) {
	const rows = layout(actions);
	const keyboard = Format.createButtonGroup();
	rows.forEach((row, i) => {
		keyboard.addRow();
		for (const [label, data] of row) {
			const link = data.startsWith("https://");
			keyboard.addButton(label, data, {
				type: link ? "link" : "command",
				autoEnter: !link,
				style: i ? "gray" : "blue",
				rawData: {}
			});
		}
	});
	return rows.length ? keyboard : void 0;
}
function rejectedBeforeDelivery(result) {
	const media = result.media;
	return media?.stage === "prepare" || media && "rejectedBeforeDelivery" in media && media.rejectedBeforeDelivery || result.message === "媒体上传失败";
}
async function sendCard({ e, message }, rendered, actions, fallback, active = () => true, caption = "") {
	const keyboard = buttons(e.current.name === "message.create" ? actions.map((row) => row.map(([label, cmd]) => [cmd === "/农场登录" ? "私聊登录" : label, cmd])) : actions);
	const send = async (format) => {
		if (!await active()) return;
		if (keyboard) format.addButtonGroup(keyboard);
		return message.send({
			format,
			replyId: e.current.MessageId
		});
	};
	const image = rendered && await rendered.catch((err) => {
		console.warn("[Tci-Farm] 卡片渲染失败", err.message);
		return null;
	});
	if (image && image.length) {
		const format = Format.create().addImage(image);
		if (caption) format.addText(caption);
		const results = await send(format);
		const result = results?.length === 1 ? results[0] : void 0;
		if (!result || result.code === ResultCode.Ok) return;
		if (!rejectedBeforeDelivery(result)) return;
		if (keyboard && [
			"MESSAGE_COMBINATION_UNSUPPORTED",
			"MEDIA_QUOTA_EXCEEDED",
			"MEDIA_USAGE_UNSUPPORTED"
		].includes(result.media?.reason ?? "")) {
			if (!await active()) return;
			const hint = layout(actions).flat().map(([, command]) => command).join("\n");
			const plain = Format.create().addImage(image).addText([caption, hint].filter(Boolean).join("\n"));
			const retry = await message.send({
				format: plain,
				replyId: e.current.MessageId
			});
			const receipt = retry?.length === 1 ? retry[0] : void 0;
			if (!receipt || receipt.code === ResultCode.Ok || !rejectedBeforeDelivery(receipt)) return;
		}
	}
	return send(Format.create().addText([caption, fallback].filter(Boolean).join("\n")));
}
async function sendLoginQr({ e, message }, data, caption, active, retry) {
	if (!active()) return false;
	const image = e.current.Platform === "qq-bot" ? await delivery.uploadQr(e, data).catch(() => null) : Buffer.from(data, "base64");
	if (!active()) return false;
	const format = Format.create();
	if (image) format.addImage(image);
	format.addText(image ? caption : "二维码上传失败，请重新扫码。");
	if (retry) format.addButtonGroup(buttons([[["重新扫码", retry]]]));
	const results = await message.send({
		format,
		replyId: e.current.MessageId
	});
	if (!image || !active()) return false;
	let result = results?.length === 1 ? results[0] : void 0;
	if (retry && result && result.code !== ResultCode.Ok && rejectedBeforeDelivery(result) && [
		"MESSAGE_COMBINATION_UNSUPPORTED",
		"MEDIA_QUOTA_EXCEEDED",
		"MEDIA_USAGE_UNSUPPORTED"
	].includes(result.media?.reason ?? "")) {
		const plain = Format.create().addImage(image).addText(caption + "\n" + retry);
		const receipts = await message.send({
			format: plain,
			replyId: e.current.MessageId
		});
		if (!active()) return false;
		result = receipts?.length === 1 ? receipts[0] : void 0;
	}
	if (result && result.code !== ResultCode.Ok && rejectedBeforeDelivery(result)) {
		const fallback = Format.create().addText("二维码发送失败，请重新扫码。");
		if (retry) fallback.addButtonGroup(buttons([[["重新扫码", retry]]]));
		await message.send({
			format: fallback,
			replyId: e.current.MessageId
		});
		return false;
	}
	return active();
}

export { delivery, layout, sendCard, sendLoginQr };