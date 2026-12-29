import { call } from "../../infrastructure/engine/client.js";
import { findSetting, formatValue, parseSetting } from "./settings.js";

// src/features/automation/service.ts
/** 应用单项设置，返回 { no, name, valueText } */
async function applySetting(accountId, nameOrNo, valueStr) {
	const item = findSetting(nameOrNo);
	if (!item) throw new Error(`没有「${nameOrNo}」这项，发 /农场设置 看编号`);
	const cur = await call("settings.get", { accountId });
	const value = parseSetting(item, cur, valueStr);
	const patch = item.patch(value);
	await call("settings.save", {
		accountId,
		patch
	});
	const latest = await call("settings.get", { accountId }).catch(() => null);
	return {
		no: item.no,
		name: item.name,
		confirmed: !!latest,
		valueText: latest ? formatValue(item, latest) : ""
	};
}

export { applySetting };