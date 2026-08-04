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
