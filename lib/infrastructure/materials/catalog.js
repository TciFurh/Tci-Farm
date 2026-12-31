import { scope } from "../storage/files.js";
import materials_default from "../../resources/materials.js";
import previews_default from "../../resources/previews.js";
import _virtual_tci_farm_previews_default from "../../_virtual/_virtual_tci-farm-previews.js";
import { createHash } from "node:crypto";

// src/infrastructure/materials/catalog.ts
const labels = {
	items: "作物道具",
	mutant: "超变",
	scene: "背景",
	plants: "生长阶段",
	skins: "皮肤",
	legacy: "旧图"
};
const keys = Object.keys(labels);
const catalog = materials_default;
const previews = previews_default;
const directory = scope + "materials";
const activeFile = (key) => directory + "/" + key + ".pack";
const bundleName = (key) => key + "-" + catalog[key].version + ".pack";
const sha = (data) => createHash("sha256").update(data).digest("hex");
const header = (key, version = catalog[key].version) => Buffer.from("TCI-FARM/1 " + key + " " + version + "\n");
const index = /* @__PURE__ */ new Map();
for (const key of keys) {
	const pack = catalog[key];
	let offset = 0;
	for (const blob of pack.blobs) {
		const entry = {
			...blob,
			offset
		};
		for (const id of blob.ids) index.set(key + ":" + id, entry);
		offset += blob.size;
	}
	if (offset !== pack.size || sha(JSON.stringify(pack.blobs)) !== pack.version) throw Error("农场素材清单损坏：" + key);
}
const misses = /* @__PURE__ */ new Map();
function missingReport() {
	return Array.from(misses, ([id, count]) => ({
		id,
		count
	})).sort((a, b) => b.count - a.count);
}
function miss(id) {
	if (misses.size < 128 || misses.has(id)) misses.set(id, (misses.get(id) || 0) + 1);
	return "";
}
const loaded = /* @__PURE__ */ new Map();
function builtin(key, id) {
	const blob = previews[key]?.[id];
	if (!blob || !/^(?:\d+|valley)$/.test(id)) return "";
	return _virtual_tci_farm_previews_default[blob.hash] || "";
}
function validBundle(key, bytes) {
	const pack = catalog[key];
	return bytes.length === pack.size && sha(bytes) === pack.digest;
}
function material(key, value) {
	const id = String(value);
	if (key === "legacy" && Object.hasOwn(catalog.legacy.aliases, id)) {
		const [pack, target] = catalog.legacy.aliases[id];
		return material(pack, target);
	}
	const blob = index.get(key + ":" + id);
	if (!blob) return miss(labels[key] + ":" + (/^\d{1,16}$/.test(id) ? id : "未知"));
	const bytes = loaded.get(key)?.bytes;
	if (bytes) return "data:image/png;base64," + bytes.subarray(blob.offset, blob.offset + blob.size).toString("base64");
	for (const alias of blob.ids) {
		const file = builtin(key, alias);
		if (file) return file;
	}
	return miss(labels[key] + ":" + id);
}

export { activeFile, builtin, bundleName, catalog, directory, header, keys, labels, loaded, material, missingReport, previews, sha, validBundle };