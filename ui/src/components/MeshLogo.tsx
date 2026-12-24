import MeshMark from './MeshMark'

type MeshLogoVariant = 'full' | 'mark'

export default function MeshLogo({
  variant = 'full',
  className = '',
}: {
  variant?: MeshLogoVariant
  className?: string
}) {
  if (variant === 'mark') return <MeshMark size={28} className={className} />

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 text-3xl font-bold tracking-tight ${className}`}
    >
      <MeshMark size={34} className="text-accent" />
      m8s
    </span>
  )
}
