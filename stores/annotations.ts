import { signal } from '@preact/signals';
import type { Annotation } from '../lib/types';
import {
  getAnnotations, saveAnnotation,
  updateAnnotation, deleteAnnotation, setAnnotations,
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
    void updateAnnotation(a.url, id, patch);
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

// 清空所有(测试 + clearAll 场景)
export async function clearAllAnnotations(): Promise<void> {
  annotations.value = [];
}

// 重置(测试用)
export function __resetAnnotationsStore(): void {
  annotations.value = [];
  currentRange.value = null;
}
