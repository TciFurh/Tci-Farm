import { ctx, argsOf, uidOf, sendText, sendPanel } from '@src/infrastructure/platform/message';
import { renderCard } from '@src/infrastructure/renderer/render';
import { configure } from '@src/features/automation/command';
export default async () => {
  const { e, message } = ctx();
  try {
    const result = await configure(uidOf(e), argsOf(e, '农场设置'));
    if (typeof result === 'string') return sendText(message, result);
    const { panel } = result;
    const img = await renderCard('settings', panel, { width: 760 });
    return sendPanel(message, img, 'settings');
  } catch (err) {
    return sendText(message, `【设置失败】${err.message}`);
  }
};
