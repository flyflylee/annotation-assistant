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
  let count = 0;
  let sibling = element.previousElementSibling;
  while (sibling) {
    if (sibling.tagName === element.tagName) { index++; count++; }
    sibling = sibling.previousElementSibling;
  }
  sibling = element.nextElementSibling;
  while (sibling) {
    if (sibling.tagName === element.tagName) count++;
    sibling = sibling.nextElementSibling;
  }
  const parentPath = getXPath(element.parentNode as Node);
  const seg = parentPath + '/' + element.tagName.toLowerCase();
  // 仅当存在多个同标签兄弟时才追加 [index](XPath 简写约定)
  return count > 0 ? seg + '[' + index + ']' : seg;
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
