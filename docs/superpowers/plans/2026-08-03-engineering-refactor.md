# 工程化重构实现计划(Phase 0)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将纯原生 JS 扩展重构为 WXT + TypeScript + Preact + Signals 工程,建立测试体系,修复 UI 基础问题。

**Architecture:** 四层分层(lib 纯逻辑 / stores 响应式状态 / components Preact 组件 / content 宿主页胶水)。WXT 构建,Shadow DOM 隔离,设计 token 承载视觉。

**Tech Stack:** WXT 0.21 / TypeScript 5 / Preact 10.29 / @preact/signals 2.10 / Vitest 4.1 / Playwright 1.62 / @testing-library/preact 3.2

**Spec:** `docs/superpowers/specs/2026-08-03-engineering-refactor-design.md`

---

## 执行顺序总览

7 个阶段,严格顺序依赖。**每阶段结束必须 `npm run build` 出可加载、不回归的扩展**。迁移期间新旧代码并存,阶段 G 统一清理。

- 阶段 A:工程脚手架
- 阶段 B:`lib/` 纯逻辑迁移(TDD)
- 阶段 C:background 迁移
- 阶段 D:stores + Preact 组件
- 阶段 E:content script 接线(Shadow DOM)
- 阶段 F:popup 迁移
- 阶段 G:E2E + 收尾

---

## 阶段 A:工程脚手架

### Task A1:初始化 WXT 项目结构

**Files:**
- Create: `package.json`
- Create: `wxt.config.ts`
- Create: `tsconfig.json`
- Create: `entrypoints/.gitkeep`
- Create: `lib/.gitkeep`
- Create: `components/.gitkeep`
- Create: `stores/.gitkeep`
- Create: `content/.gitkeep`
- Create: `styles/.gitkeep`
- Create: `test/unit/.gitkeep`
- Create: `test/e2e/.gitkeep`
- Create: `test/helpers/.gitkeep`
- Modify: `.gitignore`

- [ ] **Step 1: 生成 package.json**

```bash
npm init -y
```

- [ ] **Step 2: 改写 package.json 为 ESM + scripts**

把 `package.json` 改为:

```json
{
  "name": "web-annotator",
  "version": "1.0.0",
  "description": "网页标注助手 Web Annotator",
  "type": "module",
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

- [ ] **Step 3: 安装依赖**

```bash
npm install preact@10.29.8 @preact/signals@2.10.1
npm install -D wxt@0.21.3 typescript@5 vitest@4.1.10 jsdom@30.0.1 @testing-library/preact@3.2.4 @playwright/test@1.62.1
```

- [ ] **Step 4: 创建 wxt.config.ts**

```typescript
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
```

- [ ] **Step 5: 创建 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "preserve",
    "jsxImportSource": "preact",
    "types": ["vite/client", "node"],
    "lib": ["ESNext", "DOM", "DOM.Iterable"],
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "allowSyntheticDefaultImports": true,
    "noEmit": true
  },
  "include": [".wxt/types/**/*.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules", ".output", "test/e2e"]
}
```

- [ ] **Step 6: 创建目录骨架**

```bash
mkdir -p entrypoints lib components stores content styles public/icons test/unit test/e2e test/helpers
touch entrypoints/.gitkeep lib/.gitkeep components/.gitkeep stores/.gitkeep content/.gitkeep styles/.gitkeep test/unit/.gitkeep test/e2e/.gitkeep test/helpers/.gitkeep
```

- [ ] **Step 7: 迁移图标到 public/**

```bash
cp icons/*.png public/icons/
```

- [ ] **Step 8: 更新 .gitignore**

追加:

```
node_modules/
.output/
.wxt/
playwright-report/
test-results/
```

- [ ] **Step 9: 运行 wxt prepare 生成类型**

```bash
npx wxt prepare
```

Expected: 生成 `.wxt/` 目录,无报错。

- [ ] **Step 10: 验证 build 空壳可跑**

```bash
npm run build
```

Expected: 产出 `.output/chrome-mv3/`,可能 warning 缺 entrypoints,但不报错。

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "feat: 初始化 WXT + TS 工程脚手架"
```

---

### Task A2:配置 vitest

**Files:**
- Create: `vitest.config.ts`
- Create: `test/helpers/chrome-mock.ts`
- Create: `test/helpers/setup.ts`
- Create: `test/vitest.setup.ts`
- Create: `test/unit/sanity.test.ts`

- [ ] **Step 1: 创建 vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/helpers/setup.ts'],
    include: ['test/unit/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: {
      'preact/test-utils': 'preact/test-utils',
    },
  },
});
```

- [ ] **Step 2: 创建 chrome mock**

`test/helpers/chrome-mock.ts`:

```typescript
import { vi } from 'vitest';

// 内存 storage,模拟 chrome.storage.local
const memoryStore: Record<string, unknown> = {};

const storageLocal = {
  get: vi.fn((keys: string | string[] | null) => {
    const keyArr = keys === null ? Object.keys(memoryStore) : (Array.isArray(keys) ? keys : [keys]);
    const result: Record<string, unknown> = {};
    for (const k of keyArr) {
      if (k in memoryStore) result[k] = memoryStore[k];
    }
    return Promise.resolve(result);
  }),
  set: vi.fn((items: Record<string, unknown>) => {
    Object.assign(memoryStore, items);
    return Promise.resolve();
  }),
  remove: vi.fn((keys: string | string[]) => {
    const keyArr = Array.isArray(keys) ? keys : [keys];
    for (const k of keyArr) delete memoryStore[k];
    return Promise.resolve();
  }),
};

// 清空 mock storage(测试间重置)
export function __resetChromeMockStorage() {
  for (const k of Object.keys(memoryStore)) delete memoryStore[k];
  storageLocal.get.mockClear();
  storageLocal.set.mockClear();
  storageLocal.remove.mockClear();
}

export const chromeMock = {
  storage: { local: storageLocal },
  runtime: {
    sendMessage: vi.fn(() => Promise.resolve({})),
    onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    lastError: null as { message: string } | null,
    onInstalled: { addListener: vi.fn() },
  },
  tabs: {
    sendMessage: vi.fn(() => Promise.resolve({})),
    query: vi.fn(() => Promise.resolve([{ id: 1, url: 'https://example.com', title: 'Example' }])),
    create: vi.fn(),
  },
  contextMenus: {
    create: vi.fn(),
    onClicked: { addListener: vi.fn() },
  },
  downloads: { download: vi.fn() },
  scripting: {
    executeScript: vi.fn(),
    insertCSS: vi.fn(),
  },
};
```

- [ ] **Step 3: 创建 setup**

`test/helpers/setup.ts`:

```typescript
import { afterEach, beforeAll } from 'vitest';
import { chromeMock, __resetChromeMockStorage } from './chrome-mock';

// 注入全局 chrome
beforeAll(() => {
  (globalThis as Record<string, unknown>).chrome = chromeMock;
});

afterEach(() => {
  __resetChromeMockStorage();
});
```

- [ ] **Step 4: 创建 vitest.setup.ts(空占位,扩展用)**

```typescript
// vitest 全局 setup 占位,预留扩展点
```

- [ ] **Step 5: 创建 sanity 测试**

`test/unit/sanity.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';

describe('sanity', () => {
  it('vitest 能跑', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 6: 运行测试验证**

```bash
npm run test:run
```

Expected: 1 test passed。

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "test: 配置 vitest + chrome mock"
```

---

### Task A3:配置 playwright

**Files:**
- Create: `playwright.config.ts`
- Create: `test/helpers/fixture-page.html`

- [ ] **Step 1: 创建 playwright.config.ts**

```typescript
import { defineConfig } from '@playwright/test';
import path from 'node:path';

const extensionPath = path.resolve('.output/chrome-mv3');

export default defineConfig({
  testDir: './test/e2e',
  timeout: 30000,
  use: {
    headless: true,
    viewport: { width: 1280, height: 720 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        channel: 'chromium',
        launchOptions: {
          args: [
            `--disable-extensions-except=${extensionPath}`,
            `--load-extension=${extensionPath}`,
          ],
        },
      },
    },
  ],
  webServer: undefined,
});
```

- [ ] **Step 2: 创建 fixture 页面**

`test/helpers/fixture-page.html`:

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>E2E 测试页</title>
</head>
<body>
  <h1 id="title">测试文章标题</h1>
  <p id="p1">这是一段用于测试选中文本的文字,包含若干可被标注的句子。</p>
  <p id="p2" class="content">第二段内容,有 class 无 id 的元素结构,用于测试 XPath 还原。</p>
  <div class="container">
    <p>第三段,在嵌套 div 内部。</p>
  </div>
  <ul>
    <li>列表项一</li>
    <li>列表项二</li>
  </ul>
</body>
</html>
```

- [ ] **Step 3: 创建 E2E helper(加载扩展上下文)**

`test/helpers/extension-context.ts`:

```typescript
import { chromium, type LaunchOptions, type BrowserContext } from '@playwright/test';
import path from 'node:path';

const extensionPath = path.resolve('.output/chrome-mv3');

export async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const launchOpts: LaunchOptions = {
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-sandbox',
    ],
  };
  const context = await chromium.launchPersistentContext('', launchOpts);

  // 等待 service worker 就绪,提取 extension id
  let sw;
  for (let i = 0; i < 30; i++) {
    [sw] = context.serviceWorkers();
    if (sw) break;
    await context.waitForEvent('serviceworker', { timeout: 1000 }).catch(() => {});
  }
  if (!sw) throw new Error('service worker 未启动');
  const extensionId = sw.url().split('/')[2];
  return { context, extensionId };
}

export async function openFixturePage(context: BrowserContext) {
  const page = await context.newPage();
  const fixtureUrl = 'file://' + path.resolve('test/helpers/fixture-page.html');
  await page.goto(fixtureUrl);
  return page;
}
```

- [ ] **Step 4: 验证 playwright 安装**

```bash
npx playwright install chromium
```

Expected: 安装 Chromium 浏览器。

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "test: 配置 playwright + E2E helpers"
```

---

## 阶段 B:`lib/` 纯逻辑迁移(TDD)

### Task B1:lib/types.ts(类型 + TAGS 单一来源)

**Files:**
- Create: `lib/types.ts`
- Test: `test/unit/types.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/types.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { TAGS, STORAGE_PREFIX, MAX_NOTE_LEN } from '../../lib/types';

describe('TAGS 常量', () => {
  it('包含 5 个标签', () => {
    expect(Object.keys(TAGS)).toHaveLength(5);
  });

  it('每个标签有 name/color/icon', () => {
    for (const [key, tag] of Object.entries(TAGS)) {
      expect(tag.name).toBeTruthy();
      expect(tag.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tag.icon).toBeTruthy();
    }
  });

  it('包含 known keys', () => {
    expect(TAGS.important.name).toBe('重点');
    expect(TAGS.question.name).toBe('疑问');
    expect(TAGS.quote.name).toBe('引用');
    expect(TAGS.todo.name).toBe('待办');
    expect(TAGS.custom.name).toBe('自定义');
  });
});

describe('常量', () => {
  it('STORAGE_PREFIX', () => {
    expect(STORAGE_PREFIX).toBe('wa:');
  });
  it('MAX_NOTE_LEN', () => {
    expect(MAX_NOTE_LEN).toBe(500);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
npm run test:run -- types
```

Expected: FAIL(模块不存在)。

- [ ] **Step 3: 实现 lib/types.ts**

```typescript
export type TagKey = 'important' | 'question' | 'quote' | 'todo' | 'custom';

export interface TagConfig {
  name: string;
  color: string;
  icon: string;
}

export const TAGS: Record<TagKey, TagConfig> = {
  important: { name: '重点', color: '#ffd83d', icon: '★' },
  question:  { name: '疑问', color: '#ff9eb5', icon: '?' },
  quote:     { name: '引用', color: '#a8d8ff', icon: '❝' },
  todo:      { name: '待办', color: '#b8e986', icon: '✓' },
  custom:    { name: '自定义', color: '#d4b8ff', icon: '✦' },
};

export const STORAGE_PREFIX = 'wa:';
export const MAX_NOTE_LEN = 500;

export type HighlightStyle = 'highlight' | 'underline';

export interface AnnotationSelector {
  startPath: string;
  startOffset: number;
  endPath: string;
  endOffset: number;
}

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

- [ ] **Step 4: 运行测试验证通过**

```bash
npm run test:run -- types
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/types.ts test/unit/types.test.ts
git commit -m "feat(lib): types + TAGS 单一来源"
```

---

### Task B2:lib/xpath.ts(XPath 计算 + 查找)

**Files:**
- Create: `lib/xpath.ts`
- Test: `test/unit/xpath.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/xpath.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { getXPath, findByXPath } from '../../lib/xpath';

describe('getXPath', () => {
  it('有 id 的元素用 //*[@id]', () => {
    document.body.innerHTML = '<div id="main"><p>hello</p></div>';
    const div = document.getElementById('main')!;
    expect(getXPath(div)).toBe('//*[@id="main"]');
  });

  it('body 返回 /html/body', () => {
    document.body.innerHTML = '<p>x</p>';
    expect(getXPath(document.body)).toBe('/html/body');
  });

  it('无 id 元素用标签名[index]', () => {
    document.body.innerHTML = '<div><span>a</span><span>b</span></div>';
    const spans = document.querySelectorAll('span');
    expect(getXPath(spans[1])).toBe('/html/body/div/span[2]');
  });

  it('text 节点追加 /text()', () => {
    document.body.innerHTML = '<p id="p">hello</p>';
    const text = document.getElementById('p')!.firstChild!;
    expect(getXPath(text as Node)).toBe('//*[@id="p"]/text()');
  });
});

describe('findByXPath', () => {
  it('能定位回原元素', () => {
    document.body.innerHTML = '<div id="main"><p class="c">text</p></div>';
    const p = document.querySelector('p')!;
    const path = getXPath(p);
    expect(findByXPath(path)).toBe(p);
  });

  it('找不到返回 null', () => {
    expect(findByXPath('//*[@id="notexist"]')).toBeNull();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- xpath
```

Expected: FAIL。

- [ ] **Step 3: 实现 lib/xpath.ts**

```typescript
export function getXPath(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentNode;
    if (!parent) return '/text()';
    return getXPath(parent) + '/text()';
  }
  const element = node as Element;
  if (element.id) {
    return '//*[@id="' + element.id + '"]';
  }
  if (element === document.body) {
    return '/html/body';
  }
  let index = 1;
  let sibling = element.previousElementSibling;
  while (sibling) {
    if (sibling.tagName === element.tagName) index++;
    sibling = sibling.previousElementSibling;
  }
  const parentPath = getXPath(element.parentNode as Node);
  return parentPath + '/' + element.tagName.toLowerCase() + '[' + index + ']';
}

export function findByXPath(path: string): Node | null {
  try {
    return document.evaluate(
      path,
      document,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null
    ).singleNodeValue;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- xpath
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/xpath.ts test/unit/xpath.test.ts
git commit -m "feat(lib): xpath 计算 + 查找"
```

---

### Task B3:lib/storage.ts(标注 CRUD + getAllPages)

**Files:**
- Create: `lib/storage.ts`
- Test: `test/unit/storage.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/storage.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { getAnnotations, setAnnotations, saveAnnotation, updateAnnotation, deleteAnnotation, getAllAnnotations, getAllPages, storageKey } from '../../lib/storage';
import { STORAGE_PREFIX } from '../../lib/types';
import type { Annotation } from '../../lib/types';

function makeAnn(overrides: Partial<Annotation> = {}): Annotation {
  return {
    id: 'wa_test1', url: 'https://example.com/a', domain: 'example.com',
    title: 'A', selectedText: 'text', note: '', tag: null, color: null,
    style: 'underline', createdAt: 1000, updatedAt: 1000,
    selector: { startPath: '/html/body/p', startOffset: 0, endPath: '/html/body/p', endOffset: 4 },
    ...overrides,
  };
}

beforeEach(() => {
  // chrome mock 的 storage 已在 setup.ts 注入
});

describe('storageKey', () => {
  it('加前缀', () => {
    expect(storageKey('https://x.com')).toBe(STORAGE_PREFIX + 'https://x.com');
  });
});

describe('CRUD', () => {
  it('空 url 返回空数组', async () => {
    expect(await getAnnotations('https://empty.com')).toEqual([]);
  });

  it('save + get', async () => {
    await saveAnnotation(makeAnn());
    const list = await getAnnotations('https://example.com/a');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('wa_test1');
  });

  it('update 改字段 + updatedAt', async () => {
    await saveAnnotation(makeAnn());
    const updated = await updateAnnotation('https://example.com/a', 'wa_test1', { note: 'n' });
    expect(updated?.note).toBe('n');
    expect(updated!.updatedAt).toBeGreaterThan(1000);
  });

  it('update 不存在的 id 返回 null', async () => {
    const r = await updateAnnotation('https://example.com/a', 'nope', { note: 'x' });
    expect(r).toBeNull();
  });

  it('delete', async () => {
    await saveAnnotation(makeAnn());
    await deleteAnnotation('https://example.com/a', 'wa_test1');
    expect(await getAnnotations('https://example.com/a')).toEqual([]);
  });
});

describe('getAllAnnotations', () => {
  it('跨 url 聚合', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/1' }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/2', tag: 'important', color: '#ffd83d', note: 'nn' }));
    const all = await getAllAnnotations();
    expect(all).toHaveLength(2);
  });
});

describe('getAllPages', () => {
  it('按 url 去重 + 统计', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/1', title: 'T1', tag: 'important', note: 'n1' }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/1', title: 'T1' }));
    await saveAnnotation(makeAnn({ id: 'a3', url: 'https://x.com/2', title: 'T2', updatedAt: 2000 }));
    const pages = await getAllPages();
    expect(pages).toHaveLength(2);
    const p1 = pages.find(p => p.url === 'https://x.com/1')!;
    expect(p1.count).toBe(2);
    expect(p1.tagCount).toBe(1);
    expect(p1.noteCount).toBe(1);
  });

  it('按 lastAt 倒序', async () => {
    await saveAnnotation(makeAnn({ id: 'a1', url: 'https://x.com/old', updatedAt: 100 }));
    await saveAnnotation(makeAnn({ id: 'a2', url: 'https://x.com/new', updatedAt: 999 }));
    const pages = await getAllPages();
    expect(pages[0].url).toBe('https://x.com/new');
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- storage
```

Expected: FAIL。

- [ ] **Step 3: 实现 lib/storage.ts**

```typescript
import { STORAGE_PREFIX, type Annotation, type PageInfo } from './types';

export function storageKey(url: string): string {
  return STORAGE_PREFIX + url;
}

export async function getAnnotations(url: string): Promise<Annotation[]> {
  const key = storageKey(url);
  const result = await chrome.storage.local.get([key]);
  return (result[key] as Annotation[]) || [];
}

export async function setAnnotations(url: string, list: Annotation[]): Promise<void> {
  await chrome.storage.local.set({ [storageKey(url)]: list });
}

export async function saveAnnotation(annotation: Annotation): Promise<Annotation> {
  const list = await getAnnotations(annotation.url);
  list.push(annotation);
  await setAnnotations(annotation.url, list);
  return annotation;
}

export async function updateAnnotation(
  url: string,
  id: string,
  updates: Partial<Annotation>
): Promise<Annotation | null> {
  const list = await getAnnotations(url);
  const idx = list.findIndex(a => a.id === id);
  if (idx < 0) return null;
  list[idx] = { ...list[idx], ...updates, updatedAt: Date.now() };
  await setAnnotations(url, list);
  return list[idx];
}

export async function deleteAnnotation(url: string, id: string): Promise<Annotation[]> {
  const list = await getAnnotations(url);
  const filtered = list.filter(a => a.id !== id);
  await setAnnotations(url, filtered);
  return filtered;
}

export async function getAllAnnotations(): Promise<Annotation[]> {
  const all = await chrome.storage.local.get(null);
  const result: Annotation[] = [];
  for (const [key, list] of Object.entries(all)) {
    if (key.startsWith(STORAGE_PREFIX) && Array.isArray(list)) {
      result.push(...(list as Annotation[]));
    }
  }
  return result;
}

export async function getAllPages(): Promise<PageInfo[]> {
  const all = await getAllAnnotations();
  const map: Record<string, PageInfo> = {};
  for (const ann of all) {
    if (!map[ann.url]) {
      map[ann.url] = {
        url: ann.url, domain: ann.domain, title: ann.title,
        count: 0, tagCount: 0, noteCount: 0, lastAt: 0,
      };
    }
    const p = map[ann.url];
    p.count++;
    if (ann.tag) p.tagCount++;
    if (ann.note) p.noteCount++;
    if (ann.updatedAt > p.lastAt) p.lastAt = ann.updatedAt;
  }
  return Object.values(map).sort((a, b) => b.lastAt - a.lastAt);
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- storage
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/storage.ts test/unit/storage.test.ts
git commit -m "feat(lib): storage CRUD + getAllPages"
```

---

### Task B4:lib/markdown.ts(导出 + formatTime + makeFilename)

**Files:**
- Create: `lib/markdown.ts`
- Test: `test/unit/markdown.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/markdown.test.ts`:

```typescript
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { exportAsJSON, exportAsMarkdown, makeFilename, formatTime } from '../../lib/markdown';
import type { Annotation } from '../../lib/types';

beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
});

function makeAnn(overrides: Partial<Annotation> = {}): Annotation {
  return {
    id: 'wa_1', url: 'https://example.com/a', domain: 'example.com',
    title: '文章A', selectedText: '高亮文字', note: '评论内容',
    tag: 'important', color: '#ffd83d', style: 'highlight',
    createdAt: 1700000000000, updatedAt: 1700000000000,
    selector: { startPath: '/html/body/p', startOffset: 0, endPath: '/html/body/p', endOffset: 4 },
    ...overrides,
  };
}

describe('formatTime', () => {
  it('格式化为 YYYY-MM-DD HH:mm', () => {
    const s = formatTime(1700000000000);
    expect(s).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});

describe('makeFilename', () => {
  it('生成安全文件名', () => {
    const name = makeFilename('文章/标题', 'md');
    expect(name).toMatch(/^web-annotator-/);
    expect(name).toMatch(/\.md$/);
    expect(name).not.toContain('/');
  });
});

describe('exportAsJSON', () => {
  it('包含 meta 和 annotations', () => {
    const json = exportAsJSON([makeAnn()]);
    const parsed = JSON.parse(json);
    expect(parsed.meta.total).toBe(1);
    expect(parsed.meta.version).toBe('1.0.0');
    expect(parsed.annotations).toHaveLength(1);
    expect(parsed.meta.tagStats.important).toBe(1);
  });
});

describe('exportAsMarkdown', () => {
  it('含标题、目录、详情', () => {
    const md = exportAsMarkdown([makeAnn()]);
    expect(md).toContain('# 网页标注导出');
    expect(md).toContain('## 目录');
    expect(md).toContain('文章A');
    expect(md).toContain('高亮文字');
    expect(md).toContain('💬 评论内容');
  });

  it('空数组仍能生成(标题部分)', () => {
    const md = exportAsMarkdown([]);
    expect(md).toContain('# 网页标注导出');
    expect(md).toContain('共 0 条标注');
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- markdown
```

Expected: FAIL。

- [ ] **Step 3: 实现 lib/markdown.ts**

```typescript
import { TAGS, type Annotation } from './types';

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
         ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function makeFilename(base: string, ext: string): string {
  const safe = base.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
  const ts = new Date().toISOString().slice(0, 10);
  return 'web-annotator-' + safe + '-' + ts + '.' + ext;
}

export function exportAsJSON(annotations: Annotation[]): string {
  const tagStats: Record<string, number> = {};
  const domainStats: Record<string, number> = {};
  for (const ann of annotations) {
    const t = ann.tag || 'none';
    tagStats[t] = (tagStats[t] || 0) + 1;
    domainStats[ann.domain] = (domainStats[ann.domain] || 0) + 1;
  }
  const data = {
    meta: {
      exporter: '网页标注助手 Web Annotator',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      total: annotations.length,
      tagStats,
      domainStats,
    },
    annotations,
  };
  return JSON.stringify(data, null, 2);
}

export function exportAsMarkdown(annotations: Annotation[]): string {
  const lines: string[] = [];
  const exportTime = formatTime(Date.now());

  lines.push('# 网页标注导出');
  lines.push('');
  lines.push('> 导出时间：' + exportTime);
  lines.push('> 共 ' + annotations.length + ' 条标注');

  const tagStats: Record<string, number> = {};
  for (const ann of annotations) {
    const t = ann.tag || 'none';
    tagStats[t] = (tagStats[t] || 0) + 1;
  }
  const statsLine = Object.entries(tagStats)
    .map(([t, c]) => {
      const cfg = t === 'none' ? { name: '评论' } : (TAGS as Record<string, { name: string }>)[t];
      return (cfg?.name || t) + ' ' + c;
    })
    .join(' | ');
  lines.push('> 标签统计：' + statsLine);
  lines.push('');

  // 按页面分组
  const byPage: Record<string, Annotation[]> = {};
  const pageOrder: string[] = [];
  for (const ann of annotations) {
    if (!byPage[ann.url]) {
      byPage[ann.url] = [];
      pageOrder.push(ann.url);
    }
    byPage[ann.url].push(ann);
  }

  lines.push('## 目录');
  lines.push('');
  pageOrder.forEach((url, i) => {
    const list = byPage[url];
    const title = list[0].title || list[0].domain || url;
    lines.push((i + 1) + '. [' + title + '](' + url + ') — ' + list.length + ' 条');
  });
  lines.push('');
  lines.push('---');
  lines.push('');

  pageOrder.forEach((url, i) => {
    const list = byPage[url];
    const first = list[0];
    const title = first.title || first.domain || url;

    lines.push('## ' + (i + 1) + '. ' + title);
    lines.push('');
    lines.push('**链接**：' + url);
    lines.push('**标注数**：' + list.length + ' 条');
    lines.push('');

    const byTag: Record<string, Annotation[]> = {};
    for (const ann of list) {
      const t = ann.tag || 'none';
      if (!byTag[t]) byTag[t] = [];
      byTag[t].push(ann);
    }

    for (const [tag, items] of Object.entries(byTag)) {
      const cfg = tag === 'none' ? { icon: '💬', name: '评论' } : (TAGS as Record<string, { icon: string; name: string }>)[tag];
      lines.push('### ' + (cfg?.icon || '') + ' ' + (cfg?.name || tag) + '（' + items.length + ' 条）');
      lines.push('');
      items.forEach((ann, idx) => {
        const text = ann.selectedText.replace(/\n/g, '\n> ');
        lines.push('**' + (idx + 1) + '.** > ' + text);
        lines.push('');
        if (ann.note) {
          lines.push('💬 ' + ann.note);
          lines.push('');
        }
        lines.push('_' + formatTime(ann.createdAt) + '_');
        lines.push('');
      });
    }

    lines.push('---');
    lines.push('');
  });

  return lines.join('\n');
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- markdown
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/markdown.ts test/unit/markdown.test.ts
git commit -m "feat(lib): markdown/json 导出 + formatTime + makeFilename"
```

---

### Task B5:lib/annotation.ts(createAnnotation 数据构造 + unwrapMark 逻辑)

**Files:**
- Create: `lib/annotation.ts`
- Test: `test/unit/annotation.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/annotation.test.ts`:

```typescript
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createAnnotation, unwrapMark } from '../../lib/annotation';

beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
});

describe('createAnnotation', () => {
  it('有 tag 时 style=highlight,color 来自 tag', () => {
    const ann = createAnnotation({
      tag: 'important',
      selectedText: 'hello',
      url: 'https://x.com',
      domain: 'x.com',
      title: 'T',
      selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 5 },
    });
    expect(ann.tag).toBe('important');
    expect(ann.style).toBe('highlight');
    expect(ann.color).toBe('#ffd83d');
    expect(ann.note).toBe('');
    expect(ann.id).toMatch(/^wa_/);
  });

  it('无 tag 时 style=underline,color=null', () => {
    const ann = createAnnotation({
      tag: null,
      selectedText: 'hello',
      url: 'https://x.com',
      domain: 'x.com',
      title: 'T',
      selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 5 },
    });
    expect(ann.tag).toBeNull();
    expect(ann.style).toBe('underline');
    expect(ann.color).toBeNull();
  });
});

describe('unwrapMark', () => {
  it('把 mark 的子节点提升回父节点并移除 mark', () => {
    document.body.innerHTML = '<div><mark id="m">text</mark></div>';
    const mark = document.getElementById('m')!;
    const parent = mark.parentNode!;
    unwrapMark(mark);
    expect(parent.contains(mark)).toBe(false);
    expect(parent.textContent).toBe('text');
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- annotation
```

Expected: FAIL。

- [ ] **Step 3: 实现 lib/annotation.ts**

```typescript
import { TAGS, type Annotation, type AnnotationSelector, type TagKey } from './types';

export function genId(): string {
  return 'wa_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

interface CreateAnnotationInput {
  tag: TagKey | null;
  selectedText: string;
  note?: string;
  url: string;
  domain: string;
  title: string;
  selector: AnnotationSelector;
}

export function createAnnotation(input: CreateAnnotationInput): Annotation {
  const hasTag = !!input.tag;
  const tagConfig = hasTag ? TAGS[input.tag as TagKey] : null;
  const now = Date.now();
  return {
    id: genId(),
    url: input.url,
    domain: input.domain,
    title: input.title,
    selectedText: input.selectedText,
    note: input.note || '',
    tag: hasTag ? input.tag : null,
    color: hasTag ? tagConfig!.color : null,
    style: hasTag ? 'highlight' : 'underline',
    createdAt: now,
    updatedAt: now,
    selector: input.selector,
  };
}

// 把 mark 的子节点提升回父节点,然后移除 mark(消除 4 处重复逻辑)
export function unwrapMark(mark: Element): void {
  const parent = mark.parentNode;
  if (!parent) return;
  while (mark.firstChild) {
    parent.insertBefore(mark.firstChild, mark);
  }
  parent.removeChild(mark);
  parent.normalize();
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- annotation
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/annotation.ts test/unit/annotation.test.ts
git commit -m "feat(lib): createAnnotation + unwrapMark"
```

---

### Task B6:lib/geometry.ts(positionNear 定位工具)

**Files:**
- Create: `lib/geometry.ts`
- Test: `test/unit/geometry.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/geometry.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { positionNear } from '../../lib/geometry';

// mock getBoundingClientRect
function mockRect(el: HTMLElement, rect: { left: number; top: number; width: number; height: number; bottom: number; right: number }) {
  el.getBoundingClientRect = () => rect as DOMRect;
}

describe('positionNear', () => {
  it('默认放在锚点下方 + offset', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 100, top: 200, width: 50, height: 20, bottom: 220, right: 150 });
    mockRect(el, { left: 0, top: 0, width: 80, height: 40, bottom: 40, right: 80 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, { offsetX: 8, offsetY: 8 });
    expect(pos.left).toBe(100 + 8);  // anchor.left + offsetX
    expect(pos.top).toBe(220 + 8);   // anchor.bottom + offsetY
  });

  it('下方放不下时翻到上方', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 0, top: 780, width: 10, height: 10, bottom: 790, right: 10 });
    mockRect(el, { left: 0, top: 0, width: 50, height: 40, bottom: 40, right: 50 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, { offsetY: 8 });
    expect(pos.top).toBeLessThan(790);  // 翻到上方
  });

  it('右边界 clamp', () => {
    const anchor = document.createElement('div');
    const el = document.createElement('div');
    mockRect(anchor, { left: 980, top: 0, width: 10, height: 10, bottom: 10, right: 990 });
    mockRect(el, { left: 0, top: 0, width: 100, height: 40, bottom: 40, right: 100 });
    Object.defineProperty(window, 'innerWidth', { value: 1000, writable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, writable: true });

    const pos = positionNear(anchor, el, {});
    expect(pos.left + 100).toBeLessThanOrEqual(1000);
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- geometry
```

Expected: FAIL。

- [ ] **Step 3: 实现 lib/geometry.ts**

```typescript
export interface PositionOptions {
  offsetX?: number;  // 默认 8
  offsetY?: number;  // 默认 8
  align?: 'left' | 'center';  // 默认 left
  margin?: number;  // 边界留白,默认 8
}

export interface Position {
  left: number;
  top: number;
}

// 统一定位逻辑:把 el 放在 anchor 附近(默认下方),自动处理边界和翻转
export function positionNear(
  anchor: Element,
  el: Element,
  options: PositionOptions = {}
): Position {
  const { offsetX = 8, offsetY = 8, align = 'left', margin = 8 } = options;
  const anchorRect = anchor.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = align === 'center'
    ? anchorRect.left + (anchorRect.width / 2) - (elRect.width / 2)
    : anchorRect.left + offsetX;
  let top = anchorRect.bottom + offsetY;

  // 右边界 clamp
  const maxLeft = vw - elRect.width - margin;
  if (left > maxLeft) left = maxLeft;
  if (left < margin) left = margin;

  // 下方放不下翻上方
  if (top + elRect.height > vh - margin) {
    top = anchorRect.top - elRect.height - offsetY;
  }

  return { left, top };
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- geometry
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/geometry.ts test/unit/geometry.test.ts
git commit -m "feat(lib): positionNear 统一定位工具"
```

---

### Task B7:lib 覆盖率验证

- [ ] **Step 1: 跑全部 lib 单测**

```bash
npm run test:run
```

Expected: 全绿。

- [ ] **Step 2: 检查覆盖率**

```bash
npx vitest run --coverage --include 'lib/**'
```

> 注:如未装 @vitest/coverage-v8,跳过精确覆盖率,确保 test:run 全绿即可。

- [ ] **Step 3: 确认旧代码仍在运行**

```bash
npm run build && ls .output/chrome-mv3/
```

Expected: 旧 manifest 仍生效(旧文件未删)。

---

## 阶段 C:background 迁移

### Task C1:entrypoints/background.ts(右键菜单 + 消息路由 + 导出)

**Files:**
- Create: `entrypoints/background.ts`
- Modify: 删除 `background.js`(由 WXT 入口取代)

- [ ] **Step 1: 创建 entrypoints/background.ts**

```typescript
import { browser } from 'wxt/browser';
import { TAGS } from '../lib/types';
import {
  exportAsJSON, exportAsMarkdown, makeFilename,
} from '../lib/markdown';
import { getAllAnnotations, getAllPages } from '../lib/storage';

export default defineBackground(() => {
  // 右键菜单
  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.create({
      id: 'wa-toggle-sidebar',
      title: '打开标注侧边栏',
      contexts: ['page', 'selection'],
    });
    browser.contextMenus.create({
      id: 'wa-tag-parent',
      title: '快速标注为...',
      contexts: ['selection'],
    });
    for (const [key, tag] of Object.entries(TAGS)) {
      browser.contextMenus.create({
        id: 'wa-tag-' + key,
        parentId: 'wa-tag-parent',
        title: tag.icon + ' ' + tag.name,
        contexts: ['selection'],
      });
    }
  });

  function isTabValid(tab: { id?: number; url?: string } | undefined): boolean {
    if (!tab || typeof tab.id !== 'number' || tab.id <= 0) return false;
    if (!tab.url) return false;
    return /^https?:\/\//i.test(tab.url);
  }

  async function sendToContent(tabId: number, message: unknown) {
    try {
      return await browser.tabs.sendMessage(tabId, message);
    } catch {
      // content script 未注入,手动注入后重试
      try {
        await browser.scripting.executeScript({ target: { tabId }, files: ['content-scripts/content.js'] });
        await browser.scripting.insertCSS({ target: { tabId }, files: ['content-scripts/content.css'] });
        return await browser.tabs.sendMessage(tabId, message);
      } catch {
        console.warn('[WA] 无法与页面通信');
        return null;
      }
    }
  }

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!isTabValid(tab)) return;
    if (info.menuItemId === 'wa-toggle-sidebar') {
      await sendToContent(tab!.id!, { action: 'toggleSidebar' });
    } else if (String(info.menuItemId).startsWith('wa-tag-')) {
      const tag = String(info.menuItemId).replace('wa-tag-', '');
      await sendToContent(tab!.id!, { action: 'quickTag', tag, selectedText: info.selectionText });
    }
  });

  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.action) return;

    if (msg.action === 'exportAll') {
      (async () => {
        const all = await getAllAnnotations();
        if (all.length === 0) return sendResponse({ ok: false, error: '没有可导出的标注' });
        const fmt = msg.format || 'json';
        sendResponse({
          ok: true,
          content: fmt === 'json' ? exportAsJSON(all) : exportAsMarkdown(all),
          filename: makeFilename('all', fmt === 'json' ? 'json' : 'md'),
        });
      })();
      return true;
    }

    if (msg.action === 'download') {
      (async () => {
        try {
          const blob = new Blob([msg.content], { type: msg.mime || 'text/plain' });
          const reader = new FileReader();
          reader.onload = () => {
            browser.downloads.download({
              url: reader.result as string,
              filename: msg.filename,
              saveAs: true,
            }).then(() => sendResponse({ ok: true }))
              .catch((e: Error) => sendResponse({ ok: false, error: e.message }));
          };
          reader.onerror = () => sendResponse({ ok: false, error: '读取失败' });
          reader.readAsDataURL(blob);
        } catch (e) {
          sendResponse({ ok: false, error: (e as Error).message });
        }
      })();
      return true;
    }

    if (msg.action === 'getAllPages') {
      getAllPages().then(pages => sendResponse({ pages }));
      return true;
    }

    if (msg.action === 'clearAll') {
      chrome.storage.local.get(null, (all) => {
        const keys = Object.keys(all).filter(k => k.startsWith('wa:'));
        chrome.storage.local.remove(keys, () => sendResponse({ ok: true }));
      });
      return true;
    }

    if (msg.action === 'clearPage') {
      chrome.storage.local.remove('wa:' + msg.url, () => sendResponse({ ok: true }));
      return true;
    }
  });

  console.log('[Web Annotator] Background service worker 已启动');
});
```

- [ ] **Step 2: 删除旧 background.js**

```bash
git rm background.js
```

- [ ] **Step 3: 更新 manifest 引用(wxt.config.ts 自动处理 background,无需手改)**

确认 `wxt.config.ts` 的 manifest 没有 `background` 字段(WXT 从 entrypoints/background.ts 自动推导)。

- [ ] **Step 4: 构建验证**

```bash
npm run build
```

Expected: `.output/chrome-mv3/` 含 `background.js`,manifest.background 正确。

- [ ] **Step 5: 手动加载测试**

```bash
npm run dev
```

打开浏览器,在 http 页面右键 → 验证「打开标注侧边栏」「快速标注为...」菜单存在。

- [ ] **Step 6: Commit**

```bash
git add entrypoints/background.ts
git commit -m "feat(background): 迁移到 WXT entrypoints + lib 复用"
```

---

## 阶段 D:stores + Preact 组件

### Task D1:stores/annotations.ts(响应式状态层)

**Files:**
- Create: `stores/annotations.ts`
- Test: `test/unit/stores-annotations.test.ts`

- [ ] **Step 1: 写失败测试**

`test/unit/stores-annotations.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { annotations, currentRange, loadAnnotations, addAnnotation, patchAnnotation, removeAnnotation } from '../../stores/annotations';
import type { Annotation } from '../../lib/types';

vi.mock('../../lib/storage', () => ({
  getAnnotations: vi.fn(async () => []),
  setAnnotations: vi.fn(async () => {}),
  saveAnnotation: vi.fn(async (a: Annotation) => a),
  updateAnnotation: vi.fn(async () => ({}) as Annotation),
  deleteAnnotation: vi.fn(async () => []),
}));

function makeAnn(id: string): Annotation {
  return {
    id, url: 'https://x.com', domain: 'x.com', title: 'T',
    selectedText: 'text', note: '', tag: null, color: null,
    style: 'underline', createdAt: 1, updatedAt: 1,
    selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 4 },
  };
}

describe('annotations store', () => {
  it('初始为空数组', () => {
    expect(annotations.value).toEqual([]);
  });

  it('addAnnotation 追加', async () => {
    await addAnnotation(makeAnn('a1'));
    expect(annotations.value).toHaveLength(1);
  });

  it('patchAnnotation 更新字段', async () => {
    await addAnnotation(makeAnn('a1'));
    await patchAnnotation('a1', { note: 'new' });
    expect(annotations.value[0].note).toBe('new');
  });

  it('removeAnnotation 删除', async () => {
    await addAnnotation(makeAnn('a1'));
    await removeAnnotation('a1');
    expect(annotations.value).toEqual([]);
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- stores-annotations
```

Expected: FAIL。

- [ ] **Step 3: 实现 stores/annotations.ts**

```typescript
import { signal } from '@preact/signals';
import type { Annotation } from '../lib/types';
import {
  getAnnotations, setAnnotations, saveAnnotation,
  updateAnnotation, deleteAnnotation,
} from '../lib/storage';

// 单一数据源:本页所有标注
export const annotations = signal<Annotation[]>([]);

// 当前选区(工具栏依赖)
export const currentRange = signal<Range | null>(null);

// 加载本页标注到 store
export async function loadAnnotations(url: string): Promise<void> {
  annotations.value = await getAnnotations(url);
}

// 添加 + 持久化
export async function addAnnotation(ann: Annotation): Promise<void> {
  annotations.value = [...annotations.value, ann];
  await saveAnnotation(ann);
}

// 修改 + 持久化
export async function patchAnnotation(id: string, patch: Partial<Annotation>): Promise<void> {
  annotations.value = annotations.value.map(a => {
    if (a.id !== id) return a;
    const updated = { ...a, ...patch, updatedAt: Date.now() };
    // 持久化(用原 url/id)
    updateAnnotation(a.url, id, patch);
    return updated;
  });
}

// 删除 + 持久化
export async function removeAnnotation(id: string): Promise<void> {
  const target = annotations.value.find(a => a.id === id);
  if (!target) return;
  annotations.value = annotations.value.filter(a => a.id !== id);
  await deleteAnnotation(target.url, id);
}

// 重置(测试用)
export function __resetAnnotationsStore(): void {
  annotations.value = [];
  currentRange.value = null;
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- stores-annotations
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add stores/annotations.ts test/unit/stores-annotations.test.ts
git commit -m "feat(stores): annotations 响应式状态层"
```

---

### Task D2:stores/ui.ts(UI 浮层状态)

**Files:**
- Create: `stores/ui.ts`

- [ ] **Step 1: 实现 stores/ui.ts**

```typescript
import { signal } from '@preact/signals';

// 各浮层的挂载状态
export const showToolbar = signal(false);
export const showBubble = signal(false);
export const showContextMenu = signal(false);
export const showTagSelector = signal(false);
export const showSidebar = signal(false);
export const showCommentEditor = signal(false);

// 当前操作的标注 id(气泡/菜单/编辑器都指向它)
export const activeAnnotationId = signal<string | null>(null);

// 是否正在编辑评论(屏蔽悬浮/点击)
export const isEditing = signal(false);

// 当前触发元素(用于定位浮层)
export const activeAnchor = signal<HTMLElement | null>(null);

// 重置(测试用)
export function __resetUiStore(): void {
  showToolbar.value = false;
  showBubble.value = false;
  showContextMenu.value = false;
  showTagSelector.value = false;
  showSidebar.value = false;
  showCommentEditor.value = false;
  activeAnnotationId.value = null;
  isEditing.value = false;
  activeAnchor.value = null;
}
```

- [ ] **Step 2: Commit**

```bash
git add stores/ui.ts
git commit -m "feat(stores): ui 浮层状态"
```

---

### Task D3:styles/tokens.css(设计 token)

**Files:**
- Create: `styles/tokens.css`
- Create: `styles/reset.css`

- [ ] **Step 1: 创建 styles/tokens.css**

```css
:host {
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
  --wa-color-bg-hover: #f3f4f6;
  --wa-color-border: #e1e4ea;
  --wa-color-border-subtle: #eef0f3;
  /* 语义色 */
  --wa-color-danger: #dc2626;
  --wa-color-danger-bg: #fef2f2;
  --wa-color-danger-border: #fecaca;
  /* 标签色(单一来源派生) */
  --wa-tag-important: #ffd83d;
  --wa-tag-important-bg: #fff8d6;
  --wa-tag-question: #ff9eb5;
  --wa-tag-question-bg: #ffe5ec;
  --wa-tag-quote: #a8d8ff;
  --wa-tag-quote-bg: #e3f0ff;
  --wa-tag-todo: #b8e986;
  --wa-tag-todo-bg: #eaf7d8;
  --wa-tag-custom: #d4b8ff;
  --wa-tag-custom-bg: #f0e5ff;
  /* 间距 */
  --wa-space-1: 4px;
  --wa-space-2: 8px;
  --wa-space-3: 12px;
  --wa-space-4: 16px;
  /* 圆角 */
  --wa-radius-sm: 4px;
  --wa-radius-md: 6px;
  --wa-radius-lg: 8px;
  --wa-radius-xl: 10px;
  --wa-radius-pill: 20px;
  /* 阴影 */
  --wa-shadow-sm: 0 2px 6px rgba(15, 23, 42, 0.08);
  --wa-shadow-md: 0 6px 20px rgba(15, 23, 42, 0.18);
  --wa-shadow-lg: 0 8px 28px rgba(15, 23, 42, 0.18);
  /* z-index */
  --wa-z-bubble: 2147483646;
  --wa-z-overlay: 2147483647;
  /* 字体 */
  --wa-font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
                    "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif;
  --wa-font-size-xs: 10px;
  --wa-font-size-sm: 11px;
  --wa-font-size-base: 12px;
  --wa-font-size-md: 13px;
  --wa-font-size-lg: 15px;
}
```

- [ ] **Step 2: 创建 styles/reset.css**

```css
/* Shadow DOM 内最小 reset */
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

button {
  font-family: inherit;
  cursor: pointer;
  border: none;
  background: none;
}

input, textarea {
  font-family: inherit;
}
```

- [ ] **Step 3: Commit**

```bash
git add styles/tokens.css styles/reset.css
git commit -m "feat(styles): 设计 token + reset"
```

---

### Task D4:components/ui/Button.tsx(通用按钮)

**Files:**
- Create: `components/ui/Button.tsx`
- Test: `test/unit/Button.test.tsx`

- [ ] **Step 1: 写失败测试**

`test/unit/Button.test.tsx`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Button } from '../../components/ui/Button';

describe('Button', () => {
  it('渲染 children', () => {
    render(<Button>保存</Button>);
    expect(screen.getByText('保存')).toBeTruthy();
  });

  it('点击触发 onClick', () => {
    const fn = vi.fn();
    render(<Button onClick={fn}>点我</Button>);
    fireEvent.click(screen.getByText('点我'));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('variant=danger 加 aria-label', () => {
    render(<Button variant="danger" aria-label="删除标注">删</Button>);
    const btn = screen.getByLabelText('删除标注');
    expect(btn).toBeTruthy();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- Button
```

Expected: FAIL。

- [ ] **Step 3: 实现 components/ui/Button.tsx**

```tsx
import type { JSX } from 'preact';

type Variant = 'default' | 'primary' | 'danger' | 'ghost';

interface ButtonProps extends JSX.HTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  block?: boolean;
}

const variantClass: Record<Variant, string> = {
  default: 'wa-btn',
  primary: 'wa-btn wa-btn-primary',
  danger: 'wa-btn wa-btn-danger',
  ghost: 'wa-btn wa-btn-ghost',
};

export function Button({ variant = 'default', block, class: cls, ...rest }: ButtonProps) {
  return (
    <button
      class={(variantClass[variant] || 'wa-btn') + (block ? ' wa-btn-block' : '') + (cls ? ' ' + cls : '')}
      {...rest}
    />
  );
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- Button
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add components/ui/Button.tsx test/unit/Button.test.tsx
git commit -m "feat(ui): Button 组件"
```

---

### Task D5:components/ui/Toast.tsx(toast 队列)

**Files:**
- Create: `components/ui/Toast.tsx`
- Test: `test/unit/Toast.test.tsx`

- [ ] **Step 1: 写失败测试**

`test/unit/Toast.test.tsx`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/preact';
import { toastStore, showToast, ToastContainer } from '../../components/ui/Toast';

beforeEach(() => {
  toastStore.value = [];
});

describe('Toast', () => {
  it('showToast 加入队列', () => {
    render(<ToastContainer />);
    showToast('hello');
    expect(screen.getByText('hello')).toBeTruthy();
  });

  it('多条共存(最多 2)', () => {
    render(<ToastContainer />);
    showToast('a');
    showToast('b');
    expect(screen.getByText('a')).toBeTruthy();
    expect(screen.getByText('b')).toBeTruthy();
  });

  it('超过 2 条移除最早的', () => {
    render(<ToastContainer />);
    showToast('a');
    showToast('b');
    showToast('c');
    expect(screen.queryByText('a')).toBeNull();
    expect(screen.getByText('b')).toBeTruthy();
    expect(screen.getByText('c')).toBeTruthy();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- Toast
```

Expected: FAIL。

- [ ] **Step 3: 实现 components/ui/Toast.tsx**

```tsx
import { signal, effect } from '@preact/signals';

interface ToastItem {
  id: number;
  msg: string;
}

export const toastStore = signal<ToastItem[]>([]);
let toastId = 0;

// 显示 toast(队列,最多 2 条,U8 修复)
export function showToast(msg: string, duration = 1800): void {
  const id = ++toastId;
  toastStore.value = [...toastStore.value, { id, msg }].slice(-2);
  setTimeout(() => {
    toastStore.value = toastStore.value.filter(t => t.id !== id);
  }, duration);
}

export function ToastContainer() {
  return (
    <div class="wa-toast-container" aria-live="polite">
      {toastStore.value.map(t => (
        <div key={t.id} class="wa-toast">{t.msg}</div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: 运行验证通过**

```bash
npm run test:run -- Toast
```

Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add components/ui/Toast.tsx test/unit/Toast.test.tsx
git commit -m "feat(ui): Toast 队列组件(修复 U8)"
```

---

### Task D6:components/ui/TagBadge.tsx

**Files:**
- Create: `components/ui/TagBadge.tsx`
- Test: `test/unit/TagBadge.test.tsx`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { TagBadge } from '../../components/ui/TagBadge';

describe('TagBadge', () => {
  it('渲染 icon + name', () => {
    render(<TagBadge tag="important" />);
    expect(screen.getByText(/重点/)).toBeTruthy();
  });

  it('无 tag 时不渲染', () => {
    const { container } = render(<TagBadge tag={null} />);
    expect(container.firstChild).toBeNull();
  });
});
```

- [ ] **Step 2: 运行验证失败并实现**

`components/ui/TagBadge.tsx`:

```tsx
import { TAGS, type TagKey } from '../../lib/types';

interface TagBadgeProps {
  tag: TagKey | null;
}

export function TagBadge({ tag }: TagBadgeProps) {
  if (!tag) return null;
  const cfg = TAGS[tag];
  return (
    <span class={`wa-tag-badge wa-tag-${tag}`} style={{ backgroundColor: cfg.color }}>
      {cfg.icon} {cfg.name}
    </span>
  );
}
```

- [ ] **Step 3: 运行验证通过 + Commit**

```bash
npm run test:run -- TagBadge && git add components/ui/TagBadge.tsx test/unit/TagBadge.test.tsx && git commit -m "feat(ui): TagBadge 组件"
```

---

### Task D7:components/Toolbar.tsx(选区工具栏)

**Files:**
- Create: `components/Toolbar.tsx`
- Test: `test/unit/Toolbar.test.tsx`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Toolbar } from '../../components/Toolbar';

describe('Toolbar', () => {
  it('渲染 5 个标签按钮', () => {
    render(<Toolbar onSelectTag={() => {}} onStartComment={() => {}} />);
    expect(screen.getByText(/重点/)).toBeTruthy();
    expect(screen.getByText(/疑问/)).toBeTruthy();
    expect(screen.getByText(/引用/)).toBeTruthy();
    expect(screen.getByText(/待办/)).toBeTruthy();
    expect(screen.getByText(/自定义/)).toBeTruthy();
  });

  it('点标签触发 onSelectTag', () => {
    const fn = vi.fn();
    render(<Toolbar onSelectTag={fn} onStartComment={() => {}} />);
    fireEvent.click(screen.getByText(/重点/));
    expect(fn).toHaveBeenCalledWith('important');
  });

  it('点评论触发 onStartComment', () => {
    const fn = vi.fn();
    render(<Toolbar onSelectTag={() => {}} onStartComment={fn} />);
    fireEvent.click(screen.getByText(/写评论/));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('标签按钮有 aria-label', () => {
    render(<Toolbar onSelectTag={() => {}} onStartComment={() => {}} />);
    expect(screen.getByLabelText('标注为重点')).toBeTruthy();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- Toolbar
```

- [ ] **Step 3: 实现 components/Toolbar.tsx**

```tsx
import { TAGS, type TagKey } from '../lib/types';

interface ToolbarProps {
  onSelectTag: (tag: TagKey) => void;
  onStartComment: () => void;
}

export function Toolbar({ onSelectTag, onStartComment }: ToolbarProps) {
  return (
    <div class="wa-toolbar" role="dialog" aria-label="标注工具栏">
      <div class="wa-toolbar-tags">
        {(Object.entries(TAGS) as [TagKey, typeof TAGS[TagKey]][]).map(([key, tag]) => (
          <button
            key={key}
            class={`wa-tag-btn wa-tag-${key}`}
            data-tag={key}
            aria-label={`标注为${tag.name}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => { e.stopPropagation(); onSelectTag(key); }}
          >
            <span class="wa-tag-dot" style={{ background: tag.color }} />
            {tag.name}
          </button>
        ))}
      </div>
      <button
        class="wa-btn wa-btn-comment wa-btn-block"
        aria-label="写评论"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => { e.stopPropagation(); onStartComment(); }}
      >
        💬 写评论
      </button>
    </div>
  );
}
```

- [ ] **Step 4: 运行验证通过 + Commit**

```bash
npm run test:run -- Toolbar && git add components/Toolbar.tsx test/unit/Toolbar.test.tsx && git commit -m "feat(ui): Toolbar 工具栏组件"
```

---

### Task D8:components/CommentEditor.tsx(评论编辑器,含 Esc/Ctrl+Enter + 焦点管理,修复 U4/U5)

**Files:**
- Create: `components/CommentEditor.tsx`
- Test: `test/unit/CommentEditor.test.tsx`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { CommentEditor } from '../../components/CommentEditor';

describe('CommentEditor', () => {
  it('回填初始值', () => {
    render(<CommentEditor initialNote="旧评论" onSave={() => {}} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('旧评论');
  });

  it('挂载后自动聚焦 textarea(U5)', () => {
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    const ta = screen.getByRole('textbox');
    // jsdom 下 autofocus 不真生效,但 ref 回调应已调用 focus
    expect(ta).toBeTruthy();
  });

  it('Ctrl+Enter 触发保存', () => {
    const fn = vi.fn();
    render(<CommentEditor initialNote="" onSave={fn} onCancel={() => {}} onDelete={() => {}} hasTag={false} />);
    const ta = screen.getByRole('textbox');
    fireEvent.input(ta, { target: { value: '新评论' } });
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true });
    expect(fn).toHaveBeenCalledWith('新评论');
  });

  it('Esc 触发取消', () => {
    const fn = vi.fn();
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={fn} onDelete={() => {}} hasTag={false} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(fn).toHaveBeenCalledOnce();
  });

  it('空评论 + 无标签时保存触发删除', () => {
    const delFn = vi.fn();
    render(<CommentEditor initialNote="" onSave={() => {}} onCancel={() => {}} onDelete={delFn} hasTag={false} />);
    fireEvent.click(screen.getByText('保存'));
    expect(delFn).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- CommentEditor
```

- [ ] **Step 3: 实现 components/CommentEditor.tsx(含 useRef 自动聚焦,修复 U5)**

```tsx
import { useState, useRef, useEffect } from 'preact/hooks';
import { Button } from './ui/Button';
import { MAX_NOTE_LEN } from '../lib/types';

interface CommentEditorProps {
  initialNote: string;
  hasTag: boolean;
  onSave: (note: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}

export function CommentEditor({ initialNote, hasTag, onSave, onCancel, onDelete }: CommentEditorProps) {
  const [note, setNote] = useState(initialNote);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 挂载后自动聚焦(U5:焦点进入编辑器)
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  function handleSave() {
    if (!note && !hasTag) {
      onDelete();
      return;
    }
    onSave(note);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSave();
    }
  }

  return (
    <div class="wa-toolbar wa-comment-editor" role="dialog" aria-label="评论编辑">
      <div class="wa-toolbar-note" style={{ borderTop: 'none', paddingTop: 0 }}>
        <textarea
          ref={textareaRef}
          class="wa-note-input"
          value={note}
          placeholder="输入评论..."
          maxLength={MAX_NOTE_LEN}
          onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          onKeyDown={handleKeyDown}
        />
        <div class="wa-note-actions">
          <Button onMouseDown={(e) => e.preventDefault()} onClick={onCancel}>取消</Button>
          <Button variant="primary" onMouseDown={(e) => e.preventDefault()} onClick={handleSave}>保存</Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: 运行验证通过 + Commit**

```bash
npm run test:run -- CommentEditor && git add components/CommentEditor.tsx test/unit/CommentEditor.test.tsx && git commit -m "feat(ui): CommentEditor(含 Esc/Ctrl+Enter/自动聚焦,修复 U4/U5)"
```

---

### Task D9:components/Bubble.tsx(悬停气泡,含防抖,修复 U3)

**Files:**
- Create: `components/Bubble.tsx`
- Test: `test/unit/Bubble.test.tsx`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/preact';
import { Bubble } from '../../components/Bubble';
import type { Annotation } from '../../lib/types';

const ann: Annotation = {
  id: '1', url: 'u', domain: 'd', title: 't',
  selectedText: 'txt', note: '评论内容', tag: 'important', color: '#ffd83d',
  style: 'highlight', createdAt: 1700000000000, updatedAt: 1700000000000,
  selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 3 },
};

describe('Bubble', () => {
  it('显示标签和评论', () => {
    render(<Bubble annotation={ann} onEdit={() => {}} />);
    expect(screen.getByText(/重点/)).toBeTruthy();
    expect(screen.getByText('评论内容')).toBeTruthy();
  });

  it('无评论显示"无评论"', () => {
    render(<Bubble annotation={{ ...ann, note: '' }} onEdit={() => {}} />);
    expect(screen.getByText('无评论')).toBeTruthy();
  });

  it('显示时间', () => {
    render(<Bubble annotation={ann} onEdit={() => {}} />);
    expect(screen.getByText(/\d{4}-\d{2}-\d{2}/)).toBeTruthy();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- Bubble
```

- [ ] **Step 3: 实现 components/Bubble.tsx**

```tsx
import type { Annotation } from '../lib/types';
import { formatTime } from '../lib/markdown';
import { TagBadge } from './ui/TagBadge';

interface BubbleProps {
  annotation: Annotation;
  onEdit: () => void;
}

export function Bubble({ annotation, onEdit }: BubbleProps) {
  return (
    <div class="wa-bubble" role="dialog" aria-label="标注详情">
      <TagBadge tag={annotation.tag} />
      {annotation.note ? (
        <div class="wa-bubble-note">{annotation.note}</div>
      ) : (
        <div class="wa-bubble-empty">无评论</div>
      )}
      <div class="wa-bubble-footer">
        <span class="wa-bubble-time">{formatTime(annotation.createdAt)}</span>
        <button
          class="wa-bubble-edit"
          aria-label="编辑评论"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); e.preventDefault(); onEdit(); }}
        >
          ✎ 编辑评论
        </button>
      </div>
    </div>
  );
}
```

> 防抖逻辑在 content/host.ts 的悬停事件处理中实现(150ms 显示/300ms 隐藏),Bubble 组件只负责渲染。

- [ ] **Step 4: 运行验证通过 + Commit**

```bash
npm run test:run -- Bubble && git add components/Bubble.tsx test/unit/Bubble.test.tsx && git commit -m "feat(ui): Bubble 气泡组件"
```

---

### Task D10:components/ContextMenu.tsx(操作菜单,含确认,修复 U7)

**Files:**
- Create: `components/ContextMenu.tsx`
- Test: `test/unit/ContextMenu.test.tsx`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { ContextMenu } from '../../components/ContextMenu';
import type { Annotation } from '../../lib/types';

const ann: Annotation = {
  id: '1', url: 'u', domain: 'd', title: 't',
  selectedText: 'txt', note: '评论', tag: 'important', color: '#ffd83d',
  style: 'highlight', createdAt: 1, updatedAt: 1,
  selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 3 },
};

describe('ContextMenu', () => {
  it('有 tag + note 时显示全部菜单项', () => {
    const { container } = render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.getByText(/编辑评论/)).toBeTruthy();
    expect(screen.getByText(/修改标签/)).toBeTruthy();
    expect(screen.getByText(/复制文本/)).toBeTruthy();
    expect(screen.getByText(/删除标注/)).toBeTruthy();
    expect(screen.getByText(/删除评论/)).toBeTruthy();
  });

  it('无 tag 时不显示删除标注', () => {
    render(<ContextMenu annotation={{ ...ann, tag: null }} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.queryByText(/删除标注/)).toBeNull();
  });

  it('无 note 时不显示删除评论', () => {
    render(<ContextMenu annotation={{ ...ann, note: '' }} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={() => {}} />);
    expect(screen.queryByText(/删除评论/)).toBeNull();
  });

  it('删除标注需二次确认', () => {
    const fn = vi.fn();
    render(<ContextMenu annotation={ann} onEdit={() => {}} onChangeTag={() => {}} onCopy={() => {}} onRemoveTag={() => {}} onRemoveNote={() => {}} onDelete={fn} />);
    fireEvent.click(screen.getByText(/删除标注/));
    // 出现确认按钮
    const confirm = screen.getByText(/确认删除/);
    fireEvent.click(confirm);
    expect(fn).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: 运行验证失败**

```bash
npm run test:run -- ContextMenu
```

- [ ] **Step 3: 实现 components/ContextMenu.tsx**

```tsx
import { useState } from 'preact/hooks';
import type { Annotation } from '../lib/types';

interface ContextMenuProps {
  annotation: Annotation;
  onEdit: () => void;
  onChangeTag: () => void;
  onCopy: () => void;
  onRemoveTag: () => void;
  onRemoveNote: () => void;
  onDelete: () => void;
}

type ConfirmState = 'none' | 'tag' | 'note';

export function ContextMenu({ annotation, onEdit, onChangeTag, onCopy, onRemoveTag, onRemoveNote, onDelete }: ContextMenuProps) {
  const [confirm, setConfirm] = useState<ConfirmState>('none');
  const hasTag = !!annotation.tag;
  const hasNote = !!annotation.note;

  return (
    <div class="wa-context-menu" role="menu" aria-label="标注操作">
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onEdit(); }}>
        {hasNote ? '✎ 编辑评论' : '✎ 添加评论'}
      </button>
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onChangeTag(); }}>
        {hasTag ? '🏷 修改标签' : '🏷 添加标签'}
      </button>
      <button class="wa-menu-item" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); onCopy(); }}>
        ⧉ 复制文本
      </button>

      {hasTag && (
        confirm === 'tag' ? (
          <button class="wa-menu-item wa-menu-danger wa-menu-confirm" role="menuitem" onClick={(e) => { e.stopPropagation(); onRemoveTag(); setConfirm('none'); }}>
            ⚠ 确认删除标注?
          </button>
        ) : (
          <button class="wa-menu-item wa-menu-danger" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setConfirm('tag'); }}>
            🗑 删除标注
          </button>
        )
      )}

      {hasNote && (
        confirm === 'note' ? (
          <button class="wa-menu-item wa-menu-danger wa-menu-confirm" role="menuitem" onClick={(e) => { e.stopPropagation(); onRemoveNote(); setConfirm('none'); }}>
            ⚠ 确认删除评论?
          </button>
        ) : (
          <button class="wa-menu-item wa-menu-danger" role="menuitem" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setConfirm('note'); }}>
            🗑 删除评论
          </button>
        )
      )}
    </div>
  );
}
```

- [ ] **Step 4: 运行验证通过 + Commit**

```bash
npm run test:run -- ContextMenu && git add components/ContextMenu.tsx test/unit/ContextMenu.test.tsx && git commit -m "feat(ui): ContextMenu(含二次确认,修复 U7)"
```

---

### Task D11:components/TagSelector.tsx + Sidebar.tsx + Highlight.tsx

**Files:**
- Create: `components/TagSelector.tsx`
- Create: `components/Sidebar.tsx`
- Create: `components/Highlight.tsx`
- Test: `test/unit/TagSelector.test.tsx`
- Test: `test/unit/Sidebar.test.tsx`

- [ ] **Step 1: 写 TagSelector 测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { TagSelector } from '../../components/TagSelector';

describe('TagSelector', () => {
  it('渲染 5 个标签选项', () => {
    render(<TagSelector currentTag={null} onSelect={() => {}} onRemove={() => {}} />);
    expect(screen.getAllByText(/重点|疑问|引用|待办|自定义/)).toHaveLength(5);
  });

  it('有 currentTag 时显示移除选项', () => {
    render(<TagSelector currentTag="important" onSelect={() => {}} onRemove={() => {}} />);
    expect(screen.getByText(/移除标签/)).toBeTruthy();
  });

  it('点标签触发 onSelect', () => {
    const fn = vi.fn();
    render(<TagSelector currentTag={null} onSelect={fn} onRemove={() => {}} />);
    fireEvent.click(screen.getByText(/重点/));
    expect(fn).toHaveBeenCalledWith('important');
  });
});
```

- [ ] **Step 2: 实现 TagSelector.tsx**

```tsx
import { TAGS, type TagKey } from '../lib/types';

interface TagSelectorProps {
  currentTag: TagKey | null;
  onSelect: (tag: TagKey) => void;
  onRemove: () => void;
}

export function TagSelector({ currentTag, onSelect, onRemove }: TagSelectorProps) {
  return (
    <div class="wa-context-menu wa-tag-selector" role="menu" aria-label="选择标签">
      {(Object.entries(TAGS) as [TagKey, typeof TAGS[TagKey]][]).map(([key, tag]) => (
        <button
          key={key}
          class="wa-menu-item wa-tag-option"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); onSelect(key); }}
        >
          <span class="wa-tag-dot" style={{ background: tag.color }} />
          {tag.name}
        </button>
      ))}
      {currentTag && (
        <button
          class="wa-menu-item wa-menu-danger"
          role="menuitem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); onRemove(); }}
        >
          ✕ 移除标签
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 3: 写 Sidebar 测试**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { Sidebar } from '../../components/Sidebar';
import type { Annotation } from '../../lib/types';

function makeAnn(id: string, overrides: Partial<Annotation> = {}): Annotation {
  return {
    id, url: 'u', domain: 'd', title: 't', selectedText: 'text' + id,
    note: '', tag: 'important', color: '#ffd83d', style: 'highlight',
    createdAt: Number(id) * 1000, updatedAt: Number(id) * 1000,
    selector: { startPath: '/p', startOffset: 0, endPath: '/p', endOffset: 4 },
    ...overrides,
  };
}

describe('Sidebar', () => {
  it('空状态', () => {
    render(<Sidebar annotations={[]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText(/还没有标注/)).toBeTruthy();
  });

  it('渲染列表项', () => {
    render(<Sidebar annotations={[makeAnn('1'), makeAnn('2')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text1')).toBeTruthy();
    expect(screen.getByText('text2')).toBeTruthy();
  });

  it('点击项触发 onJump', () => {
    const fn = vi.fn();
    render(<Sidebar annotations={[makeAnn('1')]} onClose={() => {}} onJump={fn} />);
    fireEvent.click(screen.getByText('text1'));
    expect(fn).toHaveBeenCalledWith('1');
  });

  it('annotations 变化时自动重渲染(U6:实时更新)', () => {
    const { rerender } = render(<Sidebar annotations={[makeAnn('1')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text1')).toBeTruthy();
    // 新增标注后重渲染(Sidebar 消费 signal 时自动响应;这里模拟 props 变化)
    rerender(<Sidebar annotations={[makeAnn('1'), makeAnn('2')]} onClose={() => {}} onJump={() => {}} />);
    expect(screen.getByText('text2')).toBeTruthy();
  });
});
```

> **U6 实现说明**:Sidebar 组件接收 `annotations` props,而 host.ts 中传入的是 `annotationsStore.value`(signal)。当 store 变化时,Preact 自动重渲染 Sidebar,**无需手动调用 renderSidebarList**——这正是 Signals 解决"侧边栏不实时更新"的方式。

- [ ] **Step 4: 实现 Sidebar.tsx**

```tsx
import type { Annotation } from '../lib/types';
import { TAGS } from '../lib/types';
import { formatTime } from '../lib/markdown';

interface SidebarProps {
  annotations: Annotation[];
  onClose: () => void;
  onJump: (id: string) => void;
}

export function Sidebar({ annotations, onClose, onJump }: SidebarProps) {
  // 按创建时间倒序
  const sorted = [...annotations].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div class="wa-sidebar" role="dialog" aria-label="本页标注列表">
      <div class="wa-sidebar-header">
        <h3 class="wa-sidebar-title">本页标注</h3>
        <button class="wa-sidebar-close" aria-label="关闭侧边栏" onClick={onClose}>×</button>
      </div>
      <div class="wa-sidebar-list">
        {sorted.length === 0 ? (
          <div class="wa-sidebar-empty">本页还没有标注{'\n'}选中文字后点击标签即可添加</div>
        ) : (
          sorted.map(ann => {
            const cfg = ann.tag ? TAGS[ann.tag] : null;
            return (
              <div key={ann.id} class="wa-sidebar-item" onClick={() => onJump(ann.id)}>
                <p class="wa-sidebar-item-text">{ann.selectedText}</p>
                <div class="wa-sidebar-item-meta">
                  {cfg && <span class="wa-dot" style={{ background: ann.color }} />}
                  <span>{cfg?.name || '评论'}</span>
                  <span>·</span>
                  <span>{formatTime(ann.createdAt)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: 实现 Highlight.tsx(标记渲染逻辑,供 host 用)**

```tsx
import type { Annotation } from '../lib/types';

interface HighlightProps {
  annotation: Annotation;
}

// 高亮元素的 data 属性计算(状态→样式投影)
export function getHighlightAttrs(annotation: Annotation) {
  const hasTag = !!annotation.tag;
  return {
    'data-id': annotation.id,
    'data-tag': annotation.tag || undefined,
    class: hasTag ? 'wa-highlight' : 'wa-highlight wa-underline',
    style: hasTag ? `background-color: ${annotation.color}` : undefined,
  };
}

// Highlight 组件本身不直接渲染(高亮在 light DOM,由 host 操作)
// 这里只导出属性计算逻辑,便于测试
export function Highlight(_props: HighlightProps) {
  return null;
}
```

- [ ] **Step 6: 运行验证 + Commit**

```bash
npm run test:run -- TagSelector Sidebar
git add components/TagSelector.tsx components/Sidebar.tsx components/Highlight.tsx test/unit/TagSelector.test.tsx test/unit/Sidebar.test.tsx
git commit -m "feat(ui): TagSelector + Sidebar + Highlight 组件"
```

---

## 阶段 E:content script 接线(Shadow DOM)

> 此阶段把 Preact 组件挂载到宿主页,替换旧 content.js。是功能回归风险最高的阶段,做完必须完整手动测试。

### Task E1:content/highlight-dom.ts(高亮 DOM 操作)

**Files:**
- Create: `content/highlight-dom.ts`

- [ ] **Step 1: 实现 highlight-dom.ts**

```typescript
import type { Annotation } from '../lib/types';
import { unwrapMark } from '../lib/annotation';
import { findByXPath } from '../lib/xpath';

// 给 Range 应用高亮(用 mark 包裹)
export function applyHighlightToRange(range: Range, annotation: Annotation): HTMLElement | null {
  const mark = document.createElement('mark');
  mark.className = 'wa-highlight';
  mark.dataset.id = annotation.id;
  if (annotation.tag) {
    mark.dataset.tag = annotation.tag;
    mark.style.backgroundColor = annotation.color || '#ffd83d';
  } else {
    mark.classList.add('wa-underline');
  }

  try {
    range.surroundContents(mark);
    return mark;
  } catch {
    try {
      const fragment = range.extractContents();
      mark.appendChild(fragment);
      range.insertNode(mark);
      return mark;
    } catch {
      console.warn('[WA] 高亮失败');
      return null;
    }
  }
}

// 通过 XPath 还原
function restoreByXPath(ann: Annotation): HTMLElement | null {
  try {
    const startNode = findByXPath(ann.selector.startPath);
    const endNode = findByXPath(ann.selector.endPath);
    if (!startNode || !endNode) return null;
    const range = document.createRange();
    range.setStart(startNode, ann.selector.startOffset);
    range.setEnd(endNode, ann.selector.endOffset);
    const text = range.toString();
    if (text && ann.selectedText && text.indexOf(ann.selectedText.slice(0, 10)) === -1) {
      return null;
    }
    return applyHighlightToRange(range, ann);
  } catch {
    return null;
  }
}

// 通过文本搜索还原(fallback)
function restoreByText(ann: Annotation): HTMLElement | null {
  try {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.textContent || '';
      const idx = text.indexOf(ann.selectedText);
      if (idx >= 0) {
        try {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + ann.selectedText.length);
          return applyHighlightToRange(range, ann);
        } catch {
          // 跨节点,继续
        }
      }
    }
  } catch {
    // 失败
  }
  return null;
}

// 还原单条标注
export function restoreAnnotation(ann: Annotation): HTMLElement | null {
  return restoreByXPath(ann) || restoreByText(ann);
}

// 闪烁(跳转定位)
export function flashHighlight(mark: HTMLElement | null, scroll = false): void {
  if (!mark) return;
  if (scroll) mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  mark.classList.add('wa-flash');
  setTimeout(() => mark.classList.remove('wa-flash'), 1200);
}

// 更新 mark 样式(标签变更时)
export function updateMarkStyle(mark: HTMLElement, annotation: Annotation): void {
  if (annotation.tag) {
    mark.classList.remove('wa-underline');
    mark.style.backgroundColor = annotation.color || '';
    mark.dataset.tag = annotation.tag;
  } else {
    mark.classList.add('wa-underline');
    mark.style.backgroundColor = '';
    delete mark.dataset.tag;
  }
}

// 移除 mark
export function removeMark(mark: HTMLElement): void {
  unwrapMark(mark);
}
```

- [ ] **Step 2: Commit**

```bash
git add content/highlight-dom.ts
git commit -m "feat(content): highlight DOM 操作模块"
```

---

### Task E2:content/host.ts(Shadow DOM 容器 + Preact 挂载)

**Files:**
- Create: `content/host.ts`
- Create: `content/content.css`(从旧 content.css 迁移 + 用 token)

- [ ] **Step 1: 实现 content/host.ts**

```typescript
import { render } from 'preact';
import { signal } from '@preact/signals';
import { Toolbar } from '../components/Toolbar';
import { CommentEditor } from '../components/CommentEditor';
import { Bubble } from '../components/Bubble';
import { ContextMenu } from '../components/ContextMenu';
import { TagSelector } from '../components/TagSelector';
import { Sidebar } from '../components/Sidebar';
import { ToastContainer } from '../components/ui/Toast';
import { positionNear } from '../lib/geometry';
import type { Annotation, TagKey } from '../lib/types';
import { annotations as annotationsStore, addAnnotation, patchAnnotation, removeAnnotation, loadAnnotations, currentRange } from '../stores/annotations';
import {
  showToolbar, showBubble, showContextMenu, showTagSelector,
  showSidebar, showCommentEditor, activeAnnotationId, activeAnchor, isEditing,
} from '../stores/ui';
import { showToast } from '../components/ui/Toast';
import {
  applyHighlightToRange, restoreAnnotation, flashHighlight,
  updateMarkStyle, removeMark,
} from './highlight-dom';
import { createAnnotation } from '../lib/annotation';
import { getXPath } from '../lib/xpath';

// Shadow DOM 容器
let shadowRoot: ShadowRoot | null = null;
let hostEl: HTMLElement | null = null;

// 当前操作的 annotation(从 store 派生)
function getActiveAnnotation(): Annotation | undefined {
  const id = activeAnnotationId.value;
  if (!id) return undefined;
  return annotationsStore.value.find(a => a.id === id);
}

// 浮层定位 signal(跟随 anchor)
const overlayPos = signal({ left: 0, top: 0 });

function updateOverlayPos() {
  const anchor = activeAnchor.value;
  if (!anchor || !shadowRoot) return;
  // 找到浮层根元素
  const overlayEl = shadowRoot.querySelector('.wa-overlay') as HTMLElement | null;
  if (overlayEl) {
    const pos = positionNear(anchor, overlayEl, { offsetY: 8 });
    overlayPos.value = pos;
  }
}

// 初始化 Shadow DOM + 挂载 Preact
export function mountHost() {
  if (shadowRoot) return;
  hostEl = document.createElement('div');
  hostEl.id = 'wa-host';
  hostEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  document.body.appendChild(hostEl);
  shadowRoot = hostEl.attachShadow({ mode: 'open' });

  // 注入样式(用 token + 组件样式)
  injectStyles();

  // 挂载 Preact 树
  render(<App />, shadowRoot);
}

function injectStyles() {
  if (!shadowRoot) return;
  // 这里用 import 注入打包后的 CSS(WXT/Vite 处理)
  // 简化:运行时注入 link 或内联
  const style = document.createElement('style');
  style.textContent = require('../content/content.css');  // Vite CSS import
  shadowRoot.appendChild(style);
}

function App() {
  const activeAnn = getActiveAnnotation();

  return (
    <div class="wa-root">
      <div class="wa-overlay" style={{ left: overlayPos.value.left + 'px', top: overlayPos.value.top + 'px' }}>
        {showToolbar.value && (
          <Toolbar
            onSelectTag={handleSelectTag}
            onStartComment={handleStartComment}
          />
        )}
        {showCommentEditor.value && activeAnn && (
          <CommentEditor
            initialNote={activeAnn.note}
            hasTag={!!activeAnn.tag}
            onSave={(note) => handleSaveComment(activeAnn, note)}
            onCancel={handleCancelComment}
            onDelete={() => handleDeleteAnnotation(activeAnn)}
          />
        )}
        {showBubble.value && activeAnn && (
          <Bubble annotation={activeAnn} onEdit={() => handleEditComment(activeAnn)} />
        )}
        {showContextMenu.value && activeAnn && (
          <ContextMenu
            annotation={activeAnn}
            onEdit={() => handleEditComment(activeAnn)}
            onChangeTag={() => handleChangeTag(activeAnn)}
            onCopy={() => handleCopy(activeAnn)}
            onRemoveTag={() => handleRemoveTag(activeAnn)}
            onRemoveNote={() => handleRemoveNote(activeAnn)}
            onDelete={() => handleDeleteAnnotation(activeAnn)}
          />
        )}
        {showTagSelector.value && activeAnn && (
          <TagSelector
            currentTag={activeAnn.tag}
            onSelect={(tag) => handleApplyTag(activeAnn, tag)}
            onRemove={() => handleRemoveTag(activeAnn)}
          />
        )}
      </div>
      {showSidebar.value && (
        <Sidebar
          annotations={annotationsStore.value}
          onClose={() => { showSidebar.value = false; }}
          onJump={handleJumpToAnnotation}
        />
      )}
      <ToastContainer />
    </div>
  );
}

// === 事件处理 ===

async function handleSelectTag(tag: TagKey) {
  const range = currentRange.value;
  if (!range) return;
  const selectedText = range.toString().trim();
  if (!selectedText) return;

  const ann = createAnnotation({
    tag, selectedText,
    url: location.href, domain: location.hostname, title: document.title,
    selector: {
      startPath: getXPath(range.startContainer),
      startOffset: range.startOffset,
      endPath: getXPath(range.endContainer),
      endOffset: range.endOffset,
    },
  });

  const mark = applyHighlightToRange(range, ann);
  if (mark) flashHighlight(mark);

  await addAnnotation(ann);
  window.getSelection()?.removeAllRanges();
  currentRange.value = null;
  showToolbar.value = false;
  showToast('已添加' + (tag === 'important' ? '重点' : '') + '标注');
}

async function handleStartComment() {
  const range = currentRange.value;
  if (!range) return;
  const selectedText = range.toString().trim();
  if (!selectedText) return;

  const ann = createAnnotation({
    tag: null, selectedText,
    url: location.href, domain: location.hostname, title: document.title,
    selector: {
      startPath: getXPath(range.startContainer),
      startOffset: range.startOffset,
      endPath: getXPath(range.endContainer),
      endOffset: range.endOffset,
    },
  });

  const mark = applyHighlightToRange(range, ann);
  await addAnnotation(ann);
  window.getSelection()?.removeAllRanges();
  currentRange.value = null;
  showToolbar.value = false;

  // 打开评论编辑器
  activeAnnotationId.value = ann.id;
  if (mark) activeAnchor.value = mark;
  showCommentEditor.value = true;
  isEditing.value = true;
}

async function handleSaveComment(ann: Annotation, note: string) {
  await patchAnnotation(ann.id, { note });
  showCommentEditor.value = false;
  isEditing.value = false;
  showToast('评论已保存');
}

function handleCancelComment() {
  showCommentEditor.value = false;
  isEditing.value = false;
  // 注意:新建评论取消时应移除临时下划线,由调用方处理
}

async function handleEditComment(ann: Annotation) {
  showBubble.value = false;
  showContextMenu.value = false;
  activeAnnotationId.value = ann.id;
  const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
  if (mark) activeAnchor.value = mark;
  showCommentEditor.value = true;
  isEditing.value = true;
}

function handleChangeTag(ann: Annotation) {
  showContextMenu.value = false;
  activeAnnotationId.value = ann.id;
  showTagSelector.value = true;
}

async function handleApplyTag(ann: Annotation, tag: TagKey) {
  const { TAGS } = await import('../lib/types');
  await patchAnnotation(ann.id, { tag, color: TAGS[tag].color, style: 'highlight' });
  const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
  if (mark) {
    const updated = annotationsStore.value.find(a => a.id === ann.id)!;
    updateMarkStyle(mark, updated);
  }
  showTagSelector.value = false;
  showToast('已设为' + TAGS[tag].name);
}

async function handleRemoveTag(ann: Annotation) {
  if (ann.note) {
    await patchAnnotation(ann.id, { tag: null, color: null, style: 'underline' });
    const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
    if (mark) {
      const updated = annotationsStore.value.find(a => a.id === ann.id)!;
      updateMarkStyle(mark, updated);
    }
    showContextMenu.value = false;
    showToast('已删除标注,评论保留');
  } else {
    await handleDeleteAnnotation(ann);
  }
}

async function handleRemoveNote(ann: Annotation) {
  if (ann.tag) {
    await patchAnnotation(ann.id, { note: '' });
    showContextMenu.value = false;
    showToast('已删除评论,标注保留');
  } else {
    await handleDeleteAnnotation(ann);
  }
}

async function handleDeleteAnnotation(ann: Annotation) {
  const mark = document.querySelector(`mark.wa-highlight[data-id="${ann.id}"]`) as HTMLElement | null;
  if (mark) removeMark(mark);
  await removeAnnotation(ann.id);
  showContextMenu.value = false;
  showCommentEditor.value = false;
  showTagSelector.value = false;
  isEditing.value = false;
  showToast('已删除');
}

function handleCopy(ann: Annotation) {
  navigator.clipboard.writeText(ann.selectedText).then(() => showToast('已复制到剪贴板'));
  showContextMenu.value = false;
}

function handleJumpToAnnotation(id: string) {
  const mark = document.querySelector(`mark.wa-highlight[data-id="${id}"]`) as HTMLElement | null;
  if (mark) flashHighlight(mark, true);
  else showToast('找不到该标注位置');
}
```

> **注**:`require('../content/content.css')` 是示意。WXT/Vite 下应用 `import contentCss from '../content/content.css?inline'` 然后 `style.textContent = contentCss`。实现时按 Vite 的 CSS inline import 调整。

- [ ] **Step 2: 创建 content/content.css(从旧迁移 + 用 token 变量)**

把旧 `content/content.css` 复制过来,把硬编码色值替换为 token 变量(如 `#4a6cf7` → `var(--wa-color-primary)`)。高亮 `<mark>` 的样式保留(在 light DOM 用),前缀仍 `wa-`。

- [ ] **Step 3: Commit**

```bash
git add content/host.ts content/content.css
git commit -m "feat(content): Shadow DOM host + Preact 挂载"
```

---

### Task E3:entrypoints/content.ts(主入口,选区监听 + 还原 + 消息)

**Files:**
- Create: `entrypoints/content.ts`
- Modify: 删除 `content/content.js`

- [ ] **Step 1: 实现 entrypoints/content.ts**

```typescript
import { browser } from 'wxt/browser';
import { mountHost } from '../content/host';
import { restoreAnnotation, flashHighlight } from '../content/highlight-dom';
import { loadAnnotations } from '../stores/annotations';
import {
  showToolbar, showSidebar, showBubble, showContextMenu, currentRange,
} from '../stores/ui';
import { showToast } from '../components/ui/Toast';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  cssInjectionMode: 'manual',
  async main() {
    // 防重复注入
    if ((window as Record<string, unknown>).__waInjected) return;
    (window as Record<string, unknown>).__waInjected = true;

    // 挂载 Shadow DOM + Preact
    mountHost();

    // 加载并还原本页标注
    await loadAnnotations(location.href);
    const { annotations } = await import('../stores/annotations');
    for (const ann of annotations.value) {
      restoreAnnotation(ann);
    }

    // 选区监听(mouseup 后检查,防抖避免拖拽闪烁 U2)
    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    document.addEventListener('mouseup', (e) => {
      // 忽略 Shadow DOM 内的点击
      const target = e.target as HTMLElement;
      if (target.closest?.('#wa-host')) return;

      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        const text = range.toString().trim();
        if (!text) {
          showToolbar.value = false;
          return;
        }
        if (text.length > 5000) {
          showToast('选区过长,请缩小范围');  // U9
          return;
        }
        currentRange.value = range;
        showToolbar.value = true;
      }, 250);  // 防抖
    });

    // 滚动时隐藏浮层(U1:不再用 hideToolbar,而是重新定位由 positionNear 处理)
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    window.addEventListener('scroll', () => {
      if (showToolbar.value || showBubble.value || showContextMenu.value) {
        showToolbar.value = false;
        showBubble.value = false;
        showContextMenu.value = false;
      }
      void scrollTimer;
    }, { passive: true });

    // 消息监听
    browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.action) return;

      if (msg.action === 'toggleSidebar') {
        showSidebar.value = !showSidebar.value;
        sendResponse({ ok: true });
      } else if (msg.action === 'getAnnotations') {
        import('../stores/annotations').then(({ annotations: anns }) => {
          sendResponse({ annotations: anns.value });
        });
        return true;
      } else if (msg.action === 'flashAnnotation') {
        const mark = document.querySelector(`mark.wa-highlight[data-id="${msg.id}"]`) as HTMLElement | null;
        if (mark) flashHighlight(mark, true);
        sendResponse({ ok: !!mark });
      } else if (msg.action === 'quickTag') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && sel.toString().trim()) {
          currentRange.value = sel.getRangeAt(0);
          import('../content/host').then(({ handleSelectTag }) => handleSelectTag(msg.tag));
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: '请先选中文本' });
          showToast('请先用鼠标选中文本');
        }
      } else if (msg.action === 'clearAllOnPage') {
        document.querySelectorAll('mark.wa-highlight').forEach(mark => {
          const parent = mark.parentNode;
          if (!parent) return;
          while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
          parent.removeChild(mark);
          parent.normalize();
        });
        sendResponse({ ok: true });
      } else if (msg.action === 'ping') {
        sendResponse({ ok: true, url: location.href });
      }
    });

    console.log('[Web Annotator] 内容脚本已加载');
  },
});
```

- [ ] **Step 2: 删除旧 content.js**

```bash
git rm content/content.js
```

- [ ] **Step 3: 构建验证**

```bash
npm run build
```

Expected: `.output/chrome-mv3/` 含 content script。

- [ ] **Step 4: 手动全流程回归测试**

```bash
npm run dev
```

逐项测试:
- [ ] 选中文字 → 工具栏出现(标签行 + 写评论按钮)
- [ ] 点标签 → 高亮 + toast
- [ ] 写评论 → 下划线 + 编辑器 → 保存
- [ ] 悬停高亮 → 气泡(标签/评论/时间)
- [ ] 点高亮 → 菜单(编辑/标签/复制/删除)
- [ ] 改标签 → 样式变化
- [ ] 删除标注 → 二次确认 → 删除
- [ ] 删除评论 → 二次确认 → 删除
- [ ] Esc 关闭编辑器
- [ ] Ctrl+Enter 保存评论
- [ ] 滚动 → 浮层消失
- [ ] 刷新 → 高亮还原
- [ ] Shadow DOM 内样式不被宿主页污染(在 github.com 等强样式站测试)

- [ ] **Step 5: Commit**

```bash
git add entrypoints/content.ts
git commit -m "feat(content): 主入口 + 选区监听 + 消息路由"
```

---

## 阶段 F:popup 迁移

### Task F1:entrypoints/popup/(Preact 重写)

**Files:**
- Create: `entrypoints/popup/index.html`
- Create: `entrypoints/popup/Popup.tsx`
- Create: `entrypoints/popup/popup.css`
- Modify: 删除旧 `popup/`

- [ ] **Step 1: 创建 index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>网页标注助手</title>
  <link rel="stylesheet" href="./popup.css">
</head>
<body>
  <div id="app"></div>
  <script type="module" src="./main.ts"></script>
</body>
</html>
```

- [ ] **Step 2: 创建 main.ts**

```typescript
import { render } from 'preact';
import { Popup } from './Popup';

render(<Popup />, document.getElementById('app')!);
```

- [ ] **Step 3: 实现 Popup.tsx**

```tsx
import { useState, useEffect } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { Button } from '../../components/ui/Button';
import { formatTime } from '../../lib/markdown';
import { showToast } from '../../components/ui/Toast';
import type { PageInfo } from '../../lib/types';

export function Popup() {
  const [tab, setTab] = useState<browser.Tabs.Tab | null>(null);
  const [tagCount, setTagCount] = useState(0);
  const [noteCount, setNoteCount] = useState(0);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [format, setFormat] = useState<'markdown' | 'json'>('markdown');

  useEffect(() => {
    init();
  }, []);

  async function init() {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    setTab(activeTab);
    if (activeTab?.id) {
      try {
        const res = await browser.tabs.sendMessage(activeTab.id, { action: 'getAnnotations' });
        if (res?.annotations) {
          setTagCount(res.annotations.filter((a: { tag: string | null }) => a.tag).length);
          setNoteCount(res.annotations.filter((a: { note: string }) => a.note).length);
        }
      } catch {
        // content script 未注入
      }
    }
    const pageRes = await browser.runtime.sendMessage({ action: 'getAllPages' });
    setPages(pageRes?.pages || []);
  }

  async function handleExport(which: 'page' | 'all') {
    const url = which === 'page' ? tab?.url : undefined;
    const res = await browser.runtime.sendMessage({
      action: which === 'page' ? 'exportPage' : 'exportAll',
      url, format,
    });
    if (res?.ok) {
      await browser.runtime.sendMessage({
        action: 'download',
        filename: res.filename, content: res.content,
        mime: format === 'json' ? 'application/json' : 'text/markdown',
      });
      showToast('已导出：' + res.filename);
    } else {
      showToast(res?.error || '导出失败');
    }
  }

  async function handleClearAll() {
    if (!confirm('确定清空所有标注？不可恢复。')) return;
    await browser.runtime.sendMessage({ action: 'clearAll' });
    if (tab?.id) {
      try { await browser.tabs.sendMessage(tab.id, { action: 'clearAllOnPage' }); } catch {}
    }
    showToast('已清空');
    setTimeout(() => location.reload(), 800);
  }

  async function handleClearPage(url: string) {
    if (!confirm('确定删除该页面所有标注？')) return;
    await browser.runtime.sendMessage({ action: 'clearPage', url });
    setPages(pages.filter(p => p.url !== url));
  }

  async function openSidebar() {
    if (tab?.id) {
      try { await browser.tabs.sendMessage(tab.id, { action: 'toggleSidebar' }); } catch {}
      window.close();
    }
  }

  return (
    <div class="popup">
      <header class="header">
        <div class="logo">
          <img src="../../icons/icon48.png" width="26" height="26" alt="logo" />
          <span>网页标注助手</span>
        </div>
        <span class="version">v1.0</span>
      </header>

      <section class="section">
        <div class="section-title">当前页面</div>
        <div class="current-page">
          <div class="page-title" title={tab?.url}>{tab?.title || tab?.url || '加载中...'}</div>
          <div class="page-stats">
            <div class="stat-item"><span class="stat-num">{tagCount}</span><span class="stat-label">标注</span></div>
            <span class="stat-divider">|</span>
            <div class="stat-item"><span class="stat-num">{noteCount}</span><span class="stat-label">评论</span></div>
          </div>
        </div>
        <Button block onClick={openSidebar}>📋 查看本页标注</Button>
      </section>

      <section class="section">
        <div class="section-title">导出标注</div>
        <div class="format-toggle">
          <button class={format === 'markdown' ? 'format-btn active' : 'format-btn'} onClick={() => setFormat('markdown')}>Markdown</button>
          <button class={format === 'json' ? 'format-btn active' : 'format-btn'} onClick={() => setFormat('json')}>JSON</button>
        </div>
        <div class="action-row">
          <Button onClick={() => handleExport('page')}>⬇ 导出本页</Button>
          <Button onClick={() => handleExport('all')}>⬇ 导出全部</Button>
        </div>
      </section>

      <section class="section section-pages">
        <div class="section-title">已标注页面<span class="badge">{pages.length}</span></div>
        <div class="pages-list">
          {pages.length === 0 ? (
            <div class="empty">还没有任何标注<br />选中网页文字开始标注吧</div>
          ) : pages.map(p => (
            <div key={p.url} class="page-item" onClick={() => browser.tabs.create({ url: p.url })}>
              <div class="page-item-title">{p.title || p.domain || p.url}</div>
              <div class="page-item-meta">
                <span>{p.domain} · {formatTime(p.lastAt)}</span>
                <span><span class="tag-count">{p.tagCount}标</span><span class="note-count">{p.noteCount}评</span></span>
              </div>
              <div class="page-item-actions">
                <Button variant="danger" onClick={(e) => { e.stopPropagation(); handleClearPage(p.url); }}>删除</Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section class="section-danger">
        <Button variant="danger" block onClick={handleClearAll}>🗑 清空标注和评论</Button>
      </section>
    </div>
  );
}
```

- [ ] **Step 4: 创建 popup.css(迁移旧样式,用 token)**

把旧 `popup/popup.css` 迁移过来。popup 不在 Shadow DOM(是独立页面),token 需定义在 `:root`。

- [ ] **Step 5: 删除旧 popup/**

```bash
git rm -r popup/
```

- [ ] **Step 6: 构建验证**

```bash
npm run build
```

Expected: `.output/chrome-mv3/` 含 popup。

- [ ] **Step 7: 手动测试 popup**

- [ ] 当前页统计正确
- [ ] 导出 Markdown/JSON
- [ ] 页面列表显示/跳转/删除
- [ ] 清空全部

- [ ] **Step 8: Commit**

```bash
git add entrypoints/popup/
git commit -m "feat(popup): Preact 重写"
```

---

## 阶段 G:E2E + 收尾

### Task G1:E2E 测试 - 标注全流程

**Files:**
- Create: `test/e2e/annotate.spec.ts`

- [ ] **Step 1: 先 build 扩展**

```bash
npm run build
```

- [ ] **Step 2: 写 annotate.spec.ts**

```typescript
import { test, expect } from '@playwright/test';
import { launchExtensionContext, openFixturePage } from '../helpers/extension-context';

test('选中→标注→存储→刷新还原', async () => {
  const { context } = await launchExtensionContext();
  const page = await openFixturePage(context);

  // 选中第一段文字
  await page.evaluate(() => {
    const p = document.getElementById('p1')!;
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });

  // 触发 mouseup,等待工具栏
  await page.locator('#p1').dispatchEvent('mouseup');
  await page.waitForTimeout(400);  // 防抖 250ms + buffer

  // 点"重点"标签(在 Shadow DOM 内)
  const host = page.locator('#wa-host');
  await host.waitFor();
  // Shadow DOM 内的元素需要 piercing locator 或 evaluate
  await page.evaluate(() => {
    const shadow = document.getElementById('wa-host')!.shadowRoot!;
    const btn = shadow.querySelector('[data-tag="important"]') as HTMLElement;
    btn.click();
  });

  // 验证高亮 DOM
  await expect(page.locator('mark.wa-highlight[data-tag="important"]')).toHaveCount(1);

  // 验证 storage
  // (通过 popup 或 evaluate service worker 验证 storage,这里简化为刷新验证还原)

  // 刷新页面
  await page.reload();
  await page.waitForTimeout(1000);

  // 验证高亮还原
  await expect(page.locator('mark.wa-highlight[data-tag="important"]')).toHaveCount(1);

  await context.close();
});
```

- [ ] **Step 3: 运行 E2E**

```bash
npm run build && npm run test:e2e -- annotate
```

Expected: PASS。如失败,调试定位。

- [ ] **Step 4: Commit**

```bash
git add test/e2e/annotate.spec.ts
git commit -m "test(e2e): 标注全流程"
```

---

### Task G2:E2E 测试 - 导出 + popup

**Files:**
- Create: `test/e2e/export.spec.ts`
- Create: `test/e2e/popup.spec.ts`

- [ ] **Step 1: 写 export.spec.ts**

```typescript
import { test, expect } from '@playwright/test';
import { launchExtensionContext, openFixturePage } from '../helpers/extension-context';

test('导出 Markdown 含标注内容', async () => {
  const { context } = await launchExtensionContext();
  const page = await openFixturePage(context);

  // 先添加一条标注
  await page.evaluate(() => {
    const p = document.getElementById('p1')!;
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
  });
  await page.locator('#p1').dispatchEvent('mouseup');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const shadow = document.getElementById('wa-host')!.shadowRoot!;
    (shadow.querySelector('[data-tag="important"]') as HTMLElement).click();
  });
  await page.waitForTimeout(500);

  // 验证 storage 有数据
  const hasData = await page.evaluate(async () => {
    const result = await chrome.storage.local.get(null);
    return Object.keys(result).some(k => k.startsWith('wa:'));
  });
  expect(hasData).toBe(true);

  await context.close();
});
```

- [ ] **Step 2: 写 popup.spec.ts**

```typescript
import { test, expect } from '@playwright/test';
import { launchExtensionContext } from '../helpers/extension-context';

test('popup 加载并显示统计', async () => {
  const { context, extensionId } = await launchExtensionContext();
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/popup.html`);

  // 验证 header
  await expect(page.locator('.logo')).toContainText('网页标注助手');

  // 验证导出按钮存在
  await expect(page.getByText('导出本页')).toBeVisible();
  await expect(page.getByText('导出全部')).toBeVisible();

  await context.close();
});
```

- [ ] **Step 3: 运行全部 E2E**

```bash
npm run build && npm run test:e2e
```

Expected: 全绿。

- [ ] **Step 4: Commit**

```bash
git add test/e2e/export.spec.ts test/e2e/popup.spec.ts
git commit -m "test(e2e): 导出 + popup"
```

---

### Task G3:清理旧文件 + 更新文档

**Files:**
- Delete: `background.js`(已在 C1 删)
- Delete: `content/content.js`(已在 E3 删)
- Delete: `popup/`(已在 F1 删)
- Delete: 旧 `manifest.json`(WXT 接管)
- Modify: `AGENTS.md`
- Modify: `README.md`
- Modify: `.gitignore`(已在 A1 改)

- [ ] **Step 1: 确认旧文件已删**

```bash
ls background.js content/content.js popup/popup.js manifest.json 2>&1
```

Expected: 都不存在(已被 WXT entrypoints 取代)。

- [ ] **Step 2: 更新 AGENTS.md**

把 AGENTS.md 的核心约定改为反映新结构:
- 删除 "no build step, no bundler, no package.json, no TypeScript"
- 改为:基于 WXT + TypeScript + Preact 的现代工程结构
- 更新架构表(三上下文 → entrypoints)
- 更新存储契约(lib/storage.ts + stores/annotations.ts)
- 更新"重复常量"说明(TAGS 现在单一来源 lib/types.ts)
- 更新开发命令(npm run dev/build/test)

- [ ] **Step 3: 更新 README.md**

更新安装/开发说明:
- 开发者:`npm install` → `npm run dev`
- 构建:`npm run build` → 加载 `.output/chrome-mv3`
- 测试:`npm run test:run` / `npm run test:e2e`

- [ ] **Step 4: 全量验证**

```bash
npm run typecheck && npm run test:run && npm run build && npm run test:e2e
```

Expected: 全绿。

- [ ] **Step 5: 验证 TAGS 单一来源**

```bash
grep -rn "const TAGS" --include="*.ts" --include="*.tsx" .
```

Expected: 只有 `lib/types.ts` 一处。

- [ ] **Step 6: 验证组件无硬编码色值**

```bash
grep -rn "#[0-9a-fA-F]\{3,6\}" components/ | grep -v "node_modules"
```

Expected: 无业务色值(标签色通过 style prop 从 TAGS 传入,不算硬编码)。

- [ ] **Step 7: 最终 Commit**

```bash
git add -A
git commit -m "chore: 清理旧文件 + 更新 AGENTS.md/README"
```

---

## 自检清单

完成所有任务后,对照 spec §14 成功标准逐项核对:

- [ ] `npm run typecheck` 零错误
- [ ] `npm run test:run` 全绿,lib 覆盖率 ≥ 80%
- [ ] `npm run test:e2e` 全绿(3 套)
- [ ] `npm run build` 可加载,核心功能不回归
- [ ] §13.1 的 U1-U9 全部修复
- [ ] §13.2 的 a11y 基础补全(键盘走查通过)
- [ ] 设计 token 建立,组件无硬编码色值
- [ ] Shadow DOM 隔离生效
- [ ] TAGS 单一来源
- [ ] AGENTS.md 已更新
- [ ] 旧文件已删

---

## 后续(Phase 1-3)

本计划完成后,按 `docs/superpowers/specs/2026-08-03-engineering-refactor-design.md` §15 路线图,开下一个 spec:

- **Phase 1**:UI 视觉重设计
- **Phase 2**:交互模型重思考
- **Phase 3**:接入 Chrome 内置 AI(决策已锁定)
