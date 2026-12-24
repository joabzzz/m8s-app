import mark from '../assets/mesh-mark.svg?inline'

// Embed the mark so the standalone offline preview needs no asset server.
export default function MeshMark({
  size = 20,
  className = '',
  pulse = false,
}: {
  size?: number
  className?: string
  pulse?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={`mesh-mark inline-block shrink-0 bg-current ${pulse ? 'motion-safe:animate-pulse' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        mask: `url("${mark}") center / contain no-repeat`,
      }}
    />
  )
}
