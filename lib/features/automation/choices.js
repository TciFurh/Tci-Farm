import { LAND_TYPES, SETTINGS, findSetting } from "./settings.js";

// src/features/automation/choices.ts
const categories = [...new Set(SETTINGS.map((i) => i.g))];
const presets = {
	11: [
		30,
		60,
		90,
		180,
		300,
		600
	],
	15: [
		1,
		5,
		10,
		20,
		50,
		100
	],
	16: [
		1,
		6,
		12,
		24,
		48,
		72
	],
	18: [
		1,
		5,
		10,
		20,
		50,
		100
	],
	19: [
		1,
		6,
		12,
		24,
		48,
		72
	],
	20: [
		1,
		5,
		10,
		30,
		60,
		120
	],
	23: [
		0,
		1,
		3,
		5,
		10,
		30
	],
	24: [
		1,
		2,
		5,
		10,
		15,
		20,
		30
	],
	25: [
		5,
		10,
		25,
		30,
		60,
		120,
		360
	]
};
function choices(no, panel) {
	if (presets[no]) {
		const values = presets[no];
		if (panel && (no === 24 || no === 25)) {
			const limit = Number(no === 24 ? panel.farmMax : panel.farmMin);
			if (limit >= 1 && limit <= 360) return values.filter((v) => no === 24 ? v <= limit : v >= limit).map(String);
		}
		return values.map(String);
	}
	if (no === 10) return ["全部", ...LAND_TYPES.map((o) => o.label)];
	return SETTINGS.find((s) => s.no === no)?.options?.map((o) => o.label) ?? [];
}
const labels = {
	9: [
		"普肥有机",
		"智能施肥",
		"仅普通肥",
		"仅有机肥",
		"不施肥"
	],
	21: [
		"最高等级",
		"最高经验",
		"普肥经验",
		"最高净利",
		"普肥净利",
		"优先种子",
		"背包优先"
	]
};
function optionLabel(no, value, i) {
	return labels[no]?.[i] ?? value + (findSetting(String(no))?.unit ?? "");
}

export { categories, choices, optionLabel };