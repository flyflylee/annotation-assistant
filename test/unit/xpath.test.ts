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
