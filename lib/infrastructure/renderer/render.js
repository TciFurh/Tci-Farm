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
		picture ??= new Picture({ executablePath: process.env.TCI_BROWSER || void 0 }, "playwright");
		const buffer = await picture.screenshot({ component }, {
			selector: "#farm",
			screenshot: {
				type: "png",
				encoding: "base64"
			},
			playwright: { context: { deviceScaleFactor: 1.5 } }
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
	await current?.browser.close();
}

export { activateRender, closeRender, renderCard };