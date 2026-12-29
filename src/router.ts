import { Router } from 'alemonjs';
const router = Router.create();
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场帮助$/ },
  () => import('@src/response/farm-help/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场登录(?:\s|$)/ },
  () => import('@src/response/farm-login/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场账号(?:\s|$)/ },
  () => import('@src/response/farm-account/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场概览(?:\s|$)/ },
  () => import('@src/response/farm-overview/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/我的农场(?:\s|$)/ },
  () => import('@src/response/farm-land/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场背包(?:\s|$)/ },
  () => import('@src/response/farm-bag/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场设置(?:\s|$)/ },
  () => import('@src/response/farm-settings/res')
);
router.res(
  { events: ['message.create', 'private.message.create'], regular: /^\/农场(?:安装|检查|修复|更新|卸载|缺失)?素材(?:\s|$)/ },
  () => import('@src/response/farm-materials/res')
);
export default router.define;
