import { engine } from "../infrastructure/engine/client.js";
import { activateRender, closeRender } from "../infrastructure/renderer/render.js";
import { activateLogin, stopLogin } from "../features/login/command.js";

// src/app/lifecycle.ts
const lifecycle = {
	onCreated() {
		activateRender();
		engine.activate();
		activateLogin();
	},
	async onDispose() {
		stopLogin();
		await Promise.all([engine.stop(), closeRender()]);
	}
};

export { lifecycle };