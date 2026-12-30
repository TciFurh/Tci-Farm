import { refreshMaterials } from '../materials/manage';
import { Picture } from 'jsxp';
import type { ReactNode } from 'react';
let picture: Picture | undefined;
let running = Promise.resolve();
let closed = false;
export function activateRender() {
  closed = false;
}
export function renderCard(component: ReactNode) {
  const task = running.then(async () => {
    if (closed) throw new Error('渲染服务已关闭');
    await refreshMaterials();
    picture ??= new Picture({ executablePath: process.env.TCI_BROWSER || undefined }, 'playwright');
    const buffer = await picture.screenshot(
      { component },
      { selector: '#farm', screenshot: { type: 'png', encoding: 'base64' }, playwright: { context: { deviceScaleFactor: 1.5 } } }
    );
    if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('未生成卡片');
    return buffer;
  });
  running = task.then(
    () => {},
    () => {}
  );
  return task;
}
export async function closeRender() {
  closed = true;
  await running;
  const current = picture;
  picture = undefined;
  await current?.browser.close();
}
