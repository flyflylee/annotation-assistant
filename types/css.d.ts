// `?inline` query 以字符串形式返回 CSS 源码(用于注入 Shadow DOM)
// Vite 文档:https://vite.dev/guide/assets.html#explicit-url-imports
declare module '*.css?inline' {
  const css: string;
  export default css;
}

declare module '*.scss?inline' {
  const css: string;
  export default css;
}

declare module '*.sass?inline' {
  const css: string;
  export default css;
}

declare module '*.less?inline' {
  const css: string;
  export default css;
}
