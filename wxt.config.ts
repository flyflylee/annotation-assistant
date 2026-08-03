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
});
