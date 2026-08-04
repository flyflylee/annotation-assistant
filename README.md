# 网页标注助手 Web Annotator

一个 Chrome / Edge 浏览器扩展，让你在任意网页上**选中文本即可高亮、分类标注、添加评论**，并支持**导出为 JSON / Markdown** 格式。

## ✨ 功能特性

- 🖊 **一键高亮**：选中文本 → 点击标签 → 立即高亮
- 🏷 **5 种标签**：重点 / 疑问 / 引用 / 待办 / 自定义（每种对应不同颜色）
- 💬 **评论备注**：给高亮添加文字评论（可选）
- 🔄 **自动还原**：刷新或重开页面后，高亮自动恢复
- 📋 **侧边栏列表**：查看本页所有标注，点击跳转定位
- 📤 **数据导出**：导出为 JSON（结构化）或 Markdown（可读笔记）
- 🗑 **便捷管理**：悬停查看评论、点击编辑/删除、一键清空

## 📦 安装方法

### 从源码构建（开发者）

```bash
npm install      # 安装依赖
npm run build    # 构建到 .output/chrome-mv3/
```

### Chrome / Edge 浏览器加载

1. 先按上面步骤构建，产物目录为 `.output/chrome-mv3/`（包含 WXT 生成的 `manifest.json`）
2. 打开浏览器，地址栏输入 `chrome://extensions`（Edge 用户输入 `edge://extensions`）
3. 打开右上角的 **「开发者模式」** 开关
4. 点击 **「加载已解压的扩展程序」**
5. 选择 **`.output/chrome-mv3/`** 目录（不是仓库根目录）
6. 安装完成后，浏览器工具栏会出现插件图标

## 🛠 开发（Development）

本项目基于 [WXT](https://wxt.dev)（Vite 内核）+ TypeScript + Preact + Signals 构建。

```bash
npm install          # 安装依赖
npm run dev          # WXT 开发模式（HMR，自动打开带扩展的浏览器）
npm run build        # 生产构建到 .output/chrome-mv3/
npm run zip          # 打包为 Web Store 上传 zip
npm run test         # vitest 单元测试（watch 模式）
npm run test:run     # vitest 单元测试（单次运行）
npm run test:e2e     # playwright E2E（需先 npm run build）
npm run typecheck    # TypeScript 类型检查
```

> 架构与约定详见 [`AGENTS.md`](./AGENTS.md)。MV3 manifest 由 WXT 从 `wxt.config.ts` + `entrypoints/` 自动生成，**不要手写根目录 `manifest.json`**。

## 📖 使用方法

### 基本标注流程

1. 打开任意网页
2. 用鼠标选中一段文字
3. 选区下方会自动浮出工具栏：
   - 点击标签按钮（重点/疑问/引用/待办/自定义）→ 立即高亮
   - 在评论框输入文字 → 点击「保存评论」→ 高亮 + 评论
4. 高亮处会显示彩色标记

### 查看与编辑

- **悬停高亮** → 显示评论气泡（含标签、评论内容、时间）
- **点击高亮** → 弹出操作菜单：编辑评论 / 复制文本 / 删除标注
- **点击工具栏图标** → 打开 Popup 管理面板

### Popup 管理面板

- 查看当前页标注数量
- 点击「查看本页标注」→ 在页面右侧打开侧边栏列表
- 导出本页 / 全部标注为 JSON 或 Markdown
- 查看所有已标注页面，可快速跳转或单独导出
- 清空所有标注数据

### 右键菜单

- 选中文字后右键 → 「快速标注为...」→ 选择标签
- 右键 → 「打开标注侧边栏」

## 📁 文件结构

```
web-annotator/
├── wxt.config.ts              # WXT 配置（生成 manifest：权限、web_accessible_resources）
├── entrypoints/               # WXT 入口（三个运行时上下文）
│   ├── background.ts          # Service Worker（消息中枢、导出、下载、懒注入）
│   ├── content.ts             # 内容脚本入口（挂载 Shadow DOM、还原高亮、路由消息）
│   └── popup/                 # Popup 管理面板（index.html / main.tsx / Popup.tsx / popup.css）
├── content/                   # 内容脚本运行时逻辑
│   ├── host.tsx               # Shadow DOM + Preact 主机（连接组件与 stores）
│   ├── highlight-dom.ts       # 宿主页 DOM 中的 <mark> 高亮（应用/还原/闪烁）
│   └── content.css            # 宿主页高亮样式（light DOM，非 Shadow DOM）
├── lib/                       # 纯逻辑（无浏览器副作用，可单测）
│   ├── types.ts               # 类型与常量单源：TAGS / STORAGE_PREFIX / MAX_NOTE_LEN / Annotation
│   ├── storage.ts             # chrome.storage.local 读写
│   ├── annotation.ts          # 标注对象构造
│   ├── markdown.ts            # JSON / Markdown 导出格式化
│   ├── xpath.ts               # XPath 计算（高亮位置还原）
│   └── geometry.ts            # 浮层定位几何
├── stores/                    # @preact/signals 响应式状态
│   ├── annotations.ts         # 标注列表 + 当前选区
│   └── ui.ts                  # 各浮层显隐标志
├── components/                # Preact 展示组件（Toolbar/Bubble/ContextMenu/Sidebar 等）
├── styles/                    # 设计令牌（tokens.css）与 reset.css
├── public/icons/              # 16/32/48/128px 图标（WXT 静态资源根）
├── test/                      # 单元测试（unit/）+ E2E（e2e/）+ 辅助（helpers/）
└── README.md                  # 本文件
```

## 🎨 标签体系

| 标签 | 颜色 | 图标 | 用途 |
|------|------|------|------|
| 重点 important | 黄色 #ffd83d | ★ | 关键信息 |
| 疑问 question | 粉色 #ff9eb5 | ? | 待思考的问题 |
| 引用 quote | 蓝色 #a8d8ff | ❝ | 值得引用的内容 |
| 待办 todo | 绿色 #b8e986 | ✓ | 待跟进的事项 |
| 自定义 custom | 紫色 #d4b8ff | ✦ | 用户自定义标记 |

## 📤 导出格式示例

### Markdown 导出示例

```markdown
# 网页标注导出

> 导出时间：2026-07-31 12:00:00
> 共 3 条标注

---

## 文章标题

**URL**: https://example.com/article
**标注数**: 3

### ★ 重点

> 这是一段被高亮的重要文字

💬 这段需要再读一遍
_2026-07-31 11:30_

### ? 疑问

> 这里的逻辑没看懂

（无评论）
```

### JSON 导出示例

```json
{
  "exportedAt": "2026-07-31T12:00:00.000Z",
  "version": "1.0",
  "total": 3,
  "annotations": [
    {
      "id": "wa_xxx",
      "url": "https://example.com/article",
      "title": "文章标题",
      "selectedText": "高亮的原文",
      "note": "评论内容",
      "tag": "important",
      "color": "#ffd83d",
      "createdAt": 1700000000000,
      "selector": { ... }
    }
  ]
}
```

## 🔒 数据存储

- 所有标注数据存储在浏览器本地（`chrome.storage.local`）
- 按 URL 维度组织，单域名可存储约 10MB
- 数据不会上传到任何服务器，完全本地化
- 建议定期导出备份

## ⚠️ 已知限制

- 不支持浏览器内置页面（如 `chrome://`、`edge://` 开头的页面）
- 不支持 PDF 文件内的文本选中
- 对于高度动态的 SPA 页面，刷新后高亮还原可能因 DOM 结构变化而失败
- 不支持 Firefox（Manifest V3 API 差异）

## 🛠 技术栈

- Chrome Extension Manifest V3
- WXT（Vite 内核）构建系统 + 开发服务器（HMR）
- TypeScript（类型安全）
- Preact + @preact/signals（UI 组件 + 响应式状态）
- Shadow DOM（浮层 UI 隔离）+ light DOM（高亮 `<mark>`）
- chrome.storage.local 本地存储
- DOM Range API 精确选区定位
- XPath 路径用于高亮位置还原
- vitest（单元测试）+ playwright（E2E 测试）

## 📝 版本历史

- v1.0.0（2026-07-31）：首个版本，支持高亮、标签、评论、导出
