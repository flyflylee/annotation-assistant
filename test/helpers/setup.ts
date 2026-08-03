import { afterEach, beforeAll } from 'vitest';
import { chromeMock, __resetChromeMockStorage } from './chrome-mock';

// 注入全局 chrome
beforeAll(() => {
  (globalThis as Record<string, unknown>).chrome = chromeMock;
});

afterEach(() => {
  __resetChromeMockStorage();
});
