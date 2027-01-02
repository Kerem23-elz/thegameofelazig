// node scripts/people/build.mjs [name ... | pack]  ->  public/data/people.bin
// Sculpts the people of the game very finely, lets Blender thin the meshes out (three levels of detail) and packs them with the bones that move them.
import { build } from 'vite'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'

const BLENDER = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'
const T = process.env.PEOPLE_TMP ?? join(tmpdir(), 'elazig-people')
const lib = join(T, 'defs.mjs')
const write = (f, pos, idx) => {
  const b = Buffer.alloc(8 + pos.length * 4 + idx.length * 4)
  b.writeUInt32LE(pos.length / 3, 0)
  b.writeUInt32LE(idx.length / 3, 4)
  Buffer.from(Float32Array.from(pos).buffer).copy(b, 8)
  Buffer.from(Uint32Array.from(idx).buffer).copy(b, 8 + pos.length * 4)
  writeFileSync(f, b)
}
if (!isMainThread) {
  const { DEFS, sculpt } = await import(pathToFileURL(lib).href)
  for (const n of workerData) {
    const d = DEFS[n]
    const g = sculpt(d.f, d.lo, d.hi, d.cell)
    write(join(T, n + '.raw'), g.attributes.position.array, g.index.array)
    parentPort.postMessage(`${n}: ${g.index.count / 3} üçgen`)
  }
} else {
  mkdirSync(T, { recursive: true })
  writeFileSync(join(T, 'entry.ts'), `export * from ${JSON.stringify(join(process.cwd(), 'scripts/people/defs.ts').replaceAll('\\', '/'))}\nexport { sculpt } from ${JSON.stringify(join(process.cwd(), 'src/game/sculpt.ts').replaceAll('\\', '/'))}\n`)
  await build({ configFile: false, root: process.cwd(), logLevel: 'error', publicDir: false, build: { ssr: join(T, 'entry.ts'), outDir: T, emptyOutDir: false, minify: false, rollupOptions: { output: { entryFileNames: 'defs.mjs' } } }, ssr: { noExternal: true } })
  const { DEFS } = await import(pathToFileURL(lib).href + '?' + Date.now())
  const want = process.argv[2] === 'pack' ? [] : process.argv.length > 2 ? process.argv.slice(2) : Object.keys(DEFS)
  const N = 9
  // 'thin': the sculptures are there already, only thin them out
  const load = (process.env.THIN ? [] : [...want]).sort((a, b) => +b.startsWith('head') - +a.startsWith('head'))
  await Promise.all(
    Array.from({ length: N }, (_, i) => new Promise((ok, no) => {
      const l = load.filter((_, k) => k % N === i)
      if (!l.length) return ok()
      new Worker(new URL(import.meta.url), { workerData: l }).on('error', no).on('exit', ok).on('message', (m) => console.log(m))
    })),
  )
  const job = want.map((n) => ({ src: join(T, n + '.raw'), out: DEFS[n].tris.map((t, k) => [t, join(T, `${n}.${k}`)]) }))
  // several Blenders at once, each with its share
  const shares = Array.from({ length: 7 }, (_, i) => job.filter((_, k) => k % 7 === i)).filter((l) => l.length)
  await Promise.all(
    shares.map((l, i) => new Promise((ok, no) => {
      const f = join(T, `job${i}.json`)
      writeFileSync(f, JSON.stringify(l))
      execFile(BLENDER, ['-b', '--factory-startup', '--python', 'scripts/people/decimate.py', '--', f], { maxBuffer: 1e8 }, (e) => (e ? no(e) : ok()))
    })),
  )

  // ---- attributes come from the shapes themselves, so they are exact however coarse the mesh is ----
  const head = {},
    chunks = []
  let off = 0
  const push = (buf) => {
    const o = off
    chunks.push(buf)
    off += buf.length
    if (off % 4) {
      const p = Buffer.alloc(4 - (off % 4))
      chunks.push(p)
      off += p.length
    }
    return o
  }
  for (const n of Object.keys(DEFS)) {
    if (!existsSync(join(T, n + '.0'))) throw new Error(n + ' has not been sculpted yet')
    const d = DEFS[n]
    head[n] = [0, 1, 2].map((k) => {
      const b = readFileSync(join(T, `${n}.${k}`))
      const nv = b.readUInt32LE(0),
        nt = b.readUInt32LE(4)
      const P = new Float32Array(b.buffer.slice(b.byteOffset + 8, b.byteOffset + 8 + nv * 12)),
        I = new Uint32Array(b.buffer.slice(b.byteOffset + 8 + nv * 12, b.byteOffset + 8 + nv * 12 + nt * 12))
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9]
      for (let i = 0; i < P.length; i++) (lo[i % 3] = Math.min(lo[i % 3], P[i])), (hi[i % 3] = Math.max(hi[i % 3], P[i]))
      const sc = lo.map((l, i) => (hi[i] - l || 1) / 65535)
      const pos = new Uint16Array(nv * 4),
        nor = new Int8Array(nv * 4),
        col = new Uint8Array(nv * 4),
        si = new Uint8Array(nv * 4),
        sw = new Uint8Array(nv * 4)
      const h = Math.max(d.cell * [0.6, 1.4, 3][k], 0.0012)
      for (let v = 0; v < nv; v++) {
        const x = P[v * 3],
          y = P[v * 3 + 1],
          z = P[v * 3 + 2]
        for (let a = 0; a < 3; a++) pos[v * 4 + a] = Math.round((P[v * 3 + a] - lo[a]) / sc[a])
        let g = [d.f(x + h, y, z) - d.f(x - h, y, z), d.f(x, y + h, z) - d.f(x, y - h, z), d.f(x, y, z + h) - d.f(x, y, z - h)]
        const l = Math.hypot(...g) || 1
        g = g.map((q) => q / l)
        for (let a = 0; a < 3; a++) nor[v * 4 + a] = Math.round(g[a] * 127)
        // how closed in the point is: folds, nostrils, under the chin
        let ao = 0
        for (const r of [0.006, 0.02, 0.045]) ao += Math.max(0, Math.min(1, d.f(x + g[0] * r, y + g[1] * r, z + g[2] * r) / r))
        ao = 0.42 + 0.58 * (ao / 3)
        const t = d.tint ? d.tint(x, y, z) : [1, 1, 1]
        // brighter than white is allowed (soles, buttons): stored at a sixth
        for (let a = 0; a < 3; a++) col[v * 4 + a] = Math.max(0, Math.min(255, Math.round(Math.sqrt((t[a] * ao) / 6) * 255)))
        col[v * 4 + 3] = d.aux ? Math.max(0, Math.min(255, Math.round(d.aux(x, y, z) * 255))) : 255
        const m = new Map()
        for (const [b, w] of d.w(x, y, z)) if (w > 0.004) m.set(b, (m.get(b) ?? 0) + w)
        const w4 = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4)
        const s = w4.reduce((q, e) => q + e[1], 0) || 1
        let left = 255
        w4.forEach(([b, w], q) => {
          const u = q === w4.length - 1 ? left : Math.min(left, Math.round((w / s) * 255))
          si[v * 4 + q] = b
          sw[v * 4 + q] = u
          left -= u
        })
      }
      const o = [pos, nor, col, si, sw].map((a) => push(Buffer.from(a.buffer)))
      const ix = nv < 65536 ? Uint16Array.from(I) : I
      return { nv, ni: I.length, big: nv >= 65536, lo, sc, o, i: push(Buffer.from(ix.buffer)) }
    })
  }
  const j = Buffer.from(JSON.stringify(head))
  const pad = (4 - ((4 + j.length) % 4)) % 4
  const H = Buffer.alloc(4)
  H.writeUInt32LE(j.length + pad, 0)
  writeFileSync('public/data/people.bin', Buffer.concat([H, j, Buffer.alloc(pad, 32), ...chunks]))
  console.log('public/data/people.bin', ((4 + j.length + pad + off) / 1e6).toFixed(2), 'MB', Object.keys(DEFS).length, 'mesh')
  process.exit() // Vite keeps the process alive otherwise
}
