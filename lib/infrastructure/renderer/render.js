import { refreshMaterials } from "../materials/manage.js";
import { Picture } from "jsxp";

// src/infrastructure/renderer/render.ts
let picture;
let running = Promise.resolve();
let closed = false;
function activateRender() {
	closed = false;
}
function renderCard(component) {
	const task = running.then(async () => {
		if (closed) throw new Error("渲染服务已关闭");
		await refreshMaterials();
		picture ??= new Picture({ executablePath: process.env.TCI_BROWSER || void 0 });
		const buffer = await picture.screenshot({ component }, {
			selector: "#farm",
			shotium: { scale: 1.5 }
		});
		if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error("未生成卡片");
		return buffer;
	});
	running = task.then(() => {}, () => {});
	return task;
}
async function closeRender() {
	closed = true;
	await running;
	const current = picture;
	picture = void 0;
	await current?.dispose();
}

export { activateRender, closeRender, renderCard };