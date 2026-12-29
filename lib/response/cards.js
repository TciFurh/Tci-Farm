import { argsOf, ctx, sendText, uidOf } from "../infrastructure/platform/message.js";
import { sendCard } from "../infrastructure/platform/cardReply.js";
import { renderCard } from "../infrastructure/renderer/render.js";
import { accountRef, pickAccount } from "../features/account/service.js";
import { getBagData, getFarmData, getOverviewData } from "../features/farm/service.js";
import { configure } from "../features/automation/command.js";
import { accountButtons, farmButtons, guideButtons, landButtons, pages } from "../features/farm/presentation/buttons.js";
import { Accounts, Guide, guides } from "../img/views/Guide.js";
import { Bag, Land, Overview, Settings } from "../img/views/Farm.js";
import React from "react";

// src/response/cards.tsx
function showGuide(c, kind) {
	const text = guides[kind].map(([title, ...rows]) => [title, ...rows.map((row) => row.join("　"))].join("\n")).join("\n\n");
	return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Guide, { kind })), guideButtons(kind), text);
}
function showAccounts(c, uid, all, defaultId, requested) {
	const count = Math.max(1, Math.ceil(all.length / 6));
	const page = Math.max(1, Math.min(requested, count)), offset = (page - 1) * 6;
	const mine = all.slice(offset, offset + 6);
	const text = mine.length ? mine.map((a, i) => i + 1 + offset + ". " + a.name + (String(a.id) === defaultId ? "（默认）" : "") + (a.running ? " 在线" : " 离线")).join("\n") + "\n/农场账号 默认 2\n/农场账号 解绑 2\n/农场账号 删除 2" : "你还没有绑定农场，请私聊机器人发送 /农场登录";
	return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Accounts, {
		mine,
		defaultId,
		offset,
		total: all.length
	})), accountButtons(uid, mine, offset, page, count), text);
}
function bagPage(data, requested) {
	const size = 24;
	const count = Math.max(1, Math.ceil(data.totalKinds / size));
	const page = Math.max(1, Math.min(requested, count));
	const start = (page - 1) * size;
	let pos = 0;
	const groups = data.groups.map((group) => {
		const items = group.items.filter(() => {
			const i = pos++;
			return i >= start && i < start + size;
		});
		return {
			...group,
			items
		};
	}).filter((g) => g.items.length);
	return {
		data: {
			...data,
			groups
		},
		page,
		count
	};
}
function panelHandler(key) {
	return async () => {
		const c = ctx(), uid = uidOf(c.e), arg = argsOf(c.e, pages[key][1].slice(1));
		try {
			if (key === "settings") {
				const result = await configure(uid, arg);
				if (typeof result === "string") return sendText(c.message, result);
				const { account, panel } = result;
				const text = panel.groups.flatMap((g) => g.items.map((i) => i.no + ". " + i.name + " " + i.valueText)).join("\n");
				return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Settings, { data: panel })), farmButtons(key, accountRef(uid, account.id)), account.name + "\n" + text);
			}
			const { account, rest } = await pickAccount(uid, arg);
			const ref = accountRef(uid, account.id);
			if (key === "bag") {
				const { data, page, count } = bagPage(await getBagData(account), Number(/^第(\d+)页$/.exec(rest)?.[1] || 1));
				const text = data.groups.flatMap((g) => g.items.map((i) => i.name + " × " + i.count)).join("\n");
				return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Bag, {
					data,
					page,
					pages: count
				})), farmButtons(key, ref, page, count), account.name + " · 背包 " + page + "/" + count + "\n" + (text || "暂无物品"));
			}
			if (key === "farm") {
				if (rest !== "" && rest !== "待照料" && rest !== "可收获") return sendText(c.message, "请发送 /我的农场 [序号]，可在末尾加 可收获 或 待照料");
				const data = await getFarmData(account), s = data.summary;
				return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Land, {
					data,
					filter: rest
				})), landButtons(ref, data.filters, rest), rest ? account.name + " · " + rest + "\n" + (data.filters[rest].map((l) => l.id + "号 " + l.displayPlant + (rest === "待照料" ? " " + l.careText : "")).join("\n") || "暂无符合条件的地块") : account.name + " · " + s.total + " 块地，成熟 " + s.ripe + "，生长中 " + s.growing + "，空地 " + s.empty + "\n" + data.nextText);
			}
			const data = await getOverviewData(account);
			const text = account.name + " · Lv." + data.account.level + " " + (data.account.connected ? "在线" : "离线") + "\n金币 " + data.assets.gold + "　点券 " + data.assets.coupon + "　钻石 " + data.assets.diamond + "　金豆豆 " + data.assets.goldBean + "\n今日操作 " + data.todayTotal;
			return sendCard(c, renderCard(/* @__PURE__ */ React.createElement(Overview, { data })), farmButtons(key, ref, 1, 1, !data.account.connected), text);
		} catch (err) {
			return sendText(c.message, "【农场】" + err.message);
		}
	};
}

export { bagPage, panelHandler, showAccounts, showGuide };