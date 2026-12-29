import { ctx } from "../../infrastructure/platform/message.js";
import { showGuide } from "../cards.js";

// src/response/farm-help/res.ts
var res_default = async () => showGuide(ctx(), "help");

export { res_default as default };