import { activateBindings, closeBindings } from "../infrastructure/storage/bindings.js";
import { clearProgress } from "../infrastructure/platform/progress.js";
import { engine } from "../infrastructure/engine/client.js";
import { activateRender, closeRender } from "../infrastructure/renderer/render.js";
import { activateLogin, stopLogin } from "../features/login/command.js";
import { clearConfirmations } from "../infrastructure/platform/confirm.js";

// src/app/lifecycle.ts
const lifecycle = {
	onCreated() {
		activateBindings();
		activateRender();
		engine.activate();
		activateLogin();
	},
	async onDispose() {
		clearProgress();
		clearConfirmations();
		stopLogin();
		await Promise.all([
			engine.stop(),
			closeRender(),
			closeBindings()
		]);
	}
};

export { lifecycle };