import path from "node:path";
import { fileURLToPath } from "node:url";

// src/app/config.ts
const root = fileURLToPath(new URL("../../", import.meta.url));
const dataRoot = path.resolve(process.env.TCI_FARM_DATA || path.join(root, "data"));
const engineRoot = path.join(root, "engine");

export { dataRoot, engineRoot, root };