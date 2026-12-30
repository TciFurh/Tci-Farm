import { engineRoot } from "../../app/config.js";
import { material } from "../materials/catalog.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, realpathSync } from "node:fs";

// src/infrastructure/engine/assets.ts
const assets = {
	item: (id) => material("items", id),
	mutant: (id) => material("mutant", id),
	background: () => material("scene", "valley")
};
const root = path.join(engineRoot, "core", "src", "gameConfig");
function img(value) {
	if (!value) return "";
	const text = String(value);
	if (/^https?:\/\//i.test(text) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(text)) return text;
	try {
		const raw = text.startsWith("file:") ? fileURLToPath(text) : text;
		const relative = (raw.startsWith(root + path.sep) ? path.relative(root, raw) : raw).replaceAll("\\", "/").replace(/^\/game-config\//, "");
		if (relative.split("/").some((part) => part === ".." || !part)) return "";
		const match = /^seed_images_named\/(seed_images|mutant)\/(\d+)\.png$/.exec(relative);
		if (match) return match[1] === "mutant" ? assets.mutant(match[2]) : assets.item(match[2]);
		const optional = /^(plant_images|seed_images_named\/skinDetail|seed_images_named)\/(.+)\.png$/.exec(relative);
		if (optional) return material(optional[1] === "plant_images" ? "plants" : optional[1] === "seed_images_named" ? "legacy" : "skins", optional[2]);
		const file = path.join(root, relative);
		if (!/\.(png|jpe?g|webp|gif)$/i.test(file) || !existsSync(file)) return "";
		const resolved = realpathSync(file);
		return resolved.startsWith(realpathSync(root) + path.sep) ? resolved : "";
	} catch {
		return "";
	}
}

export { assets, img };