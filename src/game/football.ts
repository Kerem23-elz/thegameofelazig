/** The match itself: 22 players, a ball and a clock. No graphics, so it can be played through in a test. */
export interface Footballer {
  team: 0 | 1
  i: number
  x: number
  z: number
  yaw: number
  sp: number
  /** place in the formation: across the pitch, and from the own goal line (-1) to the other one (1) */
  hx: number
  hz: number
  kick: number
}
export type MatchEvent = { type: 'goal' | 'save' | 'half' | 'end' | 'shot' | 'miss' | 'whistle'; team?: 0 | 1; by?: number; minute: number }

const HX = 34,
  HZ = 52.5
const FORM: [number, number][] = [
  [0, -0.97],
  [-0.72, -0.62], [-0.25, -0.7], [0.25, -0.7], [0.72, -0.62],
  [-0.3, -0.3], [0.3, -0.3],
  [-0.7, 0.05], [0, 0.0], [0.7, 0.05],
  [0, 0.34],
]

export class Football {
  players: Footballer[] = []
  ball = { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0 }
  score: [number, number] = [0, 0]
  scorers: { team: 0 | 1; by: number; minute: number }[] = []
  phase: 'pre' | 'first' | 'break' | 'second' | 'over' = 'pre'
  private owner = -1
  private last = -1
  private free = 0
  private think = 0
  private pause = 2
  private t = 0
  private restart: 0 | 1 = 0
  party = 0
  partyTeam: 0 | 1 = 0

  /** strength: chance factors of the two sides; half: length of one half in seconds */
  constructor(
    private rnd: () => number,
    private strength: [number, number],
    private half = 105,
    private on: (e: MatchEvent) => void = () => undefined,
  ) {
    for (const team of [0, 1] as const) FORM.forEach(([hx, hz], i) => this.players.push({ team, i, x: 0, z: 0, yaw: 0, sp: 0, hx, hz, kick: 0 }))
    this.line(0)
  }
  /** direction in which a team attacks: they change ends at half time */
  dir(team: 0 | 1) {
    return (team === 0 ? 1 : -1) * (this.phase === 'second' || this.phase === 'over' ? -1 : 1)
  }
  get minute() {
    const m = Math.min(45, Math.floor((this.t / this.half) * 45) + (this.phase === 'pre' ? 0 : 1))
    return this.phase === 'second' || this.phase === 'over' ? 45 + m : m
  }
  start() {
    if (this.phase !== 'pre') return
    this.phase = 'first'
    this.line(this.rnd() < 0.5 ? 0 : 1)
    this.say('whistle')
  }
  private say(type: MatchEvent['type'], team?: 0 | 1, by?: number) {
    this.on({ type, team, by, minute: this.minute })
  }
  /** both sides in their own half, ball on the spot */
  private line(first: 0 | 1) {
    for (const p of this.players) {
      const d = this.dir(p.team)
      p.x = p.hx * HX * 0.85
      p.z = Math.min(-0.03, p.hz * 0.6 - 0.32) * HZ * d
      if (p.i === 0) p.z = -0.97 * HZ * d
      p.yaw = d > 0 ? 0 : Math.PI
      p.sp = 0
    }
    const k = this.players[first * 11 + 10]
    k.x = 0.4
    k.z = -0.5 * this.dir(first)
    Object.assign(this.ball, { x: 0, y: 0.11, z: 0, vx: 0, vy: 0, vz: 0 })
    this.owner = this.last = -1
    this.free = 0
    this.pause = 1.6
    this.restart = first
  }
  private kick(p: Footballer, tx: number, tz: number, speed: number, up: number) {
    const b = this.ball
    const d = Math.hypot(tx - b.x, tz - b.z) || 1
    b.vx = ((tx - b.x) / d) * speed
    b.vz = ((tz - b.z) / d) * speed
    b.vy = up
    p.kick = 0.35
    this.last = this.players.indexOf(p)
    this.free = 0.45
    this.owner = -1
  }
  private move(p: Footballer, x: number, z: number, max: number, h: number) {
    const dx = x - p.x,
      dz = z - p.z
    const d = Math.hypot(dx, dz)
    const want = d < 0.25 ? 0 : Math.min(max, d * 1.6)
    p.sp += Math.max(-9 * h, Math.min(6 * h, want - p.sp))
    if (d > 0.05) {
      p.x += (dx / d) * Math.min(d, p.sp * h)
      p.z += (dz / d) * Math.min(d, p.sp * h)
    }
    const look = p.sp > 0.6 ? Math.atan2(dx, dz) : Math.atan2(this.ball.x - p.x, this.ball.z - p.z)
    p.yaw += Math.atan2(Math.sin(look - p.yaw), Math.cos(look - p.yaw)) * Math.min(1, 9 * h)
  }
  step(h: number) {
    for (const p of this.players) p.kick = Math.max(0, p.kick - h)
    if (this.phase === 'pre' || this.phase === 'over') {
      for (const p of this.players) p.sp = 0
      return
    }
    this.t += h
    if (this.phase === 'break') {
      // off to the touchline and back
      const back = this.t > 8
      for (const p of this.players) this.move(p, back ? p.hx * HX * 0.8 : 32, back ? Math.min(-0.05, p.hz * 0.6 - 0.3) * -HZ * (p.team ? -1 : 1) : (p.team ? 9 : -9) + p.i * 0.6 - 3, 3.4, h)
      if (this.t > 15) {
        this.phase = 'second'
        this.t = 0
        this.line(this.restart ? 0 : 1)
        this.say('whistle')
      }
      return
    }
    if (this.t >= this.half && this.party <= 0 && Math.abs(this.ball.z) < HZ - 14) {
      this.owner = -1
      if (this.phase === 'first') {
        this.say('half')
        this.phase = 'break'
      } else {
        this.say('end')
        this.phase = 'over'
      }
      this.t = 0
      return
    }
    if (this.party > 0) {
      // the scorers run to the corner flag, the others trot back
      this.party -= h
      const s = this.players[this.last]
      for (const p of this.players) {
        if (p === s) this.move(p, Math.sign(s.x || 1) * 30, this.dir(p.team) * 47, 6.2, h)
        else if (p.team === this.partyTeam && p.i > 0) this.move(p, s.x + Math.cos(p.i * 2.1) * 1.5, s.z + Math.sin(p.i * 2.1) * 1.5, 6.4, h)
        else this.move(p, p.hx * HX * 0.8, p.hz * HZ * 0.5 * this.dir(p.team), 2.4, h)
      }
      if (this.party <= 0) this.line(this.partyTeam ? 0 : 1)
      return
    }
    if (this.pause > 0) {
      this.pause -= h
      for (const p of this.players) p.sp = 0
      return
    }
    this.play(h)
  }
  private play(h: number) {
    const b = this.ball,
      P = this.players
    this.free = Math.max(0, this.free - h)
    // ---- the ball ----
    if (this.owner >= 0) {
      const o = P[this.owner]
      b.x += (o.x + Math.sin(o.yaw) * 0.65 - b.x) * Math.min(1, 14 * h)
      b.z += (o.z + Math.cos(o.yaw) * 0.65 - b.z) * Math.min(1, 14 * h)
      b.y = 0.11
      b.vx = b.vy = b.vz = 0
    } else {
      const z0 = b.z,
        x0 = b.x
      b.x += b.vx * h
      b.y += b.vy * h
      b.z += b.vz * h
      b.vy -= 9.8 * h
      if (b.y < 0.11) {
        b.y = 0.11
        b.vy = b.vy < -1.2 ? -b.vy * 0.5 : 0
      }
      const drag = Math.exp(-(b.y > 0.2 ? 0.12 : 0.62) * h)
      b.vx *= drag
      b.vz *= drag
      if (Math.abs(b.z) >= HZ && Math.abs(z0) < HZ) {
        const x = x0 + ((b.x - x0) * (HZ - Math.abs(z0))) / (Math.abs(b.z - z0) || 1)
        const side = Math.sign(b.z)
        const def: 0 | 1 = this.dir(0) === side ? 1 : 0
        const gk = P[def * 11]
        if (Math.abs(x) < 3.6 && b.y < 2.4) {
          const reach = Math.abs(gk.x - x)
          if (this.free <= 0.2 || reach > 1.9 || this.rnd() > 0.7 * this.strength[def]) {
            const team: 0 | 1 = def ? 0 : 1
            // an own goal is credited to the attacker nearest to the ball
            if (P[this.last]?.team !== team) this.last = P.indexOf(P.filter((p) => p.team === team && p.i > 0).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0])
            this.score[team]++
            const by = P[this.last].i
            this.scorers.push({ team, by, minute: this.minute })
            b.z = side * (HZ + 1.2)
            b.vx = b.vy = b.vz = 0
            b.y = 0.11
            this.party = 6.5
            this.partyTeam = team
            this.say('goal', team, by)
            return
          }
          this.say('save', def)
        } else if (Math.abs(x) < 9 && P[this.last]?.team === 1 - def) this.say('miss', def ? 0 : 1)
        // goal kick, or the save falls into the keeper's arms
        b.z = side * (HZ - 2)
        b.x = gk.x = Math.max(-5, Math.min(5, x))
        gk.z = side * (HZ - 1.6)
        this.take(def * 11, 1.4)
      } else if (Math.abs(b.x) > HX) {
        // throw-in for the other side
        b.x = Math.sign(b.x) * (HX - 0.3)
        const team = this.last >= 0 && P[this.last].team === 0 ? 1 : 0
        const n = this.near(b.x, b.z, team)
        P[n].x = b.x
        P[n].z = b.z
        this.take(n, 0.9)
      }
      if (this.owner < 0 && b.y < 1.3) {
        const sp = Math.hypot(b.vx, b.vz)
        for (let i = 0; i < 22; i++) {
          if (i === this.last && this.free > 0) continue
          const p = P[i]
          const r = p.i === 0 && Math.abs(p.z) > HZ - 17 ? 1.5 : 0.95
          if (Math.hypot(p.x - b.x, p.z - b.z) > r) continue
          // hard shots are not simply trapped
          if (sp > 17 && this.rnd() > (p.i === 0 ? 0.13 * this.strength[p.team] : 0.03)) continue
          if (sp > 17 && p.i === 0) this.say('save', p.team)
          this.take(i, 0.35 + this.rnd() * 0.5)
          break
        }
      }
    }
    // ---- the player on the ball ----
    const carrier = this.owner >= 0 ? P[this.owner] : null
    if (carrier) {
      const d = this.dir(carrier.team)
      this.think -= h
      const togo = HZ - carrier.z * d
      if (carrier.i === 0) {
        this.move(carrier, carrier.x, d * -(HZ - 7), 2.5, h)
        if (this.think <= 0) this.pass(carrier, 0.5)
      } else {
        const veer = Math.sin(this.t * 0.9 + carrier.i) * 6
        this.move(carrier, togo < 26 ? carrier.x * 0.55 : Math.max(-30, Math.min(30, carrier.x + veer)), d * (HZ - 9), 5.4, h)
        // a tackle
        const foe = P[this.near(carrier.x, carrier.z, carrier.team ? 0 : 1)]
        if (Math.hypot(foe.x - carrier.x, foe.z - carrier.z) < 1.35 && this.rnd() < h * 0.75 * this.strength[foe.team]) this.take(P.indexOf(foe), 0.6)
        else if (this.think <= 0) {
          if (togo < 25 && Math.abs(carrier.x) < 17 && this.rnd() < 0.62) {
            this.say('shot', carrier.team, carrier.i)
            const wide = (0.8 + togo * 0.16) / this.strength[carrier.team]
            this.kick(carrier, (this.rnd() < 0.5 ? -1 : 1) * 2.4 + (this.rnd() + this.rnd() - 1) * wide, d * (HZ + 1), 21 + this.rnd() * 6, 1.5 + this.rnd() * 3.4)
          } else if (this.rnd() < 0.75) this.pass(carrier, 1)
          else this.think = 0.7 + this.rnd()
        }
      }
    }
    // ---- everyone else: the block moves with the ball, the nearest two go for it ----
    const lead: [number, number] = [this.near(b.x + b.vx * 0.6, b.z + b.vz * 0.6, 0), this.near(b.x + b.vx * 0.6, b.z + b.vz * 0.6, 1)]
    for (let i = 0; i < 22; i++) {
      if (i === this.owner) continue
      const p = P[i],
        d = this.dir(p.team)
      if (p.i === 0) {
        const danger = Math.max(0, 1 - Math.abs(b.z + d * HZ) / 45)
        this.move(p, Math.max(-3.1, Math.min(3.1, b.x * 0.22 + (Math.hypot(b.vx, b.vz) > 14 ? b.vx * 0.1 : 0))), -d * (HZ - 1 - danger * 2.2), 4.2, h)
        continue
      }
      if (i === lead[p.team] && !(carrier && carrier.team === p.team)) {
        this.move(p, b.x + b.vx * 0.45, b.z + b.vz * 0.45, 6.3, h)
        continue
      }
      const have = carrier ? carrier.team === p.team : this.last >= 0 && P[this.last].team === p.team
      const push = b.z * d * 0.52 + (have ? 9 : -5)
      const wob = Math.sin(this.t * 0.5 + i * 1.7) * 2.5
      this.move(p, p.hx * HX * (have ? 0.92 : 0.72) + b.x * 0.22 + wob, Math.max(-HZ + 7, Math.min(HZ - 6, p.hz * HZ * 0.62 + push + wob)) * d, 4.8, h)
    }
  }
  private take(i: number, wait: number) {
    this.owner = this.last = i
    this.think = wait
    this.free = 0
  }
  private near(x: number, z: number, team: 0 | 1) {
    let best = team * 11 + 1,
      bd = 1e9
    for (let i = team * 11 + 1; i < team * 11 + 11; i++) {
      const d = Math.hypot(this.players[i].x - x, this.players[i].z - z)
      if (d < bd) {
        bd = d
        best = i
      }
    }
    return best
  }
  private pass(from: Footballer, bold: number) {
    const d = this.dir(from.team)
    let best: Footballer | null = null,
      bs = -1e9
    for (const p of this.players) {
      if (p.team !== from.team || p === from || p.i === 0) continue
      const dist = Math.hypot(p.x - from.x, p.z - from.z)
      if (dist < 6 || dist > 38) continue
      const foe = this.players[this.near(p.x, p.z, p.team ? 0 : 1)]
      const s = (p.z - from.z) * d * 0.09 * bold + Math.min(6, Math.hypot(foe.x - p.x, foe.z - p.z)) * 0.5 - Math.abs(dist - 16) * 0.05 + this.rnd() * 2.6
      if (s > bs) {
        bs = s
        best = p
      }
    }
    if (!best) {
      this.think = 0.5
      return
    }
    const dist = Math.hypot(best.x - from.x, best.z - from.z)
    const err = dist * 0.07
    this.kick(from, best.x + (this.rnd() - 0.5) * err, best.z + d * 2.5 + (this.rnd() - 0.5) * err, Math.min(20, 7.5 + dist * 0.5), dist > 22 ? 4.5 : 0.4)
  }
}
