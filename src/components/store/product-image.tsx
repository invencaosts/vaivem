import Image from 'next/image'
import { ImageOff } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ProductImage({
  src,
  alt,
  sizes,
  className,
  priority,
  photo,
}: {
  src: string | null
  alt: string
  sizes: string
  className?: string
  priority?: boolean
  /** Marca a foto para quem muda a proporção pelo lado de fora. */
  photo?: boolean
}) {
  return (
    <div data-foto={photo || undefined} className={cn('relative overflow-hidden bg-muted', className)}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} preload={priority} className="object-cover" />
      ) : (
        <ImageOff aria-hidden className="absolute inset-0 m-auto size-8 text-muted-foreground" />
      )}
    </div>
  )
}
