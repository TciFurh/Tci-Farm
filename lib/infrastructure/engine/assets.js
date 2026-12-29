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
	const match = /^(?:\/game-config\/)?seed_images_named\/(seed_images|mutant)\/(\d+)\.png$/.exec(text.replaceAll("\\", "/"));
	if (match) return match[1] === "mutant" ? assets.mutant(match[2]) : assets.item(match[2]);
	try {
		const file = text.startsWith("file:") ? fileURLToPath(text) : path.join(root, text.replace(/^\/game-config\//, "").replaceAll("\\", "/"));
		if (!/\.(png|jpe?g|webp|gif)$/i.test(file) || !existsSync(file)) return "";
		const resolved = realpathSync(file);
		return resolved.startsWith(realpathSync(root) + path.sep) ? resolved : "";
	} catch {
		return "";
	}
}

export { assets, img };