import { ctx } from '@src/infrastructure/platform/message';
import { showGuide } from '../cards';
export default async () => showGuide(ctx(), 'help');
