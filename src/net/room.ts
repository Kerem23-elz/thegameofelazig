/**
 * Rooms without a game server. Browsers talk to each other directly (WebRTC data channels); the free public PeerJS exchange is
 * used only to introduce them. One player hosts and passes everybody's messages on; if the host leaves, the room closes.
 *
 * Whatever arrives from another player is untrusted: it is size-checked and rate-limited here and validated field by field in multi.ts.
 */
const EXCHANGE = 'wss://0.peerjs.com/peerjs'
const PREFIX = 'elazig23-'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O, 1/I
export const MAX_PLAYERS = 8
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }] }

const rand = (n: number) => {
  const a = crypto.getRandomValues(new Uint32Array(n))
  return Array.from(a, (v) => ALPHABET[v % ALPHABET.length]).join('')
}
export const newCode = () => rand(6)
export const cleanCode = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10)

export type Data = Record<string, unknown>
export type RoomEnd = 'taken' | 'absent' | 'full' | 'lost' | 'blocked' | 'version'

interface Link {
  /** address at the exchange */
  addr: string
  pid: number
  /** connection id in the PeerJS message format, chosen by the caller */
  cid: string
  pc: RTCPeerConnection
  fast: RTCDataChannel
  sure: RTCDataChannel
  queue: RTCIceCandidateInit[]
  ready: boolean
  open: boolean
  budget: number
  since: number
}

export interface RoomEvents {
  /** the room is usable: as host at once, as guest when the host has been reached */
  open(): void
  end(why: RoomEnd): void
  /** a guest's channels are open (host only) */
  join(pid: number): void
  leave(pid: number): void
  message(pid: number, d: Data, fast: boolean): void
}

export class Room {
  private ws: WebSocket | null = null
  private addr: string
  private token = rand(12)
  private links = new Map<string, Link>()
  private beat = 0
  private wait = 0
  private closed = false
  private opened = false
  private nextPid = 1
  private retry = 0

  constructor(
    readonly code: string,
    readonly host: boolean,
    private ev: RoomEvents,
  ) {
    this.addr = host ? PREFIX + code : PREFIX + 'g-' + rand(16)
    if (typeof RTCPeerConnection === 'undefined') {
      queueMicrotask(() => this.finish('blocked'))
      return
    }
    this.dial()
    if (!host) this.wait = window.setTimeout(() => !this.opened && this.finish('absent'), 14000)
    this.beat = window.setInterval(() => {
      if (this.ws?.readyState === 1) this.ws.send('{"type":"HEARTBEAT"}')
    }, 5000)
  }

  private dial() {
    const ws = new WebSocket(`${EXCHANGE}?key=peerjs&id=${this.addr}&token=${this.token}&version=1.5.4`)
    this.ws = ws
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data.length > 60000) return
      let m: { type?: string; src?: string; payload?: unknown }
      try {
        m = JSON.parse(e.data)
      } catch {
        return
      }
      void this.signal(m)
    }
    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return
      // the introduction service may drop an idle line; those already connected are not affected
      if (this.host && this.opened && this.retry < 20) window.setTimeout(() => !this.closed && this.dial(), 2000 + 1500 * this.retry++)
      else if (!this.opened) this.finish('blocked')
    }
  }

  private send(type: string, dst: string, payload: unknown) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, dst, payload }))
  }

  private async signal(m: { type?: string; src?: string; payload?: unknown }) {
    if (this.closed) return
    if (m.type === 'OPEN') {
      this.retry = 0
      if (this.host) {
        if (!this.opened) {
          this.opened = true
          this.ev.open()
        }
      } else if (!this.links.size) await this.call(PREFIX + this.code)
      return
    }
    if (m.type === 'ID-TAKEN') return this.opened ? undefined : this.finish('taken')
    const src = m.src
    if (typeof src !== 'string' || !src.startsWith(PREFIX)) return
    const p = (m.payload ?? {}) as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; connectionId?: string }
    try {
      if (m.type === 'OFFER' && this.host && p.sdp) {
        if (this.links.has(src)) return
        if (this.links.size >= MAX_PLAYERS + 3) return // a few extra lines, only to say that the room is full
        const l = this.link(src, this.nextPid++, String(p.connectionId))
        await l.pc.setRemoteDescription(p.sdp)
        await l.pc.setLocalDescription(await l.pc.createAnswer())
        this.send('ANSWER', src, { sdp: l.pc.localDescription, type: 'data', connectionId: l.cid })
        this.flush(l)
        window.setTimeout(() => !l.open && this.drop(l), 20000)
      } else if (m.type === 'ANSWER' && !this.host) {
        const l = this.links.get(src)
        if (!l || !p.sdp || l.ready) return
        await l.pc.setRemoteDescription(p.sdp)
        this.flush(l)
      } else if (m.type === 'CANDIDATE' && p.candidate) {
        const l = this.links.get(src)
        if (!l) return
        if (l.ready) await l.pc.addIceCandidate(p.candidate)
        else if (l.queue.length < 40) l.queue.push(p.candidate)
      } else if (m.type === 'EXPIRE' && !this.host && !this.opened) this.finish('absent')
    } catch {
      const l = this.links.get(src)
      if (l && !l.open) this.drop(l)
    }
  }
  private flush(l: Link) {
    l.ready = true
    for (const c of l.queue.splice(0)) l.pc.addIceCandidate(c).catch(() => undefined)
  }

  private async call(addr: string) {
    const l = this.link(addr, 0, 'dc_' + rand(11).toLowerCase())
    await l.pc.setLocalDescription(await l.pc.createOffer())
    this.send('OFFER', addr, { sdp: l.pc.localDescription, type: 'data', connectionId: l.cid, label: l.cid, reliable: false, serialization: 'binary' })
  }

  private link(addr: string, pid: number, cid: string): Link {
    const pc = new RTCPeerConnection(ICE)
    const fast = pc.createDataChannel('f', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 })
    const sure = pc.createDataChannel('s', { negotiated: true, id: 1 })
    const l: Link = { addr, pid, cid, pc, fast, sure, queue: [], ready: false, open: false, budget: 60, since: performance.now() }
    this.links.set(addr, l)
    pc.onicecandidate = (e) => e.candidate && this.send('CANDIDATE', addr, { candidate: e.candidate.toJSON(), type: 'data', connectionId: cid })
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(l)
      else if (pc.connectionState === 'disconnected') window.setTimeout(() => pc.connectionState !== 'connected' && this.drop(l), 6000)
    }
    sure.onopen = () => {
      if (this.host && [...this.links.values()].filter((o) => o.open).length >= MAX_PLAYERS - 1) {
        sure.send('{"t":"no","w":"full"}')
        window.setTimeout(() => this.drop(l), 400)
        return
      }
      l.open = true
      if (this.host) this.ev.join(pid)
      else {
        this.opened = true
        clearTimeout(this.wait)
        this.ws?.close() // introduced: the exchange is no longer needed
        this.ws = null
        this.ev.open()
      }
    }
    sure.onclose = () => this.drop(l)
    const take = (isFast: boolean) => (e: MessageEvent) => {
      if (typeof e.data !== 'string' || e.data.length > (this.host ? 1500 : 12000)) return
      const now = performance.now()
      l.budget = Math.min(60, l.budget + ((now - l.since) / 1000) * 40)
      l.since = now
      if (l.budget < 1) return
      l.budget--
      try {
        const d = JSON.parse(e.data)
        if (!d || typeof d !== 'object' || Array.isArray(d) || (this.host && !l.open)) return
        if (!this.host && d.t === 'no') return this.finish(d.w === 'full' ? 'full' : 'version')
        this.ev.message(pid, d as Data, isFast)
      } catch {
        /* not ours */
      }
    }
    fast.onmessage = take(true)
    sure.onmessage = take(false)
    return l
  }

  private drop(l: Link) {
    if (this.links.get(l.addr) !== l) return
    this.links.delete(l.addr)
    l.pc.onconnectionstatechange = l.sure.onclose = null
    l.pc.close()
    if (this.closed) return
    if (this.host) {
      if (l.open) this.ev.leave(l.pid)
    } else this.finish(this.opened ? 'lost' : 'absent')
  }
  kick(pid: number) {
    for (const l of this.links.values()) if (l.pid === pid) window.setTimeout(() => this.drop(l), 400)
  }

  /** host: to everybody, or to one guest; guest: to the host */
  say(d: Data, fast = false, only?: number, except?: number) {
    const s = JSON.stringify(d)
    for (const l of this.links.values()) {
      if (!l.open || (only !== undefined && l.pid !== only) || l.pid === except) continue
      const ch = fast ? l.fast : l.sure
      if (ch.readyState === 'open' && ch.bufferedAmount < 60000) ch.send(s)
    }
  }

  private finish(why: RoomEnd) {
    if (this.closed) return
    this.close()
    this.ev.end(why)
  }
  close() {
    this.closed = true
    clearTimeout(this.wait)
    clearInterval(this.beat)
    for (const l of [...this.links.values()]) this.drop(l)
    this.ws?.close()
    this.ws = null
  }
}
