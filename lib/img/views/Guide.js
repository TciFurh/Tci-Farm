import { img } from "../../infrastructure/engine/assets.js";
import { Avatar, Frame, GameIcon, Ribbon, valley } from "../components/Frame.js";
import React from "react";

// src/img/views/Guide.tsx
const guides = {
	help: [
		[
			"开始经营",
			["/农场登录", "查看登录方式"],
			["/农场账号", "查看与切换账号"]
		],
		[
			"农场日常",
			["/农场概览", "等级、资产与今日操作"],
			["/我的农场", "成熟时间、缺水与超变"],
			["/农场背包", "分类查看库存"]
		],
		[
			"自动管理",
			["/农场设置", "查看全部 25 项设置"],
			["/农场设置 5 关", "关闭自动卖果实"],
			["/我的农场 2", "查看第 2 个农场"]
		]
	],
	login: [
		[
			"扫码登录",
			["/农场登录 QQ", "用手机 QQ 扫码，180 秒内有效"],
			["/农场登录 微信", "微信扫码，2 分钟内有效"]
		],
		[
			"已绑定账号",
			["/农场登录 续码", "为已绑定的 QQ 农场续码"],
			["/农场登录 续码 QQ号", "有多个离线农场时指定号码"]
		],
		["手动登录", ["/农场登录 输码 <code>", "请仅在私聊中输入完整登录码"]]
	]
};
function guideSections(kind, master = false) {
	if (kind !== "help" || !master) return guides[kind];
	return [...guides.help, [
		"主人管理",
		["/农场素材", "查看素材包与安装状态"],
		["/农场检查素材", "检查图片完整性"]
	]];
}
function Guide({ kind, master = false }) {
	const help = kind === "help";
	return /* @__PURE__ */ React.createElement(Frame, {
		kind,
		title: help ? "农场帮助" : "登录农场",
		subtitle: help ? "点击下方按钮，或发送对应指令" : "请在私聊中操作，勿转发二维码或登录码"
	}, guideSections(kind, master).map(([title, ...rows], i) => /* @__PURE__ */ React.createElement("section", {
		key: title,
		className: help ? "chapter" : "ticket"
	}, help ? /* @__PURE__ */ React.createElement("h2", null, /* @__PURE__ */ React.createElement(GameIcon, { id: [
		10002,
		10007,
		1027,
		10001
	][i] }), title, /* @__PURE__ */ React.createElement("small", null, "0", i + 1)) : /* @__PURE__ */ React.createElement(Ribbon, null, title), rows.map(([cmd, desc]) => /* @__PURE__ */ React.createElement("div", {
		className: "line",
		key: cmd
	}, /* @__PURE__ */ React.createElement("b", { className: "cmd" }, cmd), /* @__PURE__ */ React.createElement("span", { className: "dim" }, desc))))));
}
function Accounts({ mine, defaultId, offset, total }) {
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "account",
		title: "我的账号",
		subtitle: "已绑定 " + total + " 个农场"
	}, mine.length === 0 ? /* @__PURE__ */ React.createElement("section", null, "还没有绑定农场，点击登录开始经营。") : mine.map((a, i) => /* @__PURE__ */ React.createElement(Identity, {
		key: a.id,
		a,
		defaultId,
		i,
		offset
	})), /* @__PURE__ */ React.createElement("section", { className: "manual" }, /* @__PURE__ */ React.createElement(Ribbon, null, "账号管理"), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("b", null, "/农场账号 默认 2"), /* @__PURE__ */ React.createElement("span", null, "切换默认农场")), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("b", null, "/农场账号 解绑 2"), /* @__PURE__ */ React.createElement("span", null, "保留账号与挂机")), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("b", null, "/农场账号 删除 2"), /* @__PURE__ */ React.createElement("span", null, "删除账号并停止挂机")), /* @__PURE__ */ React.createElement("p", { className: "dim" }, "将 2 换成上方的农场序号。")));
}
function Identity({ a, defaultId, i, offset }) {
	return /* @__PURE__ */ React.createElement("section", { className: "namecard style" + (offset + i) % 3 }, /* @__PURE__ */ React.createElement("img", {
		className: "vista",
		src: valley() || void 0,
		alt: ""
	}), /* @__PURE__ */ React.createElement("span", { className: "index" }, offset + i + 1), /* @__PURE__ */ React.createElement(Avatar, {
		src: img(a.avatar || a.status?.avatarUrl),
		name: a.name,
		level: a.status?.level ? String(a.status.level) : void 0
	}), /* @__PURE__ */ React.createElement("div", { className: "identity" }, /* @__PURE__ */ React.createElement("strong", null, a.name), /* @__PURE__ */ React.createElement("div", { className: "dim" }, a.platform === "wx" ? "微信" : "QQ", "　", a.status?.nickname || "")), /* @__PURE__ */ React.createElement("div", { className: "flags" }, String(a.id) === defaultId && /* @__PURE__ */ React.createElement("span", { className: "default" }, "默认"), /* @__PURE__ */ React.createElement("b", { className: a.running ? "live" : "offline" }, a.running ? "在线" : "离线")));
}
function AccountDetail({ a, index, defaultId }) {
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "account",
		title: "账号管理",
		subtitle: "农场编号 #" + a.id
	}, /* @__PURE__ */ React.createElement(Identity, {
		a,
		defaultId,
		i: index - 1,
		offset: 0
	}), /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement(Ribbon, null, "经营信息"), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("span", null, "默认农场"), /* @__PURE__ */ React.createElement("b", null, defaultId === String(a.id) ? "是" : "否")), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("span", null, "挂机状态"), /* @__PURE__ */ React.createElement("b", null, a.running ? "运行中" : "未运行"))));
}

export { AccountDetail, Accounts, Guide, guideSections, guides };