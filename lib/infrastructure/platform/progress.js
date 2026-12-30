// src/infrastructure/platform/progress.ts
const scheduled = /* @__PURE__ */ new Set();
function clearProgress() {
	for (const timer of scheduled) clearTimeout(timer);
	scheduled.clear();
}
function delayedProgress(send, delay = 1500) {
	let timer;
	let pending;
	function cancel() {
		if (!timer) return;
		clearTimeout(timer);
		scheduled.delete(timer);
		timer = void 0;
	}
	return {
		async start(text) {
			cancel();
			timer = setTimeout(() => {
				cancel();
				pending = Promise.resolve().then(() => send(text)).catch(() => void 0);
			}, delay);
			scheduled.add(timer);
		},
		async stop() {
			cancel();
			await pending;
		}
	};
}

export { clearProgress, delayedProgress };