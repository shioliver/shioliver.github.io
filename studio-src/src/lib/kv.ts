/* 浏览器本地键值存储：优先 IndexedDB，不可用时（隐私模式、预览框）退回内存 */
const mem = new Map<string, unknown>();
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('chuancun-ar-studio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) {
        rej(e);
      }
    });
  }
  return dbp;
}

export const kv = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const db = await open();
      return await new Promise<T | null>((res) => {
        const q = db.transaction('kv').objectStore('kv').get(key);
        q.onsuccess = () => res((q.result as T) ?? null);
        q.onerror = () => res(null);
      });
    } catch {
      return (mem.get(key) as T) ?? null;
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    try {
      const db = await open();
      await new Promise<void>((res, rej) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    } catch {
      mem.set(key, value);
    }
  },
  async del(key: string): Promise<void> {
    mem.delete(key);
    try {
      const db = await open();
      await new Promise<void>((res) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(key);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      });
    } catch {
      /* ignore */
    }
  },
  async clear(prefix: string): Promise<void> {
    [...mem.keys()].filter((k) => k.startsWith(prefix)).forEach((k) => mem.delete(k));
    try {
      const db = await open();
      const keys = await new Promise<IDBValidKey[]>((res) => {
        const q = db.transaction('kv').objectStore('kv').getAllKeys();
        q.onsuccess = () => res(q.result);
        q.onerror = () => res([]);
      });
      await Promise.all(keys.filter((k) => String(k).startsWith(prefix)).map((k) => kv.del(String(k))));
    } catch {
      /* ignore */
    }
  },
};
