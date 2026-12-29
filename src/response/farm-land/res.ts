import { ctx, argsOf, uidOf, sendText, sendPanel } from '@src/infrastructure/platform/message';
import { renderCard } from '@src/infrastructure/renderer/render';
import * as panels from '@src/features/farm/service';
import { pickAccount } from '@src/features/account/service';
export default async () => {
  const { e, message } = ctx();
  try {
    const { account } = await pickAccount(uidOf(e), argsOf(e, '我的农场'));
    const data = await panels.getFarmData(account);
    const img = await renderCard('farm', data, { width: 690 });
    return sendPanel(message, img, 'farm');
  } catch (err) {
    return sendText(message, '【读取失败】' + err.message);
  }
};
