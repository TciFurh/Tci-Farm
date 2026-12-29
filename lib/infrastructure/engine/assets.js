import { engineRoot } from "../../app/config.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, realpathSync } from "node:fs";

// src/infrastructure/engine/assets.ts
const root = path.join(engineRoot, "core", "src", "gameConfig");
function img(value) {
	if (!value) return "";
	const text = String(value);
	if (/^https?:\/\//i.test(text) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(text)) return text;
	try {
		const file = text.startsWith("file:") ? fileURLToPath(text) : path.join(root, text.replace(/^\/game-config\//, "").replaceAll("\\", "/"));
		if (!/\.(png|jpe?g|webp|gif)$/i.test(file) || !existsSync(file)) return "";
		const resolved = realpathSync(file);
		return resolved.startsWith(realpathSync(root) + path.sep) ? resolved : "";
	} catch {
		return "";
	}
}

export { img };