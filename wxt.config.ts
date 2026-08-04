import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: '.',
  manifest: {
    name: '网页标注助手 Web Annotator',
    version: '1.0.0',
    description: '在网页上进行文本划线高亮、分类标注、添加评论,并支持导出为 JSON / Markdown 格式',
    permissions: ['storage', 'activeTab', 'contextMenus', 'scripting', 'downloads'],
    host_permissions: ['<all_urls>'],
    web_accessible_resources: [{
      resources: ['icons/*.png'],
      matches: ['<all_urls>'],
    }],
  },
  // Dev 模式下 WXT 会从 manifest 移除 content_scripts,改由 background 动态注册
  // (为实现文件级热重载)。但 Chrome 126+ 后 service worker 可能在注册前挂起,
  // 导致 content script 永不注入。这里强行把 content_scripts 写回 dev manifest,
  // 走 Chrome 原生静态注入,绕过动态注册。
  // 参考: https://dev.to/toyama0919/chrome-126-broke-my-wxt-extension-dev-setup
  hooks: {
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.command === 'serve' && !manifest.content_scripts?.length) {
        manifest.content_scripts = [{
          matches: ['<all_urls>'],
          run_at: 'document_idle',
          js: ['content-scripts/content.js'],
        }];
      }
    },
  },
});
