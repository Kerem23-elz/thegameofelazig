import { RATE, SOUNDS, render } from './chant'

// one sound after the other, the most needed first; the game goes on meanwhile
let i = 0
const next = () => {
  if (i >= SOUNDS.length) return self.close()
  const id = SOUNDS[i++]
  const [l, r] = render(id)
  self.postMessage({ id, l, r, rate: RATE }, { transfer: [l.buffer, r.buffer] })
  setTimeout(next, 30)
}
next()
