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
const delivery = {
	async uploadQr(e, data) {
		const [media] = useMedia(e.current);
		const result = await media.upload({
			type: "image",
			usage: "message",
			data
		});
		return result.code === ResultCode.Ok ? result.data : null;
	},
	async canCombine(e) {
		const event = e.current;
		if (event.Platform !== "qq-bot") return true;
		const [media] = useMedia(event);
		return (await media.capabilities())?.data?.combinations?.image?.buttonGroup !== false;
	}
};
async function sendCard({ e, message }, rendered, actions, fallback, active = () => true) {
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
	const send = (format, buttons = true) => {
		if (!active()) return;
		if (buttons && rows.length) format.addButtonGroup(keyboard);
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
		const split = rows.length > 0 && !await delivery.canCombine(e).catch(() => true);
		const results = await send(Format.create().addImage(image), !split);
		const result = results?.length === 1 ? results[0] : void 0;
		if (!result) return;
		if (result.code === ResultCode.Ok) {
			if (split) await send(Format.create().addText("农场操作"));
			return;
		}
		const media = result.media;
		if (media?.stage !== "prepare" && !(media && "rejectedBeforeDelivery" in media && media.rejectedBeforeDelivery) && result.message !== "媒体上传失败") return;
	}
	return send(Format.create().addText(fallback));
}
async function sendLoginQr({ e, message }, data, caption, active) {
	if (!active()) return false;
	const image = e.current.Platform === "qq-bot" ? await delivery.uploadQr(e, data).catch(() => null) : Buffer.from(data, "base64");
	if (!active()) return false;
	if (!image) {
		await message.send({
			format: Format.create().addText("二维码上传失败，请重新发送登录指令。"),
			replyId: e.current.MessageId
		});
		return false;
	}
	await message.send({
		format: Format.create().addText(caption).addImage(image),
		replyId: e.current.MessageId
	});
	return active();
}

export { delivery, layout, sendCard, sendLoginQr };