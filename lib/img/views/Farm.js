import { Art, Avatar, Bar, Frame, GameIcon, Lock, Ribbon, Sprout } from "../components/Frame.js";
import React from "react";

// src/img/views/Farm.tsx
function Overview({ data: d }) {
	const a = d.account;
	const work = Object.values(d.today).map((count, i) => ({
		count,
		label: [
			"收获",
			"务农",
			"播种",
			"施肥",
			"任务"
		][i]
	}));
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "overview",
		title: "农场概览",
		subtitle: [a.platform, a.uin].filter(Boolean).join("　")
	}, /* @__PURE__ */ React.createElement("div", { className: "profile" }, /* @__PURE__ */ React.createElement(Avatar, {
		src: a.avatar,
		name: a.name,
		level: String(a.level)
	}), /* @__PURE__ */ React.createElement("div", { className: "owner" }, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("strong", null, a.name), /* @__PURE__ */ React.createElement("span", { className: a.connected ? "live" : "offline" }, a.connected ? "在线 " + a.uptime : "离线")), /* @__PURE__ */ React.createElement(Bar, { value: d.exp.pct }, d.exp.current, " / ", d.exp.needed, "　", d.exp.pct, "%"))), /* @__PURE__ */ React.createElement("div", { className: "stats" }, /* @__PURE__ */ React.createElement("span", null, "每小时 +", d.exp.perHour), /* @__PURE__ */ React.createElement("span", null, "距升级 ", d.exp.leftHours), /* @__PURE__ */ React.createElement("span", null, "在种 ", d.exp.planted, " 块")), /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement(Ribbon, null, "我的资产"), /* @__PURE__ */ React.createElement("div", { className: "currency" }, Object.entries(d.assets).map(([key, v], i) => {
		const label = [
			"金币",
			"点券",
			"钻石",
			"金豆豆"
		][i];
		return /* @__PURE__ */ React.createElement("div", { key }, /* @__PURE__ */ React.createElement(Art, {
			src: d.icons[key],
			alt: label
		}), /* @__PURE__ */ React.createElement("span", null, label), /* @__PURE__ */ React.createElement("strong", null, v));
	}))), /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement(Ribbon, null, "今日作业　", d.todayTotal, " 次"), /* @__PURE__ */ React.createElement("div", { className: "work" }, work.map((w, i) => /* @__PURE__ */ React.createElement("div", { key: w.label }, /* @__PURE__ */ React.createElement("div", { className: "medal" }, /* @__PURE__ */ React.createElement(GameIcon, { id: [
		10001,
		10009,
		1022,
		1011,
		1030
	][i] })), /* @__PURE__ */ React.createElement("b", null, w.label), /* @__PURE__ */ React.createElement("strong", null, w.count))))));
}
function LandTile({ land: l, index }) {
	const state = l.locked ? "locked" : l.empty ? "empty" : l.dead ? "dead" : l.ripe ? "ripe" : "growing";
	return /* @__PURE__ */ React.createElement("div", { className: "tile " + state + " " + l.soilClass }, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("small", null, String(l.id ?? index + 1).padStart(2, "0")), /* @__PURE__ */ React.createElement("small", null, l.soil, l.upReady ? " ↑" : "")), /* @__PURE__ */ React.createElement("div", { className: "plot" }, l.locked ? /* @__PURE__ */ React.createElement(Lock, null) : l.empty ? /* @__PURE__ */ React.createElement(Sprout, null) : /* @__PURE__ */ React.createElement(Art, {
		src: l.img,
		alt: l.displayPlant
	})), l.locked ? /* @__PURE__ */ React.createElement("b", null, l.needLevel ? l.needLevel + " 级解锁" : "未解锁") : l.empty ? /* @__PURE__ */ React.createElement("b", null, "空地") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("b", null, l.displayPlant, " ", l.season && /* @__PURE__ */ React.createElement("small", null, l.season)), /* @__PURE__ */ React.createElement(Bar, { value: l.dead ? 0 : l.ripe ? 100 : l.pct }), /* @__PURE__ */ React.createElement("div", { className: "stage" }, l.dead ? "已枯死" : l.ripe ? "可收获" : l.tick), !l.dead && !l.ripe && /* @__PURE__ */ React.createElement("small", null, l.matureAt), l.needs.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "needs" }, l.careText), l.mutants.map((m) => /* @__PURE__ */ React.createElement("small", {
		key: m.id,
		className: "mutant"
	}, m.img && /* @__PURE__ */ React.createElement("img", {
		width: "24",
		src: m.img
	}), " ", m.name || "超变"))));
}
function Land({ data: d, filter = "" }) {
	const visible = filter ? d.filters[filter] : d.lands;
	const s = d.summary;
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "land",
		title: filter ? filter + " · " + visible.length + " 块" : "我的农场",
		subtitle: d.account.name + "　·　" + s.total + " 块土地",
		tag: "超变 " + d.mutTotal + "　·　待照料 " + d.filters.待照料.length + " 块"
	}, /* @__PURE__ */ React.createElement("section", { className: "fieldStats" }, /* @__PURE__ */ React.createElement("div", { className: "totals" }, [
		s.ripe,
		s.growing,
		s.empty,
		s.dead
	].map((v, i) => /* @__PURE__ */ React.createElement("div", { key: i }, [
		"可收获",
		"生长中",
		"空地",
		"枯死"
	][i], " ", /* @__PURE__ */ React.createElement("strong", null, v)))), /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("b", null, s.ripe ? "已有作物成熟" : d.nextText === "—" ? "暂无成熟倒计时" : "下次成熟 " + d.nextText), /* @__PURE__ */ React.createElement("span", null, "缺水 ", s.needWater, "　杂草 ", s.needWeed, "　害虫 ", s.needBug))), filter && d.lands.length > 0 && !visible.length && /* @__PURE__ */ React.createElement("section", null, "当前没有", filter, "的地块，点击「全部」查看农田。"), !d.lands.length && /* @__PURE__ */ React.createElement("section", null, "暂无土地数据，请确认农场在线后刷新。"), /* @__PURE__ */ React.createElement("div", { className: "grid grid-cols-4 gap-3" }, visible.map((l, i) => /* @__PURE__ */ React.createElement(LandTile, {
		key: i,
		land: l,
		index: i
	}))));
}
function Bag({ data: d, page = 1, pages = 1 }) {
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "bag",
		title: "农场背包",
		subtitle: d.account.name + "　·　" + d.totalKinds + " 种物品　" + d.totalCount + " 件",
		tag: page + " / " + pages + " 页"
	}, !d.groups.length && /* @__PURE__ */ React.createElement("section", null, "背包里暂时没有物品。"), d.groups.map((g) => /* @__PURE__ */ React.createElement("section", { key: g.cat }, /* @__PURE__ */ React.createElement("h2", { className: "shelf" }, /* @__PURE__ */ React.createElement(Sprout, null), g.label, /* @__PURE__ */ React.createElement("small", null, g.count, " 种　共 ", g.total, " 件")), /* @__PURE__ */ React.createElement("div", { className: "grid grid-cols-4 gap-3" }, g.items.map((v, i) => /* @__PURE__ */ React.createElement("div", {
		className: "slot " + g.cat,
		key: i
	}, /* @__PURE__ */ React.createElement("b", null, v.name), /* @__PURE__ */ React.createElement(Art, {
		src: v.img,
		alt: v.name
	}), /* @__PURE__ */ React.createElement("div", { className: "line" }, v.locked ? /* @__PURE__ */ React.createElement(Lock, null) : /* @__PURE__ */ React.createElement("span", null), /* @__PURE__ */ React.createElement("strong", null, "×", v.count)), v.mut && /* @__PURE__ */ React.createElement("small", { className: "mutant" }, v.mut)))))));
}
function Settings({ data: d }) {
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "settings",
		title: "农场设置",
		subtitle: d.account.name + "　·　" + d.total + " 项　" + d.time,
		tag: "按编号或名称修改"
	}, d.groups.map((g) => /* @__PURE__ */ React.createElement("section", { key: g.name }, /* @__PURE__ */ React.createElement(Ribbon, null, g.name), g.items.map((i) => /* @__PURE__ */ React.createElement("div", {
		className: "line option",
		key: i.no
	}, /* @__PURE__ */ React.createElement("span", { className: "num" }, String(i.no).padStart(2, "0")), /* @__PURE__ */ React.createElement("div", { className: "flex-1" }, i.name, i.hint && /* @__PURE__ */ React.createElement("div", { className: "dim" }, i.hint)), /* @__PURE__ */ React.createElement("b", { className: i.isBool ? "switch " + (i.on ? "on" : "off") : "setting" }, i.valueText))))), /* @__PURE__ */ React.createElement("section", { className: "example" }, "修改示例　/农场设置 2 5 关", /* @__PURE__ */ React.createElement("div", { className: "dim" }, "关闭第 2 个农场的自动卖果实。省略农场序号会修改默认账号。")));
}

export { Bag, Land, Overview, Settings };