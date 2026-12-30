import postcss from 'lvyjs-plugin-postcss';
import { defineConfig, definePlugin } from 'lvyjs';
import { fileURLToPath } from 'node:url';
import packs from './resources/materials.json' with { type: 'json' };
import previews from './resources/previews.json' with { type: 'json' };

// 由清单生成静态 import，每个相同内容的预览图只导入一次。
const previewModule = 'virtual:tci-farm-previews';
const images = definePlugin({
  name: 'tci-farm-previews',
  resolveId(source) {
    return source === previewModule ? '\0' + previewModule : null;
  },
  load(id) {
    if (id !== '\0' + previewModule) return null;
    const entries = new Map<string, string>();
    for (const [key, icons] of Object.entries(previews)) {
      for (const [name, { hash }] of Object.entries(icons)) {
        if (!entries.has(hash)) entries.set(hash, '@farm/' + packs[key].dir + '/' + name + '.png');
      }
    }
    const imports = [...entries.values()].map((src, i) => `import p${i} from ${JSON.stringify(src)};`);
    const index = [...entries.keys()].map((hash, i) => `"${hash}": p${i}`);
    return imports.join('\n') + '\nexport default {' + index.join(',') + '};';
  }
});

export default defineConfig({
  plugins: [images, postcss()],
  alias: {
    entries: [
      { find: '@src', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      { find: '@farm', replacement: fileURLToPath(new URL('.', import.meta.url)) }
    ]
  }
});
