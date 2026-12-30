const scheduled = new Set<ReturnType<typeof setTimeout>>();
export function clearProgress() {
  for (const timer of scheduled) clearTimeout(timer);
  scheduled.clear();
}

// 快操作只发结果。等待已发出的进度提示完成，避免它晚于结果到达。
export function delayedProgress(send: (text: string) => Promise<unknown>, delay = 1500) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<unknown> | undefined;
  function cancel() {
    if (!timer) return;
    clearTimeout(timer);
    scheduled.delete(timer);
    timer = undefined;
  }
  return {
    async start(text: string) {
      cancel();
      timer = setTimeout(() => {
        cancel();
        pending = Promise.resolve()
          .then(() => send(text))
          .catch(() => undefined);
      }, delay);
      scheduled.add(timer);
    },
    async stop() {
      cancel();
      await pending;
    }
  };
}
