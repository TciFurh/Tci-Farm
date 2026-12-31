import { refreshMaterials } from "../../infrastructure/materials/manage.js";
import { call } from "../../infrastructure/engine/client.js";
import { bag, farm, overview, settings } from "./presentation/panels.js";

// src/features/farm/service.ts
async function getOverviewData(account) {
	const id = account.id;
	const [st, lands] = await Promise.all([call("data.status", { accountId: id }).catch(() => null), call("data.lands", { accountId: id }).catch(() => null)]);
	if (!st?.status && !lands?.lands?.length) throw Error("暂时无法读取农场数据，请检查账号状态。");
	const p = st?.status || {};
	const progress = await call("game.levelProgress", {
		level: Number(p.level) || 1,
		exp: Number(p.exp) || 0
	}).catch(() => null);
	await refreshMaterials();
	return overview(account, st, lands, progress);
}
async function getFarmData(account) {
	const data = await call("data.lands", { accountId: account.id });
	await refreshMaterials();
	return farm(account, data);
}
async function getBagData(account) {
	const data = await call("data.bag", { accountId: account.id });
	await refreshMaterials();
	return bag(account, data);
}
async function getSettingsData(account) {
	const s = await call("settings.get", { accountId: account.id });
	await refreshMaterials();
	return settings(account, s);
}

export { getBagData, getFarmData, getOverviewData, getSettingsData };