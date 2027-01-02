/**
 * The four airs of FM 23, as lists of notes for the synthesiser in audio.ts.
 * Pitches are in commas (53 to the octave) above or below C5, as Turkish music is written; lengths are in eighths.
 *
 * Çayda Çıra (Elazığ, anonymous, segâh, curcuna 10/8) follows the traditional tune as transcribed in the SymbTr collection
 * (https://github.com/MTG/SymbTr, M. K. Karaosmanoğlu, CC BY-NC-SA 4.0).
 * No free notation was found for the other three: they are pieces of our own in the manner of the air they are named after.
 */
export interface Air {
  id: 'cayda-cira' | 'dik-halay' | 'babos' | 'kar-mi-yagmis'
  n: string
  /** seconds of one eighth */
  e: number
  /** eighths in a bar, and the drum over it: D deep, t rim, k light */
  bar: string
  /** the note everything comes back to, for the drone */
  root: number
  voice: 'zurna' | 'klarnet' | 'baglama'
  mel: string
}

export const AIRS: Air[] = [
  {
    id: 'cayda-cira',
    n: 'Çayda Çıra',
    e: 0.24,
    bar: 'D.tk.Dt.tk',
    root: -5,
    voice: 'klarnet',
    mel: '-:2 -22:1 9:1 -:1 9:1 -:1 9:3 17:2 9:1 17:1 9:1 9:5 0:1 9:1 17:2 9:1 17:1 26:1 17:2 9:1 9:2 0:1 0:2 -5:5 -5:1 0:1 9:1 0:1 9:1 0:1 9:1 -5:2 0:1 -13:2 -22:1 0:1 9:1 -5:2 -5:2 -:1 -5:1 0:1 9:1 9:2 0:1 9:1 -5:2 -13:1 -13:2 -22:1 0:1 9:1 -5:1 0:1 -5:3 -5:2 -22:1 9:2 9:2 9:3 17:2 9:1 17:1 9:1 9:2 9:3 0:1 9:1 17:2 9:1 31:1 26:1 17:2 9:1 9:2 0:1 0:2 -5:5 9:2 0:1 17:2 0:1 9:1 -5:1 0:1 -13:1 -13:2 -22:1 0:1 9:1 -5:2 -5:2 -:1 9:2 0:1 17:1 -:1 0:1 9:1 -5:1 0:1 -13:1 -13:2 -22:1 0:1 9:1 -5:2 -5:3',
  },
  {
    id: 'dik-halay',
    n: 'Dik halay havası',
    e: 0.2,
    bar: 'D.tkD.t.',
    root: -13,
    voice: 'zurna',
    mel: '18:2 18:1 22:1 18:1 9:1 18:2 9:1 18:1 22:1 31:1 22:1 18:1 9:2 18:2 18:1 22:1 18:1 9:1 0:2 9:1 0:1 -6:1 0:1 -13:4 18:2 18:1 22:1 18:1 9:1 18:2 9:1 18:1 22:1 31:1 22:1 18:1 9:2 9:1 18:1 9:1 0:1 -6:1 0:1 9:2 0:1 -6:1 -22:1 -6:1 -13:4 40:2 40:1 31:1 40:1 31:1 22:2 31:1 22:1 18:1 22:1 31:2 18:2 31:2 31:1 22:1 31:1 22:1 18:2 22:1 18:1 9:1 18:1 22:2 9:2 18:1 9:1 0:1 9:1 18:1 9:1 0:2 9:1 0:1 -6:1 0:1 9:2 -6:2 0:1 -6:1 -13:1 -6:1 0:1 -6:1 -22:2 -6:1 0:1 -6:1 -22:1 -13:4',
  },
  {
    id: 'babos',
    n: 'Baboş havası',
    e: 0.215,
    bar: 'D.t.D.tkt',
    root: -13,
    voice: 'klarnet',
    mel: '18:2 18:2 22:2 18:1 5:1 18:1 5:2 -8:2 5:2 -8:1 -13:2 -8:2 5:2 18:2 22:1 18:1 5:1 18:3 -:3 5:3 31:2 31:2 22:2 18:1 22:1 31:1 22:2 18:2 22:2 18:1 5:1 18:1 5:2 18:2 5:2 -8:1 5:1 -8:1 -13:4 -:2 -13:3 40:2 31:2 40:2 31:1 22:2 31:2 22:2 18:2 22:1 18:1 5:1 22:2 18:2 5:2 18:1 5:1 -8:1 5:2 -8:2 -13:2 -8:1 -22:1 -8:1 -13:6 -:3',
  },
  {
    id: 'kar-mi-yagmis',
    n: 'Harput’un başında kar',
    e: 0.36,
    bar: 'D..tk.D.t.',
    root: -13,
    voice: 'baglama',
    mel: '-:2 18:3 22:1 18:4 31:3 22:1 18:1 22:1 18:4 9:3 18:1 22:2 18:1 9:3 18:5 -:5 18:3 22:1 31:2 40:4 31:3 22:1 31:1 22:1 18:4 22:2 18:1 9:3 0:1 9:3 18:5 -:5 9:3 18:1 9:2 0:4 9:3 0:1 -6:1 0:1 9:4 0:2 9:1 0:1 -6:2 0:1 -6:3 -13:7 -:3',
  },
]

/** what sounds on each eighth: pitch in commas, length in eighths, and how far it is into the tune */
export function score(a: Air): { k: number; d: number }[][] {
  const out: { k: number; d: number }[][] = []
  let t = 0
  for (const q of a.mel.split(' ')) {
    const [k, d] = q.split(':')
    for (let i = 0; i < Number(d); i++) out.push([])
    if (k !== '-') out[t].push({ k: Number(k), d: Number(d) })
    t += Number(d)
  }
  // whole bars only, so that the drum and the tune stay together
  while (out.length % a.bar.length) out.push([])
  return out
}
export const hzOf = (koma: number) => 523.25 * 2 ** (koma / 53)

/** recordings put into src/sounds take the place of the synthesised ones */
const FILES = import.meta.glob('../sounds/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export const recording = (id: string): string | undefined => FILES[`../sounds/${id}.mp3`]
