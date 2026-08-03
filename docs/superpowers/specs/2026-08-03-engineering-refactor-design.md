# 工程化重构设计

> **状态**:待用户审阅
> **日期**:2026-08-03
> **范围**:将现有纯原生 JS 扩展重构为 WXT + TypeScript 工程,建立完整测试体系。**本阶段不引入任何新功能(包括 AI)。**

---

## 1. 背景与动机

### 1.1 现状

项目是一个 Chrome/Edge MV3 浏览器扩展(网页标注助手),约 2600 行纯原生 JavaScript,无构建、无依赖、无测试。

**核心代码问题(附代码证据):**

#### 问题 1:命令式 UI 样板爆炸
`content.js` 中 UI 全部用命令式 DOM API 手写,统计:
- **41 次** `createElement`、**41 次** `appendChild`、**37 次** `addEventListener`、**24 次** `style.xxx =`
- `showCommentEditor` 单个函数 118 行(448-566),几乎全是 `createElement → className → textContent → addEventListener` 的堆砌。
- **影响**:做一个"按钮 + textarea + 保存/取消"的简单 UI 要 50+ 行样板;改按钮样式要在 5 个函数里翻找。

#### 问题 2:同一段逻辑重复 4-5 次
- "把 mark 拆开恢复文本"的 `while (mark.firstChild) insertBefore...` **出现 4 次**(行 480/503/912/1124),逐字相同。
- "rect + scrollX/Y + 边界 clamp"的定位逻辑**出现 5 次**(行 308/542/674/779/838),几乎复制粘贴。
- **影响**:修一个定位 bug 要改 5 个地方,漏一个就是隐藏 bug。

#### 问题 3:状态三处手动同步(最危险)
一个标注的状态存在于**三个地方**,全靠手动赋值同步:
1. **chrome.storage**(持久化)
2. **内存 `annotation` 对象**(`annotation.tag = ...; annotation.note = ...`)
3. **DOM**(`mark.style.backgroundColor = ...; mark.classList.add(...)`)

例:`updateAnnotationTag`(行 857-891)要同时执行 4 步——`updateAnnotation`(storage)+ `annotation.tag = ...`(内存)+ `mark.classList.remove('wa-underline')`(DOM)+ `mark.style.backgroundColor = ...`(DOM)。全项目这样的同步点有 **25 处**。
- **影响**:三处状态不一致是 bug 温床,且命令式代码无法从根上消除——**这是引入响应式框架的核心动机**(见 §3)。

#### 问题 4:无封装、无测试入口
- 巨型 IIFE(`content.js` 1143 行),所有函数闭包私有,外部拿不到任何引用。
- 想测 `updateAnnotationTag` 的"删标注保评论"逻辑?做不到,只能手动点 UI。

#### 问题 5:常量双份定义(已知坑)
- `TAGS` / `STORAGE_PREFIX` 在 `background.js` 和 `content.js` **各自独立定义**(AGENTS.md 已警示)。改一处忘另一处会漂移。

#### 问题 6:工程基础设施缺失
- 无 `package.json`,无法引入任何测试框架。
- 无测试,任何改动靠 `chrome://extensions` 手动重载 + 手动点 UI 验证,回归风险高。
- `chrome.*` API(回调风格)散落在三个文件,**18+15+3 次**直接耦合,无抽象边界。

#### 问题 7:零可访问性(a11y)
全项目统计:**0 个** `aria-*` 属性、**0 个** `role` 属性、**0 处** 键盘事件处理。
- 工具栏/气泡/菜单/侧边栏**只能鼠标操作**,键盘用户完全无法使用。
- 弹出菜单不响应 Esc;评论编辑器无 Ctrl+Enter 保存;无 Tab 导航。
- 屏幕阅读器读不出按钮含义(标签按钮只是带色块的 `<button>`,无 `aria-label`)。
- 焦点管理缺失:打开菜单/编辑器后焦点不跳进去,关掉后不回原处。

#### 问题 8:无设计系统,颜色硬编码
- content.css 用 **15 种** hex 色值,popup.css 用 **15 种**,主色 `#4a6cf7` 两边各重复 6 次,`#1f2937` 各 4-7 次。
- 无 CSS 变量(设计 token),改主色要在两份 CSS 里手改十几次。
- 两份 CSS 各自维护,视觉一致靠"碰巧",非强制约束。

#### 问题 9:无响应式、无深色模式
- **0 个** `@media` 查询。侧边栏写死 `width: 360px`,小屏溢出。
- **0 处** `prefers-color-scheme`,深色模式用户看到刺眼白底。

#### 问题 10:交互细节 bug(体验问题)

| 交互 | 问题 |
|------|------|
| 工具栏定位 | `position: absolute` + 手算 scrollX/Y,滚动时直接 `hideToolbar` 而非重新定位;在 `position: fixed` 宿主容器里会错位 |
| 选区触发 | `mouseup`+setTimeout 10ms,拖拽选词过程会闪烁;>5000 字静默放弃无反馈 |
| 悬停气泡 | 300ms 延迟隐藏但无防抖,快速划过高亮会闪烁 |
| 评论编辑器 | 点外部关闭靠 mousedown 捕获,无 Esc;保存/取消无快捷键 |
| 侧边栏 | 标注列表不随新增标注实时更新(要重开) |
| 删除操作 | 单条删除无二次确认(`removeAnnotation` 直接删) |
| toast | 每次新建先删旧的,快速连续操作会"吃掉"前一个提示 |

#### 问题 11:样式隔离脆弱
靠 `wa-` 前缀 + `z-index: 2147483647` + `!important` 对抗宿主页 CSS,host 页面一旦有更强选择器就会破样式。需 Shadow DOM 根治。

### 1.2 为什么现在做

即将接入 Chrome 内置 AI(总结/解释/标签建议)。AI 模块的 Prompt 构造、标签分类逻辑、防抖等是**纯逻辑,天生适合单测**。在不稳固的地基上加这些,只会让 `content.js` 膨胀到 1500+ 行,更难维护。

### 1.3 与现有约定的冲突

`AGENTS.md` 现有约定:**"no build step, no bundler, no package.json, no TypeScript"**。

本设计**明确推翻此约定**。理由:
- 用户决定按现代前端工程标准做完整重构(含构建系统 + TS)。
- 收益(可测试、类型安全、HMR、refactor 安全)大于代价(增加构建步骤)。
- 重构完成后将**同步更新 `AGENTS.md`** 反映新现实。

---

## 2. 目标与非目标

### 2.1 目标

1. **可测试**:纯逻辑 100% 单元测试覆盖;关键流程 E2E 覆盖。
2. **类型安全**:全面 TypeScript,消除 `TAGS` 双份定义等类型相关坑。
3. **工程化**:WXT 构建 + Vite HMR + 标准项目结构。
4. **UI 基础修复**(本阶段纳入):建立设计 token 系统(CSS 变量)、补全 a11y(键盘/aria)、Shadow DOM 隔离、修关键交互 bug(见 §13)。
5. **零核心功能回归**:重构前后,标注/评论/导出/还原等核心能力完全一致(视觉/交互细节见 §13 明确清单)。

### 2.2 非目标(本阶段不做,留待后续独立 spec)

- ❌ 不接入 AI(后续独立 spec)。
- ❌ **不做 UI 视觉重设计**(新设计语言/配色/字体/组件视觉风格,参考 shadcn/Liner 等)→ 后续 spec。本阶段保持现有视觉风格,但用设计 token 承载(为重设计铺路)。
- ❌ **不做交互模型重思考**(悬浮操作条/可拖拽侧边栏/Cmd+K 命令面板/快捷键体系)→ 后续 spec。本阶段修复现有交互的明显 bug,但不改变交互范式。
- ❌ 不优化导出格式、不加截图、不处理复制受限页面(均为独立方向)。

> **为什么这样拆分**:工程化(组件化 + 设计 token + Shadow DOM)是 UI 视觉重设计和交互模型重思考的**前提**。在旧命令式 DOM 上做视觉重设计等于白做。当前 spec 专注工程化 + UI 基础修复,架构上为后续两个 UI spec 铺路。

---

## 3. 技术选型

| 决策点 | 选型 | 理由 |
|--------|------|------|
| 构建框架 | **WXT 0.21+** | 专为 MV3+Vite 设计,非框架(不强制 React),约定式 entrypoints,内置扩展 HMR,vitest 集成 |
| 语言 | **TypeScript** | 构建系统的自然延伸,类型安全 + IDE 支持 + refactor 安全 |
| **UI 框架** | **Preact + Signals** | 解决问题 3(状态三处同步)的核心手段。Preact 仅 3KB,API 兼容 React;Signals 提供细粒度响应式,让 DOM 成为状态的自动投影,消除手动同步。轻量,符合项目调性 |
| 单测框架 | **Vitest** | ESM 原生,Jest 兼容 API,WXT 官方集成;jsdom 环境可测 Preact 组件 |
| E2E 框架 | **Playwright** | MV3 扩展 E2E 事实标准,支持 service worker/popup/content |
| chrome API 风格 | **`browser` from `wxt/browser`** | WXT 提供,webextension-polyfill 风格(Promise 化),优于原生回调风格 |
| chrome mock | **手写 mock + `@webext-core/fake-browser`(可选)** | API 少,手写约 40 行即可;复杂场景用 fake-browser |
| DOM 测试环境 | **jsdom** | 单测 XPath/选区/几何计算/Preact 组件渲染所需 |
| Preact 测试工具 | **`@testing-library/preact`** | 测组件以用户行为为主(queryByText/click),与 DOM 实现解耦 |

---

## 4. 目标项目结构

```
web-annotator/
├── package.json                  # [新] type:module, deps + devDeps
├── tsconfig.json                 # [新] 严格模式
├── wxt.config.ts                 # [新] WXT 配置(manifest、权限、HMR)
├── vitest.config.ts              # [新] 测试配置
├── playwright.config.ts          # [新] E2E 配置
│
├── entrypoints/                  # [新] WXT 约定式入口
│   ├── background.ts             # ← 迁移自 background.js
│   ├── content.ts                # ← 迁移自 content/content.js(变薄:host 容器 + 事件路由)
│   └── popup/                    # ← 迁移自 popup/
│       ├── index.html
│       ├── Popup.tsx             # Preact 根组件
│       └── popup.css
│
├── lib/                          # [新] 纯逻辑模块(可单测,零 DOM 依赖)
│   ├── tags.ts                   # TAGS 常量(单一来源,消除双份定义)
│   ├── storage.ts                # 标注 CRUD + getAllPages(注入 browser)
│   ├── markdown.ts               # exportAsMarkdown/JSON + formatTime + makeFilename
│   ├── xpath.ts                  # getXPath + findByXPath(纯函数)
│   ├── annotation.ts             # createAnnotation 数据构造 + unwrapMark 逻辑
│   ├── geometry.ts               # positionNear 锚点定位工具(消除 5 次重复)
│   └── types.ts                  # 共享类型(Tag、Annotation、Selector、PageInfo)
│
├── components/                   # [新] Preact 组件(解决命令式样板 + 状态同步)
│   ├── Toolbar.tsx               # 选区浮动工具栏(标签行 + 评论按钮)
│   ├── CommentEditor.tsx         # 评论输入框(新建/编辑共用)
│   ├── Bubble.tsx                # 悬停评论气泡
│   ├── ContextMenu.tsx           # 点击高亮的操作菜单(编辑/复制/删除)
│   ├── TagSelector.tsx           # 标签选择器(加/改/移除标签)
│   ├── Sidebar.tsx               # 本页标注列表侧边栏
│   ├── Highlight.tsx             # 单条高亮渲染(状态→样式投影)
│   └── ui/                       # 通用 UI 原子(Button、TagBadge、Toast)
│       ├── Button.tsx
│       ├── TagBadge.tsx
│       └── Toast.tsx
│
├── styles/                       # [新] 设计 token(为后续视觉重设计铺路)
│   ├── tokens.css                # CSS 变量:颜色/间距/圆角/阴影/字号(单一来源)
│   └── reset.css                 # 最小化 reset(仅用于 Shadow DOM 内)
│
├── stores/                      # [新] 响应式状态(Signals,单一数据源)
│   ├── annotations.ts            # 标注 store:加载/增删改/订阅 storage 同步
│   └── ui.ts                     # UI store:当前工具栏/气泡/菜单/侧边栏状态
│
├── content/                      # content script 的 DOM 胶水(变薄)
│   ├── host.ts                   # 在宿主页创建 Shadow DOM 容器挂载 Preact
│   ├── highlight-dom.ts          # 高亮 DOM 操作(surroundContents/restore,调用 lib)
│   └── content.css               # ← 迁移自 content/content.css
│
├── popup/                        # popup 原静态资源(迁移到 entrypoints 后清空)
│   └── (迁移后删除)
│
├── test/
│   ├── unit/                     # vitest 单测
│   │   ├── tags.test.ts
│   │   ├── storage.test.ts
│   │   ├── markdown.test.ts
│   │   ├── xpath.test.ts
│   │   └── annotation.test.ts
│   ├── e2e/                      # playwright E2E
│   │   ├── annotate.spec.ts      # 选中→标注→存储→还原
│   │   ├── export.spec.ts        # 导出 Markdown/JSON
│   │   └── popup.spec.ts         # popup 统计/页面列表
│   ├── helpers/
│   │   ├── chrome-mock.ts        # 手写 chrome.* mock
│   │   ├── setup.ts              # vitest 全局 setup
│   │   └── fixture-page.html     # E2E 测试页面
│   └── vitest.setup.ts
│
├── public/                       # [新] 静态资源(WXT 约定)
│   └── icons/                    # ← 迁移自 icons/
│
├── .gitignore                    # [改] 加 .output/, node_modules/
└── README.md                     # [改] 更新开发说明
```

### 4.1 关键结构决策

**WXT entrypoints 约定**:WXT 按 `entrypoints/` 目录的文件名自动生成 manifest 条目。
- `entrypoints/background.ts` → manifest.background
- `entrypoints/content.ts` → manifest.content_scripts(默认导出 `defineContentScript({...})`)
- `entrypoints/popup/index.html` → manifest.action.default_popup

**四层分层(可测性的核心)**:
- `lib/` = **纯逻辑,零 DOM 依赖,零 chrome 依赖(参数注入)** → 单测覆盖。
- `stores/` = **响应式状态(Signals),单一数据源**。所有标注状态集中于此,storage 是其持久化副作用,DOM 是其投影。**消除问题 3 的状态三处同步**。
- `components/` = **Preact 组件**。声明式描述 UI(状态→DOM 自动映射),消费 `stores/`。**消除问题 1 的命令式样板**。
- `content/` = **宿主页胶水**。在宿主页创建 Shadow DOM 容器(样式隔离),挂载 Preact 树;处理无法组件化的纯 DOM 操作(高亮 surroundContents、选区监听)。由 E2E 覆盖。

### 4.2 Preact + Signals 如何解决三大问题

**问题 3(状态三处同步)的根除**:
```
现状:storage ←手动→ 内存对象 ←手动→ DOM 样式   (25 处同步点)
重构:stores/annotations.ts (signal) ──subscribe──→ 自动持久化到 storage
                                   └──Preact 自动渲染──→ DOM 自动更新
```
改一处 signal,storage 和 DOM 全部自动跟上。`updateAnnotationTag` 从 4 步手动同步变为 1 步 `annotation.value = {...}`。

**问题 1(命令式样板)的消除**:
```
现状:showCommentEditor = 118 行 createElement/addEventListener 堆砌
重构:CommentEditor.tsx = ~30 行 JSX,声明式描述"textarea + 保存/取消按钮"
```

**问题 2(重复逻辑)的消除**:
- `lib/geometry.ts` 的 `positionNear()` 统一 5 处定位逻辑。
- `lib/annotation.ts` 的 `unwrapMark()` 统一 4 处拆 mark 逻辑。

### 4.3 Shadow DOM 隔离(对抗宿主页)

现有代码靠 `wa-` CSS 前缀 + `z-index: 2147483647` 对抗宿主页样式。重构后用 **Shadow DOM** 挂载 Preact UI(工具栏/气泡/菜单/侧边栏),获得真正的样式隔离。高亮 `<mark>` 因需被宿主页文本流包含(便于选区/还原),仍留在 light DOM,继续用 `wa-` 前缀。

---

## 5. 类型设计

### 5.1 核心类型(`lib/types.ts`)

```typescript
// 标签 key(替代现在的字符串字面量,获得类型安全)
export type TagKey = 'important' | 'question' | 'quote' | 'todo' | 'custom';

// 标签配置
export interface TagConfig {
  name: string;
  color: string;
  icon: string;
}

// 标签表(单一来源,消除双份定义)
export const TAGS: Record<TagKey, TagConfig> = {
  important: { name: '重点', color: '#ffd83d', icon: '★' },
  question:  { name: '疑问', color: '#ff9eb5', icon: '?' },
  quote:     { name: '引用', color: '#a8d8ff', icon: '❝' },
  todo:      { name: '待办', color: '#b8e986', icon: '✓' },
  custom:    { name: '自定义', color: '#d4b8ff', icon: '✦' },
};

export const STORAGE_PREFIX = 'wa:' as const;

// 高亮样式
export type HighlightStyle = 'highlight' | 'underline';

// XPath 选择器
export interface AnnotationSelector {
  startPath: string;
  startOffset: number;
  endPath: string;
  endOffset: number;
}

// 标注对象(权威 schema)
export interface Annotation {
  id: string;
  url: string;
  domain: string;
  title: string;
  selectedText: string;
  note: string;
  tag: TagKey | null;
  color: string | null;
  style: HighlightStyle;
  createdAt: number;
  updatedAt: number;
  selector: AnnotationSelector;
}

// 页面统计(用于 popup 列表)
export interface PageInfo {
  url: string;
  domain: string;
  title: string;
  count: number;
  tagCount: number;
  noteCount: number;
  lastAt: number;
}
```

### 5.2 类型收益

- `TAGS` 从字符串 key 变成 `TagKey`,任何拼错(如 `'improtant'`)编译期即报错。
- `Annotation.tag` 是 `TagKey | null`,不再是任意 string,JSON 导入时能校验。
- 所有 storage 函数签名明确,IDE 自动补全 + 重构安全。

---

## 6. 模块迁移映射

每个现有函数迁移到新位置:

### 6.1 `lib/`(纯逻辑,单测覆盖)

| 现有位置 | 函数 | 新位置 |
|---------|------|--------|
| `background.js` L7-15 | `TAGS`, `STORAGE_PREFIX` | `lib/types.ts`(单一来源) |
| `content.js` L32-34 | `genId()` | `lib/annotation.ts` |
| `content.js` L37-39 | `storageKey()` | `lib/storage.ts` |
| `content.js` L95-133 | `getAnnotations`/`setAnnotations`/`saveAnnotation`/`updateAnnotation`/`deleteAnnotation` | `lib/storage.ts` |
| `background.js` L159-197 | `getAllAnnotations`/`getAllPages` | `lib/storage.ts` |
| `background.js` L239-377 | `exportAsJSON`/`exportAsMarkdown`/`makeFilename`/`formatTime` | `lib/markdown.ts` |
| `content.js` L42-70 | `getXPath`/`findByXPath` | `lib/xpath.ts` |
| `content.js` L84-89 | `formatTime` | `lib/markdown.ts`(统一) |
| `content.js` L347-395 | `createAnnotation` 的数据构造部分 | `lib/annotation.ts` |

### 6.2 `components/`(Preact 组件,声明式 UI)

| 现有命令式函数 | 新组件 | 消除的样板 |
|---------------|--------|-----------|
| `showToolbar`(261-306,45 行) | `Toolbar.tsx`(~30 行 JSX) | 标签行 + 评论按钮的 createElement |
| `showCommentEditor`(448-566,118 行) | `CommentEditor.tsx`(~40 行) | textarea + 按钮 + 定位 + 外部点击关闭 |
| `showBubble`(607-685,78 行) | `Bubble.tsx`(~35 行) | 标签 + 评论 + 时间 + 编辑按钮 |
| `showContextMenu`(699-798,99 行) | `ContextMenu.tsx`(~40 行) | 编辑/标签/复制/删除菜单项 |
| `showTagSelector`(801-854,53 行) | `TagSelector.tsx`(~25 行) | 标签选项 + 移除标签 |
| `toggleSidebar`/`renderSidebarList`(965-1060) | `Sidebar.tsx`(~50 行) | 标注列表项 + 跳转 |
| — | `Highlight.tsx` | 高亮 `<mark>` 状态→样式投影(替代手动 backgroundColor 赋值) |

### 6.3 `stores/`(响应式状态,单一数据源)

| 现有散落状态 | 新 store | 同步方式变化 |
|-------------|---------|-------------|
| `content.js` 7 个模块级 `let` | `stores/ui.ts`(signals) | currentToolbar/currentBubble/... 变为 signal,组件自动订阅 |
| storage + 内存 annotation 对象 + DOM 三处 | `stores/annotations.ts`(signal) | 改 signal → 自动写 storage + 自动重渲染。**消除 25 处手动同步** |

**stores/annotations.ts 核心结构**:
```typescript
// 单一数据源:本页所有标注
export const annotations = signal<Annotation[]>([]);
// 当前选区(工具栏依赖)
export const currentRange = signal<Range | null>(null);

// 改状态 = 改 signal,持久化和 UI 自动跟上
export async function addAnnotation(ann: Annotation) {
  annotations.value = [...annotations.value, ann];
  await persistToStorage(annotations.value);  // 副作用自动持久化
}
export async function patchAnnotation(id: string, patch: Partial<Annotation>) {
  annotations.value = annotations.value.map(a =>
    a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a
  );
  await persistToStorage(annotations.value);
}
```

### 6.4 `content/`(宿主页胶水,变薄)

| 现有位置 | 函数 | 新位置 | 说明 |
|---------|------|--------|------|
| `content.js` L140-167 | `applyHighlightToRange` | `content/highlight-dom.ts` | surroundContents,留在 light DOM |
| `content.js` L170-242 | `restoreByXPath`/`restoreByText` | `content/highlight-dom.ts` | 还原逻辑,调用 `lib/xpath.ts` |
| — | — | `content/host.ts` | 新建:Shadow DOM 容器 + 挂载 Preact 树 |
| `content.js` L1067-1134 | 事件绑定 + 消息监听 | `entrypoints/content.ts` | 主入口,变薄 |

---

## 7. 测试策略

### 7.1 单元测试(vitest + jsdom)

**覆盖范围:`lib/` 全部 + `stores/`**

| 测试文件 | 测什么 | 关键用例 |
|---------|--------|---------|
| `tags.test.ts` | TAGS 常量 | 5 个标签 key 完整;color/icon 非空 |
| `storage.test.ts` | CRUD + getAllPages | 增删改查;getAllPages 去重统计;空数据;注入 chrome mock |
| `markdown.test.ts` | 导出格式 | Markdown 结构正确;JSON 含 meta;空标注报错;特殊字符转义;文件名生成 |
| `xpath.test.ts` | XPath 计算 | 有 id 的元素;无 id 的元素;text 节点;深层嵌套;jsdom 起真实 DOM |
| `annotation.test.ts` | createAnnotation + unwrapMark | 字段完整;tag=null 时 style=underline;selector 正确;unwrapMark 恢复文本 |
| `geometry.test.ts` | positionNear | 锚点下方放不下时翻到上方;右边界 clamp;left 下限 |
| `stores-annotations.test.ts` | 状态 store | patchAnnotation 更新;signal 变化触发持久化 mock;addAnnotation 追加 |

**chrome mock 策略**(`test/helpers/chrome-mock.ts`):
- 内存对象模拟 `chrome.storage.local`(get/set/remove)。
- `vi.fn()` 模拟 `runtime.sendMessage`/`tabs.sendMessage`/`contextMenus`。
- 约 40-50 行,零第三方依赖。

### 7.1b 组件测试(vitest + jsdom + @testing-library/preact)

**覆盖范围:`components/` 关键组件**

| 测试文件 | 测什么 | 关键用例 |
|---------|--------|---------|
| `Toolbar.test.tsx` | 工具栏渲染 + 交互 | 5 个标签按钮渲染;点击标签触发回调;评论按钮点击触发回调 |
| `CommentEditor.test.tsx` | 评论编辑器 | 初始值回填;保存触发 onChange;取消触发 onCancel;空评论+无标签触发删除 |
| `ContextMenu.test.tsx` | 操作菜单 | 有/无 tag 时菜单项不同;有/无 note 时菜单项不同;删除按钮触发回调 |
| `Sidebar.test.tsx` | 标注列表 | 空状态;列表项点击触发跳转;标注按时间倒序 |

用 `@testing-library/preact` 的 `render`/`screen`/`fireEvent`,以用户行为(查文本、点按钮)断言,与 DOM 实现解耦。

### 7.2 E2E 测试(playwright)

**配置要点**:
- `launchPersistentContext('', { channel: 'chromium', args: ['--disable-extensions-except=.output/chrome-mv3', '--load-extension=.output/chrome-mv3'] })`
- 必须用 `channel: 'chromium'`(Playwright 自带 Chromium),真实 Chrome/Edge 不支持侧载。
- headless 可用(前提是用 chromium channel)。

**覆盖范围**:

| 测试文件 | 场景 | 步骤 |
|---------|------|------|
| `annotate.spec.ts` | 标注全流程 | 打开 fixture 页 → 选中文本 → 点标签 → 验证高亮 DOM → 验证 storage → 刷新 → 验证还原 |
| `export.spec.ts` | 导出 | 添加标注 → popup 导出 Markdown → 验证文件内容含标注文本/标签/时间 |
| `popup.spec.ts` | popup 管理 | 多页标注 → popup 显示统计 → 页面列表 → 单页删除 → 清空 |

**fixture 页面**:`test/helpers/fixture-page.html`,一个包含多段落、有 id/无 id 元素的静态 HTML,用于稳定的选区测试。

### 7.3 测试不覆盖的部分

- ❌ 不做视觉回归测试(颜色/动画)。
- ❌ 不测浏览器扩展加载本身(WXT 负责)。
- ❌ 不测 SPA 动态页面还原(已知限制,非重构范围)。

---

## 8. chrome API 迁移

现有代码用原生 `chrome.*`(回调风格)。WXT 推荐用 `browser` from `wxt/browser`(Promise 化)。

### 8.1 迁移示例

**现状**(回调):
```javascript
chrome.storage.local.get([key], (result) => { resolve(result[key] || []); });
```

**重构后**(Promise):
```typescript
import { browser } from 'wxt/browser';
const result = await browser.storage.local.get([key]);
return result[key] ?? [];
```

### 8.2 收益

- 消除手动 `new Promise` 包装(现有代码大量这种)。
- async/await 链更清晰。
- 类型:`browser.storage.local.get` 有完整 TS 类型。

### 8.3 注意

- `contextMenus.create` 仍在 `onInstalled` 里同步调用(保持现状)。
- 消息监听器的 `return true` 保持异步响应模式(WXT 的 `browser.runtime.onMessage` 仍是 MV3 语义)。

---

## 9. WXT 配置(`wxt.config.ts`)

```typescript
import { defineConfig } from 'wxt';
export default defineConfig({
  manifest: {
    name: '网页标注助手 Web Annotator',
    description: '在网页上进行文本划线高亮、分类标注、添加评论,并支持导出为 JSON / Markdown 格式',
    permissions: ['storage', 'activeTab', 'contextMenus', 'scripting', 'downloads'],
    host_permissions: ['<all_urls>'],
    web_accessible_resources: [{
      resources: ['icons/*.png'],
      matches: ['<all_urls>'],
    }],
  },
});
```

WXT 自动处理:manifest_version、action.default_popup、background.service_worker、content_scripts 的生成(从 entrypoints 推导)。

---

## 10. 开发命令(`package.json`)

```json
{
  "scripts": {
    "dev": "wxt",
    "build": "wxt build",
    "zip": "wxt zip",
    "test": "vitest",
    "test:run": "vitest run",
    "test:e2e": "playwright test",
    "typecheck": "wxt prepare && tsc --noEmit"
  }
}
```

- `npm run dev`:WXT 启动开发模式,自动打开浏览器加载扩展,改代码自动重载。
- `npm run build`:产物到 `.output/chrome-mv3/`,可直接加载或上传 Web Store。
- `npm test`:单测(watch 模式)。
- `npm run test:e2e`:E2E。

---

## 11. 实施阶段(分步,每步可验证)

重构分 7 个阶段,每阶段产出可独立验证,避免大爆炸式重构。**关键约束:每个阶段结束都必须能 `npm run build` 出可加载、功能不回归的扩展**(content/popup 在迁移过程中,旧代码与新代码可短暂并存,由阶段 F 统一清理)。

### 阶段 A:工程脚手架(无功能改动)
- 初始化 WXT + TS + package.json(`type:module`)。
- 装 devDeps:wxt、typescript、vitest、jsdom、@testing-library/preact、@playwright/test、preact、@preact/signals。
- 建 `wxt.config.ts`、`tsconfig.json`、`vitest.config.ts`、`playwright.config.ts`。
- 建空目录结构:`entrypoints/`、`lib/`、`components/`、`stores/`、`content/`、`test/`。
- **旧代码原样保留运行**(暂不动),新建脚手架并存。
- **验证**:`npm run dev` 启动;`npm run build` 产出 manifest 正确(权限/入口与原版对齐);`npm run test:run` 空跑通过。

### 阶段 B:类型与纯逻辑迁移(`lib/`)
- 写 `lib/types.ts`(TAGS / TagKey / Annotation / PageInfo —— **单一来源**)。
- 迁移并补全新模块:`lib/storage.ts`、`lib/markdown.ts`、`lib/xpath.ts`、`lib/annotation.ts`(含 unwrapMark)、`lib/geometry.ts`(positionNear)。
- **TDD**:先写单测(对照旧行为),再迁移,保证逻辑等价。
- **验证**:`npm run test:run` 全绿;`lib/` 覆盖率 ≥ 80%。旧 content/background 仍跑原逻辑,暂不引用 lib。

### 阶段 C:background 迁移
- `entrypoints/background.ts`:右键菜单、消息路由、导出触发,全部 `import` from `lib/`。
- 用 `browser` from `wxt/browser` 替换 `chrome.*`(Promise 化)。
- 删除旧 `background.js`(由 WXT 入口取代)。
- **验证**:手动测右键菜单(打开侧边栏/快速标注)、popup 导出(JSON/MD),行为与原版一致。

### 阶段 D:状态层 + Preact 组件(`stores/` + `components/`)
- 建 `stores/annotations.ts`、`stores/ui.ts`(Signals,单一数据源)。
- 建通用 UI 原子:`components/ui/Button.tsx`、`TagBadge.tsx`、`Toast.tsx`。
- 迁移 Preact 组件:`Toolbar.tsx`、`CommentEditor.tsx`、`Bubble.tsx`、`ContextMenu.tsx`、`TagSelector.tsx`、`Sidebar.tsx`、`Highlight.tsx`。
- 每个组件配组件测试(testing-library)。
- **此阶段组件可独立测试,但尚未挂载到宿主页**(下一阶段才接线)。
- **验证**:`npm run test:run` 含组件测试全绿;组件在 jsdom 下渲染/交互正确。

### 阶段 E:content script 接线(Shadow DOM 挂载 + 高亮 DOM)
- `content/host.ts`:在宿主页 body 创建 Shadow DOM 容器,挂载 Preact 树(工具栏/气泡/菜单/侧边栏)。
- `content/highlight-dom.ts`:高亮 surroundContents + 还原(调用 `lib/xpath.ts`),`<mark>` 留 light DOM。
- `entrypoints/content.ts`:主入口。选区监听(mouseup)→ 更新 `ui.currentRange` signal → Toolbar 自动显示;消息监听(toggleSidebar/quickTag 等)。
- 删除旧 `content/content.js`。
- **验证**:手动全流程——选中→工具栏→标签/评论→高亮→气泡→菜单(编辑/删除/改标签)→侧边栏→刷新还原。Shadow DOM 下样式不被宿主页污染。

### 阶段 F:popup 迁移
- `entrypoints/popup/index.html` + `Popup.tsx`:Preact 重写,消费 `lib/` + 消息。
- 删除旧 `popup/` 目录。
- **验证**:手动测 popup——当前页统计、页面列表、导出、清空、跳转。

### 阶段 G:E2E + 收尾
- 写 E2E:`annotate.spec.ts`(选中→标注→存储→刷新还原)、`export.spec.ts`(导出内容校验)、`popup.spec.ts`(统计/列表/删除)。
- 更新 `AGENTS.md`(反映 WXT + TS + Preact 新现实,记录推翻旧约定的决策)。
- 更新 `README.md`(开发命令、新结构)。
- 更新 `.gitignore`(`.output/`、`node_modules/`、`playwright-report/`、`.wxt/`)。
- **验证**:全量 `npm run typecheck && npm run test:run && npm run test:e2e` 全绿;`grep -r "TAGS" --include="*.ts" --include="*.tsx"` 确认单一来源;旧文件已删,git 历史保留。

---

## 12. 风险与缓解

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| content script 行为回归(高亮还原等) | 中 | 高 | 阶段 E 后做完整手动回归 + E2E |
| WXT 约定与现有逻辑冲突 | 低 | 中 | 阶段 A 先建空壳验证 WXT 可行性 |
| chrome→browser API 迁移漏掉边界 | 中 | 中 | 阶段 C 后手动测所有 chrome.* 调用路径 |
| TS 类型推断在动态 DOM 操作上吃力 | 中 | 低 | content/ 的 DOM 胶水用 `as` 断言 + E2E 兜底,不追求 100% 类型完美 |
| 重构周期长影响可用性 | 中 | 中 | 分阶段,每阶段产出可加载的扩展,随时可停 |
| Shadow DOM 内选区/高亮交互异常 | 中 | 高 | `<mark>` 留 light DOM;仅 UI 浮层进 Shadow DOM;阶段 E 重点测 |
| Preact 在 content script 性能(频繁 mount) | 低 | 中 | 用 signal 驱动,避免全量重渲染;toolbar 只在选区变化时挂载 |

---

## 13. UI 基础修复清单(本阶段纳入)

> 范围界定:**修 bug + 补基础(a11y/token/隔离)**,**不改视觉风格、不改交互范式**(留后续 spec)。

### 13.1 必须修复的交互 bug

| ID | 问题 | 修复 | 涉及组件 |
|----|------|------|---------|
| U1 | 工具栏/气泡/菜单用 `position:absolute`+手算 scroll,滚动时消失或错位 | 改 `position: fixed` + `getBoundingClientRect` 直接定位(无需加 scrollX/Y) | Toolbar/Bubble/ContextMenu |
| U2 | 选区触发 setTimeout 10ms,拖拽过程闪烁 | 监听 `selectionchange` 去抖,仅在选区**确定**后(mouseup 且 selection 稳定)显示 | content.ts 入口 |
| U3 | 悬停气泡无防抖,快速划过闪烁 | 用 signal 驱动 + 150ms 防抖显示/300ms 延迟隐藏 | Bubble |
| U4 | 评论编辑器无 Esc 关闭、无 Ctrl+Enter 保存 | 加 `keydown` 处理:Esc=取消,Ctrl/Cmd+Enter=保存 | CommentEditor |
| U5 | 菜单/编辑器打开后焦点不进入,关闭后不回 | 打开时 `focus()`,关闭时焦点回触发元素 | ContextMenu/CommentEditor |
| U6 | 侧边栏不随新增标注实时更新 | 改用 `annotations` signal 驱动,自动重渲染 | Sidebar |
| U7 | 单条删除无二次确认 | 删除操作加确认弹窗(轻量 inline,非浏览器 confirm) | ContextMenu |
| U8 | toast 快速连发会互相覆盖 | 改为队列,最多堆叠 2 条,逐条淡出 | Toast |
| U9 | >5000 字选区静默放弃 | 改为显示 toast 提示"选区过长,请缩小范围" | content.ts |

### 13.2 可访问性(a11y)补全

| ID | 项目 | 实现 |
|----|------|------|
| A1 | 所有交互按钮加 `aria-label` | 标签按钮:"标注为重点";关闭按钮:"关闭侧边栏"等 |
| A2 | 浮层加 `role="dialog"` 或 `role="menu"` | 工具栏/菜单/编辑器/侧边栏 |
| A3 | 键盘导航 | Tab 在浮层内可循环;Enter/Space 触发;Esc 关闭 |
| A4 | 焦点陷阱(focus trap) | 浮层打开时 Tab 不跳到宿主页 |
| A5 | 屏幕阅读器公告 | 用 `aria-live="polite"` 区域公告 toast 内容 |

### 13.3 设计 token 系统(为后续视觉重设计铺路)

`styles/tokens.css` 定义所有视觉变量,组件只引用变量、不写死色值:

```css
:host {  /* Shadow DOM 根 */
  /* 主色 */
  --wa-color-primary: #4a6cf7;
  --wa-color-primary-hover: #3b5ae0;
  /* 文字 */
  --wa-color-text: #1f2937;
  --wa-color-text-secondary: #6b7280;
  --wa-color-text-muted: #9ca3af;
  /* 背景/边框 */
  --wa-color-bg: #ffffff;
  --wa-color-bg-subtle: #f9fafb;
  --wa-color-border: #e1e4ea;
  --wa-color-border-subtle: #eef0f3;
  /* 语义色 */
  --wa-color-danger: #dc2626;
  --wa-color-danger-bg: #fef2f2;
  /* 标签色(从 lib/tags.ts 派生,保持单一来源) */
  --wa-tag-important: #ffd83d;
  --wa-tag-question: #ff9eb5;
  --wa-tag-quote: #a8d8ff;
  --wa-tag-todo: #b8e986;
  --wa-tag-custom: #d4b8ff;
  /* 间距/圆角/阴影 */
  --wa-space-1: 4px;  --wa-space-2: 8px;  --wa-space-3: 12px;
  --wa-radius-sm: 4px; --wa-radius-md: 6px; --wa-radius-lg: 8px;
  --wa-shadow-md: 0 6px 20px rgba(15, 23, 42, 0.18);
  --wa-shadow-lg: 0 8px 28px rgba(15, 23, 42, 0.18);
  --wa-z-overlay: 2147483647;
}
```

**收益**:本阶段视觉不变(变量值=现有色值),但后续视觉重设计只需改 `tokens.css` 一处,组件代码不动。标签色从 `lib/tags.ts` 派生到 CSS 变量,**仍是单一来源**。

### 13.4 本阶段**不做**的 UI 项(明确边界)

以下留待后续"UI 视觉重设计"和"交互模型重思考"spec:
- ❌ 配色/字体/组件视觉风格的重新设计
- ❌ 深色模式实现(`prefers-color-scheme` 的完整适配)
- ❌ 响应式布局(小屏/移动端适配)
- ❌ 悬浮操作条、可拖拽侧边栏、Cmd+K 命令面板等新交互范式
- ❌ 快捷键体系(本阶段仅浮层内 Esc/Enter,全局快捷键留后续)

---

## 14. 成功标准

重构完成的判定:

1. ✅ `npm run typecheck` 零错误。
2. ✅ `npm run test:run` 全绿,`lib/` 单测覆盖率 ≥ 80%,`components/` 关键组件有组件测试。
3. ✅ `npm run test:e2e` 全绿(annotate/export/popup 三套)。
4. ✅ `npm run build` 产出的扩展手动加载后,核心功能与原版一致(选中/标注/评论/气泡/菜单/侧边栏/popup/导出/右键菜单)。
5. ✅ §13.1 的 9 个交互 bug 全部修复(E2E 覆盖关键路径)。
6. ✅ §13.2 的 a11y 基础项补全(手动键盘走查:仅键盘能完成标注全流程)。
7. ✅ 设计 token 已建立,组件零硬编码色值(`grep -rn "#[0-9a-f]{3,6}" components/` 无业务色值)。
8. ✅ Shadow DOM 隔离生效(在含强样式宿主页上 UI 不被污染)。
9. ✅ `TAGS` 全项目单一来源(grep 验证)。
10. ✅ `AGENTS.md` 更新反映新结构。
11. ✅ 旧文件已删除,git 历史保留。

---

## 15. 总体路线图(四阶段)

整个改进分为四个独立 spec,严格按依赖顺序推进。**每个 spec 独立完成「设计 → 计划 → 实现 → 合并」循环,互不阻塞已合并的部分。**

```
┌─────────────────────────────────────────────────────────────┐
│ Phase 0 [当前 spec]  工程化重构 + UI 基础修复                  │
│   WXT + TS + Preact + Signals + 设计token + Shadow DOM        │
│   + 测试体系(vitest 单测 / playwright E2E)                  │
│   + 9 个交互 bug 修复 + a11y 基础补全                          │
│   产出:可测试、组件化、token 化的工程地基                      │
└────────────┬────────────────────────────────────┬───────────┘
             │                                    │
     ┌───────▼────────┐                   ┌──────▼────────┐
     ▼                ▼                   ▼               ▼
┌──────────────────────────┐  ┌────────────────────────────────┐
│ Phase 1: UI 视觉重设计     │  │ Phase 3: 接入 Chrome 内置 AI     │
│   新设计语言/配色/字体      │  │   总结本页标注(A)               │
│   组件视觉重做             │  │   单条解释/翻译(B)              │
│   深色模式(prefers-color) │  │   自动建议标签(C)               │
│   响应式(小屏/移动端)      │  │   静默降级 + 引导开启            │
│   建立在设计 token 之上     │  │   建立在共享模块 + 可测性之上     │
└────────────┬─────────────┘  └────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────────────────┐
│ Phase 2: 交互模型重思考                                       │
│   悬浮操作条 / 可拖拽侧边栏 / Cmd+K 命令面板 / 全局快捷键体系     │
│   建立在组件化架构 + 新视觉语言之上(需 Phase 1 先完成)          │
└──────────────────────────────────────────────────────────────┘
```

### 依赖关系

| Phase | 前置依赖 | 说明 |
|-------|---------|------|
| **Phase 0(本 spec)** | 无 | 地基:工程化 + 组件化 + token + 测试 |
| **Phase 1(UI 视觉重设计)** | Phase 0 | 必须先有设计 token 和组件化,否则重设计无从落地 |
| **Phase 3(AI 接入)** | Phase 0 | 必须先有 `lib/` 共享模块和可测性;**可与 Phase 1 并行** |
| **Phase 2(交互模型重思考)** | Phase 0 + Phase 1 | 新交互范式依赖新视觉语言(Cmd+K 面板/操作条需统一设计) |

### 各 Phase 关键决策状态

- **Phase 0**:本 spec(决策已锁定:WXT/TS/Preact/Signals/vitest/playwright)。
- **Phase 1**:待开 spec。方向已定(参考 shadcn/Liner 等现代标注产品视觉),细节待设计探索。
- **Phase 2**:待开 spec。方向已定(命令面板/可拖拽侧边栏/快捷键体系),细节待设计。
- **Phase 3**:决策已在前期头脑风暴**全部锁定**(Chrome 内置 AI 为主路径;A 总结 + B 解释翻译 + C 标签建议三件套;只发标注文本;静默降级 + 引导;`lib/ai.js` 共享模块;中文 Prompt;300ms 防抖)。开 spec 时无需重新澄清,直接进入设计。

> **执行原则**:每个 Phase 合并后再开下一个,避免长周期大爆炸。Phase 0 是所有后续工作的前提,必须先做扎实。
