import path from 'node:path';
import { engineRoot } from '@src/app/config';
/** 游戏资源根目录（引擎副本内） */
const RES_ROOT = path.join(engineRoot, 'core', 'src', 'gameConfig');

/** 面板风格路径（/game-config/...）直接映射成本地绝对路径，走 file:// 加载 */
export function img(pathOrUrl) {
  if (!pathOrUrl) return '';
  const s = String(pathOrUrl);
  if (/^(https?|file|data):/i.test(s)) return s;
  const rel = s.replace(/^\/game-config\/?/, '').replace(/\\/g, '/');
  const abs = path.join(RES_ROOT, rel).replace(/\\/g, '/');
  // 用户名/安装路径可能含中文或空格，file:// 需要百分号编码
  return 'file:///' + encodeURI(abs);
}
