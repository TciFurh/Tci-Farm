import { dataRoot } from "../../app/config.js";
import { getConfigValue } from "alemonjs";
import { createHash } from "node:crypto";
import { createFileStore } from "@alemonjs/db";
import path from "node:path";

// src/infrastructure/storage/files.ts
const scope = process.env.TCI_FARM_DATA ? createHash("sha256").update(dataRoot).digest("hex").slice(0, 16) + "/" : "";
function openFiles(file) {
	const config = getConfigValue();
	const db = config?.db || config?.["@alemonjs/db"];
	return {
		store: createFileStore("tci-farm"),
		target: path.resolve(db?.filesDir || "data/files", "tci-farm", file)
	};
}

export { openFiles, scope };