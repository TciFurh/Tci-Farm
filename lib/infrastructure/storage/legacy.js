import { dataRoot, root } from "../../app/config.js";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { lstat, readFile, rename } from "node:fs/promises";

// src/infrastructure/storage/legacy.ts
async function inspect(file) {
	try {
		const info = await lstat(file);
		if (info.isSymbolicLink()) throw Error("旧数据目录不允许符号链接");
		return info;
	} catch (err) {
		if (err.code !== "ENOENT") throw err;
	}
}
async function migrateBindings(current, save) {
	const file = join(dataRoot, "bindings.json");
	const info = await inspect(file);
	if (!info) return;
	if (!info.isFile()) throw Error("旧绑定文件不是普通文件，请检查数据目录");
	if (!current) await save(await readFile(file, "utf8"));
	await rename(file, file + ".migrated-" + randomUUID());
}
const old = join(dataRoot, "materials");
async function migratePack(key, accept) {
	if (!(await inspect(old))?.isDirectory()) return;
	const file = join(old, key + ".pack");
	const info = await inspect(file);
	if (!info?.isFile() || info.size > 67108864) return;
	if (await accept(await readFile(file))) await rename(file, file + ".migrated-" + randomUUID());
}
async function oldBundle(name, size) {
	if (!(await inspect(old))?.isDirectory() || !(await inspect(join(old, "bundles")))?.isDirectory()) return;
	const file = join(old, "bundles", name);
	const info = await inspect(file);
	if (info?.isFile() && info.size === size) return readFile(file);
}
async function libraryImage(dir, id, size) {
	const library = process.env.TCI_FARM_ASSET_ROOT || join(root, "../Tci-Farm-assets");
	const file = join(library, dir, id + ".png");
	const info = await inspect(file);
	if (!info?.isFile() || info.size !== size) throw Error("原图不匹配");
	return readFile(file);
}

export { libraryImage, migrateBindings, migratePack, oldBundle };