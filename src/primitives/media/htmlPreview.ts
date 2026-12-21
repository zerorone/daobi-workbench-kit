// 脚本在独立的沙箱页面里执行，不能依赖宿主的模块或打包辅助函数。
const storageBootstrap = `<script>
(() => {
  function createStorage() {
    const entries = new Map();
    const api = Object.create(null);
    Object.defineProperties(api, {
      length: { configurable: true, get: () => entries.size },
      key: { configurable: true, value: (index) => Array.from(entries.keys())[Number(index) >>> 0] ?? null },
      getItem: { configurable: true, value: (key) => entries.get(String(key)) ?? null },
      setItem: { configurable: true, value: (key, value) => { entries.set(String(key), String(value)); } },
      removeItem: { configurable: true, value: (key) => { entries.delete(String(key)); } },
      clear: { configurable: true, value: () => { entries.clear(); } },
      [Symbol.toStringTag]: { configurable: true, value: 'Storage' },
    });
    return new Proxy(api, {
      get(target, key) {
        return Reflect.has(target, key) ? Reflect.get(target, key) : entries.get(key);
      },
      set(target, key, value) {
        if (typeof key === 'string') entries.set(key, String(value));
        return true;
      },
      deleteProperty(target, key) {
        entries.delete(key);
        return true;
      },
      has(target, key) {
        return Reflect.has(target, key) || entries.has(key);
      },
      ownKeys() {
        return Array.from(entries.keys());
      },
      getOwnPropertyDescriptor(target, key) {
        return Reflect.getOwnPropertyDescriptor(target, key) || (entries.has(key)
          ? { configurable: true, enumerable: true, writable: true, value: entries.get(key) }
          : undefined);
      },
    });
  }
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      // 存储可用时保留原生实现，沙箱禁止访问时为每个页面分别创建临时存储。
      void window[name].length;
    } catch {
      const storage = createStorage();
      Object.defineProperty(window, name, { configurable: true, enumerable: true, get: () => storage });
    }
  }
})();
</script>`

export function buildHtmlPreview(html: string): string {
  // 只分析文档开头，避免在注释或脚本中的伪标签处插入，也保留文档类型声明。
  const trivia = String.raw`(?:\s|<!--[\s\S]*?-->)*`
  const attributes = String.raw`(?:[^<>"']|"[^"]*"|'[^']*')*`
  const prefix = new RegExp(
    `^${trivia}(?:<!doctype\\b${attributes}>${trivia})?(?:<html\\b${attributes}>${trivia})?(?:<head\\b${attributes}>)?`,
    'i',
  ).exec(html)?.[0] ?? ''
  return prefix + storageBootstrap + html.slice(prefix.length)
}
