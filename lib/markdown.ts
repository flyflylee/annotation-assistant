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
