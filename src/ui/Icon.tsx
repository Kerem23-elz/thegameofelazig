import { FILLED, ICONS } from '../game/icons'

export function Icon({ name, size = 18, className, style }: { name: string; size?: number; className?: string; style?: React.CSSProperties }) {
  const d = ICONS[name]
  if (!d) return null
  const fill = FILLED.has(name)
  return (
    <svg
      className={'ico' + (className ? ' ' + className : '')}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  )
}
