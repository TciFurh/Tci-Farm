import { accountRef } from "../../account/service.js";

// src/features/farm/presentation/buttons.ts
const pages = {
	overview: ["概览", "/农场概览"],
	farm: ["农田", "/我的农场"],
	bag: ["背包", "/农场背包"],
	settings: ["设置", "/农场设置"]
};
const help = ["帮助", "/农场帮助"];
const login = ["登录", "/农场登录"];
const account = ["账号", "/农场账号"];
function guideButtons(kind, master = false) {
	return kind === "help" ? [
		[
			pages.overview,
			pages.farm,
			pages.bag
		],
		[
			pages.settings,
			account,
			login
		],
		...master ? [[["素材管理", "/农场素材"]]] : []
	] : [[["QQ扫码", "/农场登录 QQ"], ["微信扫码", "/农场登录 微信"]], [
		["续码", "/农场登录 续码"],
		account,
		help
	]];
}
function pager(base, page, count) {
	const row = [];
	if (page > 1) row.push(["上一页", base + " 第" + (page - 1) + "页"]);
	if (page < count) row.push(["下一页", base + " 第" + (page + 1) + "页"]);
	return row;
}
function farmButtons(key, ref, page = 1, count = 1, offline = false) {
	const base = pages[key][1] + " " + ref;
	const refresh = ["刷新", base + (page > 1 ? " 第" + page + "页" : "")];
	const links = Object.entries(pages).filter(([k]) => k !== key).map(([, [name, command]]) => [name, command + " " + ref]);
	const rows = [
		[refresh, ...pager(base, page, count)],
		links,
		offline ? [
			login,
			account,
			help
		] : [account, help]
	];
	if (key === "overview") rows.push([["设为默认", "/农场账号 默认 " + ref], ["账号管理", "/农场账号 管理 " + ref]]);
	return rows;
}
function landButtons(ref, filters, selected) {
	const [, links, nav] = farmButtons("farm", ref);
	const base = pages.farm[1] + " " + ref;
	const choices = selected ? [["全部", base]] : [];
	for (const [label, plots] of Object.entries(filters)) if (plots.length && label !== selected) choices.push([label, base + " " + label]);
	return [
		[["刷新", selected ? base + " " + selected : base], ...choices],
		links,
		nav
	];
}
function accountButtons(uid, mine, offset, page, count) {
	const links = mine.map((a, i) => [(a.running ? "在线" : "离线") + (offset + i + 1), pages.overview[1] + " " + accountRef(uid, a.id)]);
	return [
		links.slice(0, 2),
		links.slice(2, 4),
		links.slice(4),
		pager("/农场账号", page, count),
		[login, help]
	];
}

export { accountButtons, farmButtons, guideButtons, landButtons, pages };