import { Router } from "alemonjs";

// src/router.ts
const router = Router.create();
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场帮助$/
}, () => import("./response/farm-help/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场登录(?:\s|$)/
}, () => import("./response/farm-login/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场账号(?:\s|$)/
}, () => import("./response/farm-account/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场概览(?:\s|$)/
}, () => import("./response/farm-overview/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/我的农场(?:\s|$)/
}, () => import("./response/farm-land/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场背包(?:\s|$)/
}, () => import("./response/farm-bag/res.js"));
router.res({
	events: ["message.create", "private.message.create"],
	regular: /^\/农场设置(?:\s|$)/
}, () => import("./response/farm-settings/res.js"));
var router_default = router.define;

export { router_default as default };