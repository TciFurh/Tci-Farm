import { engine } from '@src/infrastructure/engine/client';
import { closeRender } from '@src/infrastructure/renderer/render';
import { activateLogin, stopLogin } from '@src/features/login/command';

export const lifecycle = {
  onCreated() {
    engine.activate();
    activateLogin();
  },
  async onDispose() {
    stopLogin();
    await Promise.all([engine.stop(), closeRender()]);
  }
};
