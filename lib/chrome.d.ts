// lib/ 纯逻辑模块使用的 chrome.storage.local 类型声明。
// 仅声明 lib/ 实际依赖的存储子集;完整类型见 @types/chrome(扩展入口使用)。
// 测试环境由 test/helpers/chrome-mock.ts 注入符合此契约的实现。

interface ChromeStorageLocal {
  get<T = Record<string, unknown>>(
    keys?: string | string[] | null
  ): Promise<T>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys?: string | string[]): Promise<void>;
}

interface Chrome {
  storage: { local: ChromeStorageLocal };
}

declare const chrome: Chrome;
