import { Art, Frame, Ribbon, valley } from "../components/Frame.js";
import { assets } from "../../infrastructure/engine/assets.js";
import React from "react";

// src/img/views/Materials.tsx
function PackArt({ pack }) {
	const src = pack.key === "scene" ? valley() : pack.key === "mutant" ? assets.mutant(1) : assets.item(20001);
	return /* @__PURE__ */ React.createElement("div", { className: "pack-art pack-" + pack.key }, /* @__PURE__ */ React.createElement(Art, {
		src,
		alt: pack.name
	}));
}
function Materials({ title, packs, missing }) {
	const images = packs.reduce((n, p) => n + p.images, 0);
	const installed = packs.filter((p) => p.state === "已安装").length;
	return /* @__PURE__ */ React.createElement(Frame, {
		kind: "materials",
		title: "素材管理",
		subtitle: title,
		tag: "机器人主人专用"
	}, missing ? /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement(Ribbon, null, "本次运行 · 缺图记录"), missing.length ? missing.map((r) => /* @__PURE__ */ React.createElement("div", {
		className: "line pack-miss",
		key: r.id
	}, /* @__PURE__ */ React.createElement("span", null, r.id), /* @__PURE__ */ React.createElement("b", null, r.count, " 次"))) : /* @__PURE__ */ React.createElement("p", { className: "pack-note" }, "本次运行暂无缺图记录"), /* @__PURE__ */ React.createElement("p", { className: "dim pack-note" }, "仅显示出现次数最多的 20 项。点击「检查」核对本地图片。")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("section", { className: "totals pack-totals" }, /* @__PURE__ */ React.createElement("div", null, "素材包", /* @__PURE__ */ React.createElement("strong", null, packs.length)), /* @__PURE__ */ React.createElement("div", null, "图片总数", /* @__PURE__ */ React.createElement("strong", null, images)), /* @__PURE__ */ React.createElement("div", null, "额外安装", /* @__PURE__ */ React.createElement("strong", null, installed))), packs.map((p) => /* @__PURE__ */ React.createElement("section", {
		key: p.key,
		className: "pack"
	}, /* @__PURE__ */ React.createElement("div", { className: "pack-row" }, /* @__PURE__ */ React.createElement(PackArt, { pack: p }), /* @__PURE__ */ React.createElement("div", { className: "pack-info" }, /* @__PURE__ */ React.createElement("div", { className: "line" }, /* @__PURE__ */ React.createElement("h2", null, p.name), /* @__PURE__ */ React.createElement("span", { className: p.state === "已安装" ? "live" : p.state === "内置" ? "default" : "needs" }, p.state)), /* @__PURE__ */ React.createElement("div", null, p.count, " 项　·　", p.images, " 张图片"), /* @__PURE__ */ React.createElement("div", { className: "line dim" }, /* @__PURE__ */ React.createElement("span", null, "清单版本 ", p.version), /* @__PURE__ */ React.createElement("span", null, p.size, " MiB")))), p.detail && /* @__PURE__ */ React.createElement("div", { className: "pack-result" }, p.detail))), /* @__PURE__ */ React.createElement("section", { className: "pack-guide" }, /* @__PURE__ */ React.createElement("b", null, "内置图片可直接使用"), /* @__PURE__ */ React.createElement("p", { className: "dim" }, "点击「检查」校验完整性。按包操作可发送 /农场修复素材 超变"))));
}

export { Materials };