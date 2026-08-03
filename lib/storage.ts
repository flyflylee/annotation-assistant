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
