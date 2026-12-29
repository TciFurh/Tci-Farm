import { engineRoot } from "../../app/config.js";
import { createRequire } from "node:module";
import path from "node:path";

// src/infrastructure/engine/qq.ts
const qqLogin = createRequire(import.meta.url)(path.join(engineRoot, "qq-login/index.cjs"));

export { qqLogin };