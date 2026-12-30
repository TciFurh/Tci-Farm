import { activateBindings, closeBindings } from '../infrastructure/storage/bindings';
import { clearProgress } from '../infrastructure/platform/progress';
import { engine } from '@src/infrastructure/engine/client';
import { activateRender, closeRender } from '@src/infrastructure/renderer/render';
import { activateLogin, stopLogin } from '@src/features/login/command';

import { clearConfirmations } from '../infrastructure/platform/confirm';
export const lifecycle = {
  onCreated() {
    activateBindings();
    activateRender();
    engine.activate();
    activateLogin();
  },
  async onDispose() {
    clearProgress();
    clearConfirmations();
    stopLogin();
    await Promise.all([engine.stop(), closeRender(), closeBindings()]);
  }
};
