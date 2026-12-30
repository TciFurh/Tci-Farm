import { dataRoot, root } from "../../app/config.js";
import { join, sep } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";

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
const catalog = JSON.parse(readFileSync(join(root, "resources/materials.json"), "utf8"));
const previews = JSON.parse(readFileSync(join(root, "resources/previews.json"), "utf8"));
const directory = join(dataRoot, "materials");
const activeFile = (key) => join(directory, key + ".pack");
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
const verified = /* @__PURE__ */ new Map();
const loaded = /* @__PURE__ */ new Map();
function stamp(file, size, base) {
	const stat = statSync(file, { throwIfNoEntry: false });
	if (!stat?.isFile() || stat.size !== size || !realpathSync(file).startsWith(realpathSync(base) + sep)) return "";
	return [
		stat.ino,
		stat.ctimeMs,
		stat.mtimeMs
	].join(":");
}
function builtin(key, id) {
	const blob = previews[key]?.[id];
	if (!blob || !/^(?:\d+|valley)$/.test(id)) return "";
	const base = join(root, catalog[key].dir), file = join(base, id + ".png");
	try {
		const token = stamp(file, blob.size, base);
		if (!token) return "";
		if (verified.get(file)?.stamp !== token) verified.set(file, {
			stamp: token,
			valid: sha(readFileSync(file)) === blob.hash
		});
		return verified.get(file)?.valid ? file : "";
	} catch {
		return "";
	}
}
function validBundle(key, bytes) {
	const pack = catalog[key];
	return bytes.length === pack.size && sha(bytes) === pack.digest;
}
function installed(key) {
	const file = activeFile(key), tag = header(key);
	try {
		const token = stamp(file, catalog[key].size + tag.length, directory);
		if (token) {
			const cached = loaded.get(key);
			if (cached?.stamp === token) return cached.bytes;
			const data = readFileSync(file);
			const bytes = data.subarray(tag.length);
			if (data.subarray(0, tag.length).equals(tag) && validBundle(key, bytes)) {
				loaded.set(key, {
					stamp: token,
					bytes
				});
				return bytes;
			}
		}
	} catch {}
	loaded.delete(key);
}
function material(key, value) {
	const id = String(value);
	if (key === "legacy" && Object.hasOwn(catalog.legacy.aliases, id)) {
		const [pack, target] = catalog.legacy.aliases[id];
		return material(pack, target);
	}
	const blob = index.get(key + ":" + id);
	if (!blob) return miss(labels[key] + ":" + (/^\d{1,16}$/.test(id) ? id : "未知"));
	const bytes = installed(key);
	if (bytes) return "data:image/png;base64," + bytes.subarray(blob.offset, blob.offset + blob.size).toString("base64");
	for (const alias of blob.ids) {
		const file = builtin(key, alias);
		if (file) return file;
	}
	return miss(labels[key] + ":" + id);
}

export { activeFile, builtin, bundleName, catalog, directory, header, installed, keys, labels, material, missingReport, previews, sha, validBundle };