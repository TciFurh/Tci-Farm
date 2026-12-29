import { createRequire } from 'node:module';
import { engineRoot } from '@src/app/config';
import path from 'node:path';

type Credentials = { uin: string; code: string; nickname?: string };
interface QqLogin {
  startQrLogin(): Promise<{ status: string; taskId: string; qrBase64: string }>;
  pollQrLogin(id: string): Promise<{ status: string; error?: string }>;
  completeQrLogin(id: string): Promise<Credentials>;
  quickRenew(uin: string): Promise<Credentials>;
  stopTemp(): void;
}
export const qqLogin: QqLogin = createRequire(import.meta.url)(path.join(engineRoot, 'qq-login/index.cjs'));
