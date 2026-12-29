import { root } from "../../app/config.js";
import _lvy_styles_92f889259f6151bb7c8665db_default from "../../_virtual/_lvy-styles_92f889259f6151bb7c8665db.js";
import { img } from "../../infrastructure/engine/assets.js";
import { join } from "node:path";
import React from "react";

// src/img/components/Frame.tsx
const valley = join(root, "resources", "valley.png");
function Sprout() {
	return /* @__PURE__ */ React.createElement("svg", {
		viewBox: "0 0 68 56",
		width: "62",
		height: "51",
		fill: "none",
		stroke: "#794219",
		strokeWidth: "3",
		strokeLinecap: "round"
	}, /* @__PURE__ */ React.createElement("path", {
		d: "M34 51Q34 31 26 24M34 40Q35 28 45 17",
		strokeWidth: "6"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M32 32Q8 38 3 10Q31 7 32 32Z",
		fill: "#a5cf33"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M37 30Q33 4 65 3Q63 29 37 30Z",
		fill: "#bde545"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M10 15q12 0 17 11M43 20q6-10 15-11",
		stroke: "#eeff98",
		strokeWidth: "4"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M10 50Q15 40 25 42Q36 31 47 42Q55 41 59 50Z",
		fill: "#c27839"
	}));
}
function Lock() {
	return /* @__PURE__ */ React.createElement("svg", {
		viewBox: "0 0 48 52",
		width: "38",
		height: "42"
	}, /* @__PURE__ */ React.createElement("path", {
		d: "M12 24V15a12 12 0 0124 0v9",
		stroke: "#fff6d8",
		strokeWidth: "7",
		fill: "none"
	}), /* @__PURE__ */ React.createElement("rect", {
		x: "4",
		y: "19",
		width: "40",
		height: "32",
		rx: "10",
		fill: "#fff6d8"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M21 42v-6a5 5 0 116 0v6",
		fill: "#865535"
	}));
}
function Star({ value }) {
	return /* @__PURE__ */ React.createElement("span", { className: "star" }, /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 80 76" }, /* @__PURE__ */ React.createElement("path", {
		stroke: "#bc691e",
		strokeWidth: "3",
		fill: "#ffc02c",
		d: "M34 6Q40-1 46 6L56 20 73 24Q80 26 76 34L65 48 66 65Q66 75 57 72L40 66 23 72Q14 75 14 65L15 48 4 34Q0 26 7 24L24 20Z"
	}), /* @__PURE__ */ React.createElement("path", {
		d: "M10 30L28 25 40 8 51 24 68 29 51 31 40 19 31 31Z",
		fill: "#ffe98a"
	})), /* @__PURE__ */ React.createElement("b", null, value));
}
function Avatar({ src, name, level }) {
	return /* @__PURE__ */ React.createElement("div", { className: "portrait" }, src ? /* @__PURE__ */ React.createElement("img", {
		src,
		alt: name
	}) : /* @__PURE__ */ React.createElement(Sprout, null), level && /* @__PURE__ */ React.createElement(Star, { value: level }));
}
function GameIcon({ id }) {
	return /* @__PURE__ */ React.createElement(Art, {
		src: img("/game-config/seed_images_named/seed_images/" + id + ".png"),
		alt: ""
	});
}
function Frame({ kind, title, subtitle, children, tag }) {
	return /* @__PURE__ */ React.createElement("html", { lang: "zh-CN" }, /* @__PURE__ */ React.createElement("head", null, /* @__PURE__ */ React.createElement("meta", { charSet: "UTF-8" }), /* @__PURE__ */ React.createElement("link", {
		rel: "stylesheet",
		href: _lvy_styles_92f889259f6151bb7c8665db_default
	})), /* @__PURE__ */ React.createElement("body", null, /* @__PURE__ */ React.createElement("main", {
		id: "farm",
		className: kind
	}, /* @__PURE__ */ React.createElement("header", null, kind === "settings" || kind === "account" ? /* @__PURE__ */ React.createElement("div", { className: "binding" }, Array.from({ length: 11 }, (_, i) => /* @__PURE__ */ React.createElement("i", { key: i }))) : /* @__PURE__ */ React.createElement("img", {
		className: "scene",
		src: valley,
		alt: ""
	}), /* @__PURE__ */ React.createElement("div", { className: "sign" }, /* @__PURE__ */ React.createElement(Sprout, null), /* @__PURE__ */ React.createElement("h1", null, title)), kind === "bag" && /* @__PURE__ */ React.createElement("div", { className: "awning" }, Array.from({ length: 12 }, (_, i) => /* @__PURE__ */ React.createElement("i", { key: i })))), /* @__PURE__ */ React.createElement("div", { className: "board" }, /* @__PURE__ */ React.createElement("div", { className: "subtitle" }, /* @__PURE__ */ React.createElement("span", null, subtitle)), /* @__PURE__ */ React.createElement("article", null, children), /* @__PURE__ */ React.createElement("footer", null, /* @__PURE__ */ React.createElement("span", null, "✦　/农场帮助"), /* @__PURE__ */ React.createElement("span", null, tag || "Tci-Farm"))))));
}
function Bar({ value, children }) {
	return /* @__PURE__ */ React.createElement("div", { className: "bar" }, /* @__PURE__ */ React.createElement("i", { style: { width: Math.max(0, Math.min(100, value || 0)) + "%" } }), children && /* @__PURE__ */ React.createElement("b", null, children));
}
function Art({ src, alt }) {
	return src ? /* @__PURE__ */ React.createElement("img", {
		className: "art",
		src,
		alt
	}) : /* @__PURE__ */ React.createElement("span", { className: "art glyph" }, alt.slice(0, 1));
}
function Ribbon({ children }) {
	return /* @__PURE__ */ React.createElement("h2", { className: "ribbon" }, /* @__PURE__ */ React.createElement("span", null, "✦"), children, /* @__PURE__ */ React.createElement("span", null, "✦"));
}

export { Art, Avatar, Bar, Frame, GameIcon, Lock, Ribbon, Sprout, Star, valley };