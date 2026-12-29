import { ctx, argsOf, uidOf, sendText, sendPanel } from '@src/infrastructure/platform/message';
import { renderCard } from '@src/infrastructure/renderer/render';
import * as panels from '@src/features/farm/service';
import { pickAccount } from '@src/features/account/service';
export default async () => {
  const { e, message } = ctx();
  try {
    const { account } = await pickAccount(uidOf(e), argsOf(e, '农场概览'));
    const data = await panels.getOverviewData(account);
    const img = await renderCard('overview', data, { width: 450 });
    return sendPanel(message, img, 'overview');
  } catch (err) {
    return sendText(message, '【读取失败】' + err.message);
  }
};
