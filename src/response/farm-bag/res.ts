import { ctx, argsOf, uidOf, sendText, sendPanel } from '@src/infrastructure/platform/message';
import { renderCard } from '@src/infrastructure/renderer/render';
import * as panels from '@src/features/farm/service';
import { pickAccount } from '@src/features/account/service';
export default async () => {
  const { e, message } = ctx();
  try {
    const { account } = await pickAccount(uidOf(e), argsOf(e, '农场背包'));
    const data = await panels.getBagData(account);
    const img = await renderCard('bag', data, { width: 940 });
    return sendPanel(message, img, 'bag');
  } catch (err) {
    return sendText(message, '【读取失败】' + err.message);
  }
};
