import type { Post } from './data'

// Everything stays in this browser: posts as one record, own pictures as blobs
let db: Promise<IDBDatabase> | null = null
const open = () =>
  (db ??= new Promise((ok, no) => {
    const r = indexedDB.open('elazig-panel', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv')
      r.result.createObjectStore('img')
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  }))
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open()
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode)
    const r = f(t.objectStore(store))
    t.oncomplete = () => ok(r.result)
    t.onerror = t.onabort = () => no(t.error)
  })
}
export const loadPosts = () => run<Post[] | undefined>('kv', 'readonly', (s) => s.get('posts'))
export const savePosts = (p: Post[]) => run('kv', 'readwrite', (s) => s.put(p, 'posts'))
export const putImg = (id: string, b: Blob) => run('img', 'readwrite', (s) => s.put(b, id))
export const getImg = (id: string) => run<Blob | undefined>('img', 'readonly', (s) => s.get(id))
export const imgIds = () => run<IDBValidKey[]>('img', 'readonly', (s) => s.getAllKeys())
