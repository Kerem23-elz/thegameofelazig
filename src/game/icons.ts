/** Icon set: 24x24 outline paths (no emoji anywhere). Used by React (SVG) and canvas (Path2D). */
export const ICONS: Record<string, string> = {
  car: 'M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v5h-2.5v-1.5h-13V18H3z M3 13h18 M7.5 15.5h.01 M16.5 15.5h.01',
  taxi: 'M3 14l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 9l2 5v4.5h-2.5V17h-13v1.5H3z M3 14h18 M10 4h4v3.6h-4z M7.5 16h.01 M16.5 16h.01',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M11 18.5h2',
  school: 'M2.5 9.5L12 5l9.5 4.5L12 14z M6.5 11.8V16c0 1.2 2.5 2.5 5.5 2.5s5.5-1.3 5.5-2.5v-4.2 M21.5 9.5V15',
  health: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M12 7.5v9 M7.5 12h9',
  pill: 'M10.5 20.5a4.9 4.9 0 0 1-7-7l10-10a4.9 4.9 0 0 1 7 7z M8.5 8.5l7 7',
  sport: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 2.7 3 15.3 0 18 M12 3c-3 2.7-3 15.3 0 18',
  cart: 'M2.5 4h2.7l2.4 11.2h10.6l2.1-8H6.1 M9.5 20h.01 M17.5 20h.01',
  food: 'M7 3v7 M4.5 3v5a2.5 2.5 0 0 0 5 0V3 M7 10.5V21 M17 21V3c-2.4 1.6-3.5 4.2-3.5 7.5h3.5',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16 M3 21h12 M14 10h2a2 2 0 0 1 2 2v4.5a1.5 1.5 0 0 0 3 0V8.5L18 5.5 M6.5 7h5v4h-5z',
  mosque: 'M12 2.5c.5 1.7 3.5 2.4 3.5 6H8.5c0-3.6 3-4.3 3.5-6z M6 21V11.5h12V21 M3 21h18 M10 21v-3.5a2 2 0 0 1 4 0V21 M3.5 21V8 M20.5 21V8',
  gov: 'M5 21V5l7-2 7 2v16 M3 21h18 M9 8.5h2 M13 8.5h2 M9 12.5h2 M13 12.5h2 M10 21v-4h4v4',
  hotel: 'M3 20V6 M3 16h18v4 M21 16v-3a3 3 0 0 0-3-3h-7v6 M7 12.5h.01',
  castle: 'M4 21V6h3v2.5h2V6h6v2.5h2V6h3v15z M10 21v-4.5a2 2 0 0 1 4 0V21',
  tree: 'M12 2.5a6 6 0 0 0-4.5 10A5 5 0 0 0 12 16a5 5 0 0 0 4.5-3.5A6 6 0 0 0 12 2.5z M12 16v5.5',
  bank: 'M3 9.5l9-5.5 9 5.5 M4.5 9.5h15 M6.5 12.5v5.5 M10.2 12.5v5.5 M13.8 12.5v5.5 M17.5 12.5v5.5 M3.5 20.5h17',
  home: 'M3 11l9-8 9 8 M5.5 9.5V21h13V9.5 M10 21v-6h4v6',
  bus: 'M5 17V6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5V17H5z M5 12h14 M8 20.5V17 M16 20.5V17 M8.5 14.8h.01 M15.5 14.8h.01',
  pin: 'M12 22s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z M12 12.3a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
  coffee: 'M4 8h13v6.5a4.5 4.5 0 0 1-4.5 4.5h-4A4.5 4.5 0 0 1 4 14.5z M17 10h1.5a2.5 2.5 0 0 1 0 5H17 M7.5 3v2.5 M10.5 3v2.5 M13.5 3v2.5',
  burger: 'M4 11a8 6 0 0 1 16 0z M3 14.5h18 M5 18h14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z',
  bread: 'M5 10a4 4 0 0 1 3-6.5h8A4 4 0 0 1 19 10v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z M9 11l1.2 3.2 M13.5 11l1.2 3.2',
  music: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  bag: 'M5 8h14l-1 13H6z M9 8V6.5a3 3 0 0 1 6 0V8',
  clipboard: 'M9 3h6v3H9z M7 4.5H5v16.5h14V4.5h-2 M9 11h6 M9 15h6',
  book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z M4 20.5V5 M8.5 7.5h7',
  radio: 'M3 9h18v11H3z M3 9l14.5-5.5 M7 14.5h5 M16.5 14.5h.01 M16.5 17.5h.01',
  sliders: 'M4 6h9 M17 6h3 M4 12h3 M11 12h9 M4 18h11 M19 18h1 M15 4v4 M9 10v4 M17 16v4',
  rain: 'M7 15a4 4 0 0 1-.5-7.9A6 6 0 0 1 18 9a3.5 3.5 0 0 1-.5 7 M8 19l-1 2 M12 19l-1 2 M16 19l-1 2',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  sleep: 'M4 5h6l-6 7h6 M13 11h5l-5 6h5',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z M8 11V8a4 4 0 0 1 8 0v3',
  focus: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  camera: 'M3 8.5h4l1.8-3h6.4l1.8 3h4V20H3z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  door: 'M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17 M3 21h18 M15 12h.01',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z M9 4v14 M15 6v14',
  pause: 'M8 5v14 M16 5v14',
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M6 6h12v12H6z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M12 20V5 M6 11l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  chev: 'M9 6l6 6-6 6',
  turnL: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 6 6v5',
  turnR: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0-6 6v5',
  flag: 'M5 21V4 M5 4h12l-2 4 2 4H5',
  check: 'M4 12.5l5 5L20 6.5',
  close: 'M5 5l14 14 M19 5L5 19',
  star: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7z',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7 M20 4v7h-7',
  home2: 'M12 4l8 8H4z M6 18h12',
  gamepad: 'M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5z M7 11v3 M5.5 12.5h3 M16 12h.01 M18 13.5h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  nav: 'M3 11l18-8-8 18-2-8z',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  tilt: 'M7.5 3.5h9a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z M3 8.5c-1 2-1 5 0 7 M21 8.5c1 2 1 5 0 7',
  rotate: 'M4 12a8 8 0 0 1 14-5.3 M20 4v5h-5 M20 12a8 8 0 0 1-14 5.3 M4 20v-5h5',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 20h16',
  share: 'M12 15V3 M7.5 7.5L12 3l4.5 4.5 M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1',
  monitor: 'M3 4.5h18v12H3z M8 20.5h8 M12 16.5v4',
  android: 'M6 9h12v8a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z M6 9a6 6 0 0 1 12 0 M9 5.5L7.5 3 M15 5.5L16.5 3 M9.5 7h.01 M14.5 7h.01 M3.5 10v5 M20.5 10v5 M9.5 18v3 M14.5 18v3',
  apple: 'M12 7c-1.5-1.8-4.6-1.4-5.8.8-1.4 2.6-.2 7.5 2.2 9.8 1.2 1.1 2.2.6 3.6.6s2.4.5 3.6-.6c1.4-1.3 2.4-3.4 2.9-4.9-2.3-.9-2.9-4.3-.6-5.8-1.2-1.4-3.3-1.2-4.4-.4 M12 7c0-2 1-3.5 3-4',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 2.7 3 15.3 0 18 M12 3c-3 2.7-3 15.3 0 18',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z M8.5 12l2.5 2.5L16 9.5',
  wifi: 'M2.5 9a14 14 0 0 1 19 0 M5.5 12.5a9.5 9.5 0 0 1 13 0 M8.5 16a5 5 0 0 1 7 0 M12 19.5h.01',
  layers: 'M12 3l9 5-9 5-9-5z M3 12.5l9 5 9-5 M3 16.5l9 5 9-5',
  drone: 'M9 10h6v4H9z M3.5 7.5a2.5 2.5 0 1 0 0 .01 M20.5 7.5a2.5 2.5 0 1 0 0 .01 M3.5 16.5a2.5 2.5 0 1 0 0 .01 M20.5 16.5a2.5 2.5 0 1 0 0 .01 M6 9l3 2 M18 9l-3 2 M6 15l3-2 M18 15l-3-2',
  crash: 'M12 2l2 6 6-2-3 5.5 5 3.5-6 .5 1 6-5-3.5-5 3.5 1-6-6-.5 5-3.5L4 6l6 2z',
  store: 'M4 9l1.5-5h13L20 9 M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9 M5 12v9h14v-9 M10 21v-5h4v5',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z M6 11.5a6 6 0 0 0 12 0 M12 17.5V21',
}

/** icons whose silhouette should be filled */
export const FILLED = new Set(['play', 'bolt', 'star'])

export type IconName = keyof typeof ICONS | string

const cache = new Map<string, Path2D[]>()
/** draw an icon centred on (x,y) in canvas space, `size` px wide */
export function drawIcon(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color = '#fff', width = 2) {
  const d = ICONS[name]
  if (!d) return
  let paths = cache.get(name)
  if (!paths) {
    paths = d.split(/(?=M)/).map((s) => new Path2D(s))
    cache.set(name, paths)
  }
  const k = size / 24
  ctx.save()
  ctx.translate(x - size / 2, y - size / 2)
  ctx.scale(k, k)
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.fillStyle = color
  for (const p of paths) {
    if (FILLED.has(name)) ctx.fill(p)
    ctx.stroke(p)
  }
  ctx.restore()
}
